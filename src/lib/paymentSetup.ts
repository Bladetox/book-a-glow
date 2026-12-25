/**
 * The optional "How should clients pay you?" step after sign-up.
 *
 * It runs only once the person is signed in and the business exists, so secret
 * keys go straight to the save functions and are never kept in this browser.
 * The same options can be changed later under Integrations in the dashboard.
 */
import { supabase } from "@/integrations/supabase/client";
import { edgeFunctionHeaders, edgeFunctionUrl } from "@/lib/tenant-resolver";
import { isYocoPlan } from "@/lib/planConfig";

export const PAYMENT_SETUP_PATH = "/onboarding/payments";

export type PaymentOptionId = "payshap" | "yoco" | "payfast" | "ikhokha";

export interface PaymentField {
  key: string;
  label: string;
  hint: string;
  secret?: boolean;
  inputMode?: "tel" | "numeric";
}

export interface PaymentOption {
  id: PaymentOptionId;
  name: string;
  desc: string;
  fields: PaymentField[];
}

export type PaymentValues = Record<string, string>;

const PAYSHAP: PaymentOption = {
  id: "payshap",
  name: "PayShap",
  desc: "Clients pay from their banking app to your cellphone number. You check the payment and confirm the booking.",
  fields: [
    {
      key: "phone",
      label: "PayShap cellphone number",
      hint: "The number you registered for PayShap in your banking app. Clients will see it, and it becomes your contact number.",
      inputMode: "tel",
    },
  ],
};

const CARD_OPTIONS: PaymentOption[] = [
  {
    id: "yoco",
    name: "Yoco",
    desc: "Clients pay by card on a Yoco page.",
    fields: [
      {
        key: "secret_key",
        label: "Live secret key",
        hint: "Starts with sk_live_. In the Yoco app: Sales, then Payment Gateway.",
        secret: true,
      },
    ],
  },
  {
    id: "payfast",
    name: "PayFast",
    desc: "Clients pay by card or EFT on a PayFast page.",
    fields: [
      {
        key: "merchant_id",
        label: "Merchant ID",
        hint: "In PayFast: Settings, then Merchant Details.",
        inputMode: "numeric",
      },
      {
        key: "merchant_key",
        label: "Merchant key",
        hint: "Next to your Merchant ID.",
        secret: true,
      },
      {
        key: "passphrase",
        label: "Passphrase",
        hint: "In PayFast: Settings, then Security. Set one there first, then enter the same one here.",
        secret: true,
      },
    ],
  },
  {
    id: "ikhokha",
    name: "iKhokha",
    desc: "Clients pay by card or instant EFT on an iKhokha page.",
    fields: [
      {
        key: "app_id",
        label: "App ID",
        hint: "In the iKhokha Developer Portal: My Apps.",
      },
      {
        key: "app_key",
        label: "App key",
        hint: "Next to your App ID.",
        secret: true,
      },
    ],
  },
];

/** Starter takes PayShap. The other plans take one card provider. */
export function paymentOptionsForPlan(plan: string | null | undefined): PaymentOption[] {
  return isYocoPlan(plan) ? CARD_OPTIONS : [PAYSHAP];
}

/** A South African cellphone number as 0821234567, or null if it isn't one. */
export function toSaCellNumber(raw: string): string | null {
  const digits = raw.replace(/\D/g, "").replace(/^(00)?27(?=\d{9}$)/, "0");
  return /^0[6-8]\d{8}$/.test(digits) ? digits : null;
}

/** Problems per field. Empty when the details can be saved. */
export function validatePaymentDetails(
  option: PaymentOption,
  values: PaymentValues,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of option.fields) {
    if (!values[field.key]?.trim()) {
      errors[field.key] = `${field.label} is needed.`;
    }
  }
  if (option.id === "payshap" && !errors.phone && !toSaCellNumber(values.phone)) {
    errors.phone = "Enter a South African cellphone number, for example 082 123 4567.";
  }
  if (option.id === "yoco" && !errors.secret_key) {
    const key = values.secret_key.trim();
    if (key.startsWith("sk_test_")) {
      errors.secret_key = "That is a test key, so clients couldn't really pay. Use the key that starts with sk_live_.";
    } else if (!key.startsWith("sk_live_")) {
      errors.secret_key = "That isn't a live secret key. It starts with sk_live_.";
    }
  }
  return errors;
}

