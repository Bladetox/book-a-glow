import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: string[] = [];
let phoneSaved = true;
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: "token" } } }) },
    from: (table: string) => ({
      update: (row: unknown) => {
        calls.push(`${table}:${JSON.stringify(row)}`);
        return { eq: () => ({ select: async () => ({ data: phoneSaved ? [{ id: "t" }] : [], error: null }) }) };
      },
      upsert: async (rows: { key: string; value: string }[]) => {
        calls.push(`${table}:${rows.map((r) => `${r.key}=${r.value}`).join(",")}`);
        return { error: null };
      },
    }),
  },
}));

import {
  paymentOptionsForPlan,
  savePaymentDetails,
  toSaCellNumber,
  validatePaymentDetails,
} from "./paymentSetup";

const card = paymentOptionsForPlan("professional");
const option = (id: string) => [...card, ...paymentOptionsForPlan("starter")].find((o) => o.id === id)!;
const respond = (status: number, body: unknown) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));

beforeEach(() => {
  calls.length = 0;
  phoneSaved = true;
  vi.unstubAllGlobals();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("payment options per plan", () => {
  it("offers PayShap on Starter and card providers on the other plans", () => {
    expect(paymentOptionsForPlan("starter").map((o) => o.id)).toEqual(["payshap"]);
    for (const plan of ["flow", "professional", "studio"]) {
      expect(paymentOptionsForPlan(plan).map((o) => o.id)).toEqual(["yoco", "payfast", "ikhokha"]);
    }
  });
});

describe("validation", () => {
  it("normalises South African cellphone numbers and rejects others", () => {
    for (const raw of ["082 123 4567", "+27 82 123 4567", "0027821234567", "27821234567"]) {
      expect(toSaCellNumber(raw)).toBe("0821234567");
    }
    for (const raw of ["", "12345", "0111234567", "+44 7700 900123"]) expect(toSaCellNumber(raw)).toBeNull();
  });

  it("accepts only a live Yoco secret key", () => {
    expect(validatePaymentDetails(option("yoco"), { secret_key: "sk_live_x" })).toEqual({});
    for (const key of ["", "sk_test_x", "pk_live_x", "x"]) {
      expect(validatePaymentDetails(option("yoco"), { secret_key: key }).secret_key).toBeTruthy();
    }
  });

  it("requires every field, including the PayFast passphrase", () => {
    expect(Object.keys(validatePaymentDetails(option("payfast"), { merchant_id: "1", merchant_key: "k" }))).toEqual(["passphrase"]);
    expect(Object.keys(validatePaymentDetails(option("ikhokha"), {}))).toEqual(["app_id", "app_key"]);
  });
});

describe("saving", () => {
  it("saves the PayShap number before switching PayShap on", async () => {
    await savePaymentDetails("t", "payshap", { phone: "+27 82 123 4567" });
    expect(calls).toEqual([
      'tenants:{"phone":"0821234567"}',
      "app_settings:payshap_phone=0821234567,feature_flag_payshap_payments=true,payshap_enabled=true",
    ]);
  });

  it("leaves PayShap off when the number was not saved", async () => {
    phoneSaved = false;
    await expect(savePaymentDetails("t", "payshap", { phone: "0821234567" })).rejects.toThrow(/couldn't save/);
    expect(calls).toHaveLength(1);
  });

  it("reports a Yoco key that Yoco did not accept", async () => {
    respond(200, { success: true, webhook_registered: false, warning: "raw detail" });
    await expect(savePaymentDetails("t", "yoco", { secret_key: "sk_live_x" })).rejects.toThrow(/Yoco didn't accept/);
  });

  it("does not show raw server errors", async () => {
    respond(500, { error: "relation does not exist" });
    await expect(savePaymentDetails("t", "ikhokha", { app_id: "a", app_key: "k" })).rejects.toThrow(/couldn't save/);
  });

  it("sends live mode", async () => {
    respond(200, { success: true });
    await savePaymentDetails("t", "payfast", { merchant_id: " 1 ", merchant_key: "k", passphrase: "p" });
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toMatch(/save-payfast-keys$/);
    expect(JSON.parse(String(init?.body))).toEqual({ mode: "live", merchant_id: "1", merchant_key: "k", passphrase: "p" });
  });
});