export interface PaymentTenant {
  id: string;
  plan: string | null;
  phone: string | null;
}

export interface PaymentSetupContext {
  tenant: PaymentTenant;
  /** True when a payment option is already connected. */
  connected: boolean;
}

/** The signed-in owner's business, or null when there is none. */
export async function loadPaymentSetup(userId: string): Promise<PaymentSetupContext | null> {
  const { data: roles, error: rolesError } = await supabase
    .from("user_roles")
    .select("tenant_id")
    .eq("user_id", userId)
    .eq("role", "owner")
    .order("created_at", { ascending: false })
    .limit(1);
  if (rolesError) throw rolesError;
  const tenantId = roles?.[0]?.tenant_id;
  if (!tenantId) return null;

  const [tenantRes, statusRes] = await Promise.all([
    supabase.from("tenants").select("id, plan, phone").eq("id", tenantId).single(),
    supabase.rpc("get_payment_setup_status", { p_tenant_id: tenantId }),
  ]);
  if (tenantRes.error) throw tenantRes.error;
  // Without the status the step is still useful: saving again is harmless.
  const status = statusRes.data?.[0];
  return {
    tenant: tenantRes.data,
    connected: !!status && (status.has_payshap || status.has_yoco || status.has_payfast || status.has_ikhokha),
  };
}

const SAVE_FAILED = "We couldn't save your payment details. Please try again, or skip this and add them later.";

async function callSave(name: string, body: Record<string, unknown>) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("You've been logged out. Log in again to finish this step.");
  let res: Response;
  try {
    res = await fetch(edgeFunctionUrl(name), {
      method: "POST",
      headers: edgeFunctionHeaders(session.access_token),
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("We couldn't reach NextSlot. Check your connection and try again.");
  }
  const json = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    error?: unknown;
    webhook_registered?: boolean;
  };
  if (!res.ok || !json.success) {
    console.error(`${name} failed:`, res.status, json.error);
    throw new Error(SAVE_FAILED);
  }
  return json;
}

async function savePayshap(tenantId: string, rawPhone: string) {
  const phone = toSaCellNumber(rawPhone);
  if (!phone) throw new Error(SAVE_FAILED);
  // The booking page and emails show tenants.phone, so it must be saved before
  // PayShap is switched on. Otherwise clients would see no number to pay.
  const { data, error: phoneError } = await supabase
    .from("tenants").update({ phone }).eq("id", tenantId).select("id");
  if (phoneError || !data?.length) {
    console.error("PayShap number not saved:", phoneError);
    throw new Error(SAVE_FAILED);
  }
  const { error } = await supabase.from("app_settings").upsert(
    [
      { tenant_id: tenantId, key: "payshap_phone", value: phone },
      { tenant_id: tenantId, key: "feature_flag_payshap_payments", value: "true" },
      { tenant_id: tenantId, key: "payshap_enabled", value: "true" },
    ],
    { onConflict: "tenant_id,key" },
  );
  if (error) {
    console.error("PayShap not enabled:", error);
    throw new Error(SAVE_FAILED);
  }
}

/** Saves live payment details. Throws a message fit to show. */
export async function savePaymentDetails(
  tenantId: string,
  option: PaymentOptionId,
  values: PaymentValues,
): Promise<void> {
  const v = (key: string) => values[key]?.trim() ?? "";
  switch (option) {
    case "payshap":
      return savePayshap(tenantId, v("phone"));
    case "yoco": {
      const result = await callSave("save-yoco-keys", { mode: "live", secret_key: v("secret_key") });
      // Without Yoco's webhook a paid booking would never be confirmed.
      if (result.webhook_registered === false) {
        throw new Error(
          "Yoco didn't accept that key, so paid bookings wouldn't be confirmed. Check the key and try again, or skip this and fix it later under Integrations.",
        );
      }
      return;
    }
    case "payfast":
      await callSave("save-payfast-keys", {
        mode: "live",
        merchant_id: v("merchant_id"),
        merchant_key: v("merchant_key"),
        passphrase: v("passphrase"),
      });
      return;
    case "ikhokha":
      await callSave("save-ikhokha-keys", {
        mode: "live",
        app_id: v("app_id"),
        app_key: v("app_key"),
        tenant_id: tenantId,
      });
  }
}
