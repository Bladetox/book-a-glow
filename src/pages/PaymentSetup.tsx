import { useEffect, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, Clock, Eye, EyeOff, Loader2 } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { buildAdminUrl } from "@/lib/tenant-resolver";
import {
  loadPaymentSetup,
  paymentOptionsForPlan,
  savePaymentDetails,
  validatePaymentDetails,
  type PaymentOptionId,
  type PaymentTenant,
} from "@/lib/paymentSetup";

type View = "loading" | "load-failed" | "form" | "skipped" | "saved";

const primaryButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-lg border border-border px-5 text-sm font-medium transition-colors hover:bg-accent disabled:opacity-50";

/** Last, optional step of sign-up: connect one way for clients to pay. */
const PaymentSetup = () => {
  const navigate = useNavigate();
  const [view, setView] = useState<View>("loading");
  const [tenant, setTenant] = useState<PaymentTenant | null>(null);
  const [selected, setSelected] = useState<PaymentOptionId | null>(null);
  // Held in memory only: these are secret keys.
  const [values, setValues] = useState<Record<string, string>>({});
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    document.documentElement.classList.add("marketing-page");
    return () => document.documentElement.classList.remove("marketing-page");
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (cancelled) return;
        if (!session) {
          navigate("/login", { replace: true });
          return;
        }
        const setup = await loadPaymentSetup(session.user.id);
        if (cancelled) return;
        if (!setup) {
          navigate("/onboarding", { replace: true });
          return;
        }
        if (setup.connected) {
          window.location.replace(buildAdminUrl(setup.tenant.id));
          return;
        }
        const options = paymentOptionsForPlan(setup.tenant.plan);
        setTenant(setup.tenant);
        setSelected(options.length === 1 ? options[0].id : null);
        setValues(setup.tenant.phone ? { phone: setup.tenant.phone } : {});
        setView("form");
      } catch (err) {
        console.error("Payment setup could not load:", err);
        if (!cancelled) setView("load-failed");
      }
    })();
    return () => { cancelled = true; };
  }, [navigate, attempt]);

  useEffect(() => {
    if (view === "skipped" || view === "saved") headingRef.current?.focus();
  }, [view]);

  const options = paymentOptionsForPlan(tenant?.plan);
  const option = options.find((o) => o.id === selected) ?? null;
  const optionNames = options.length === 1 ? options[0].name : "Yoco, PayFast or iKhokha";

  const choose = (id: PaymentOptionId) => {
    setSelected(id);
    setErrors({});
    setSaveError("");
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!tenant || !option || saving) return;
    const problems = validatePaymentDetails(option, values);
    setErrors(problems);
    setSaveError("");
    const firstProblem = option.fields.find((f) => problems[f.key]);
    if (firstProblem) {
      document.getElementById(`pay-${firstProblem.key}`)?.focus();
      return;
    }
    setSaving(true);
    try {
      await savePaymentDetails(tenant.id, option.id, values);
      setValues({});
      setView("saved");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const dashboardLink = tenant && (
    <a href={buildAdminUrl(tenant.id)} className={primaryButton}>
      Go to my dashboard <span aria-hidden="true">→</span>
    </a>
  );

  return (
    <div className="nextslot-theme onboarding-shell min-h-dvh bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-4">
          <img src="/web-app-manifest-192x192.png" alt="NextSlot" width={40} height={40} />
          {view === "form" && <span className="text-sm text-muted-foreground">Last step, optional</span>}
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8">
        {view === "loading" && (
          <div role="status" className="flex flex-col items-center gap-4 py-16 text-sm text-muted-foreground">
            <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
            Loading…
          </div>
        )}

        {view === "load-failed" && (
          <div role="alert" className="space-y-4">
            <h1 className="text-2xl font-semibold tracking-tight">We couldn't load this step</h1>
            <p className="text-sm text-muted-foreground">
              Your business is set up. Try again, or log in and add payments later under Integrations.
            </p>
            <div className="flex flex-wrap gap-3">
              <button type="button" className={primaryButton} onClick={() => { setView("loading"); setAttempt((n) => n + 1); }}>
                Try again
              </button>
              <Link to="/login" className={secondaryButton}>Log in</Link>
            </div>
          </div>
        )}

        {view === "form" && (
          <form onSubmit={handleSubmit} noValidate className="space-y-6">
            <div className="space-y-2">
              <h1 className="text-2xl font-semibold tracking-tight">How should clients pay you?</h1>
              <p className="text-sm text-muted-foreground">
                Your business is set up. Clients can only finish a booking once a payment option is
                connected. No details at hand? Skip this and add them later in your dashboard.
              </p>
            </div>

            <fieldset className="space-y-3">
              <legend className="sr-only">Payment option</legend>
              {options.map((o) => (
                <label
                  key={o.id}
                  className={`relative flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-foreground ${
                    selected === o.id ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border bg-card hover:border-primary/50"
                  }`}
                >
                  <input
                    type="radio"
                    name="payment-option"
                    value={o.id}
                    checked={selected === o.id}
                    onChange={() => choose(o.id)}
                    disabled={saving}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-foreground/60"
                  >
                    {selected === o.id && <span className="h-2.5 w-2.5 rounded-full bg-foreground" />}
                  </span>
                  <span className="space-y-1">
                    <span className="block font-semibold">{o.name}</span>
                    <span className="block text-sm text-muted-foreground">{o.desc}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            {option && (
              <div className="space-y-4">
                {option.fields.map((field) => (
                  <div key={field.key} className="space-y-1.5">
                    <label htmlFor={`pay-${field.key}`} className="text-sm font-medium">{field.label}</label>
                    <div className="relative">
                      <input
                        id={`pay-${field.key}`}
                        type={field.secret && !shown[field.key] ? "password" : "text"}
                        inputMode={field.inputMode}
                        autoComplete={field.key === "phone" ? "tel" : "off"}
                        autoCapitalize="none"
                        spellCheck={false}
                        value={values[field.key] ?? ""}
                        disabled={saving}
                        onChange={(e) => {
                          setValues((v) => ({ ...v, [field.key]: e.target.value }));
                          setErrors((v) => ({ ...v, [field.key]: "" }));
                        }}
                        aria-invalid={!!errors[field.key]}
                        aria-describedby={`pay-${field.key}-hint${errors[field.key] ? ` pay-${field.key}-error` : ""}`}
                        className={`min-h-11 w-full rounded-lg border border-border bg-input px-3 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 ${field.secret ? "pr-12" : ""}`}
                      />
                      {field.secret && (
                        <button
                          type="button"
                          onClick={() => setShown((v) => ({ ...v, [field.key]: !v[field.key] }))}
                          aria-label={`${shown[field.key] ? "Hide" : "Show"} ${field.label}`}
                          className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-muted-foreground"
                        >
                          {shown[field.key] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      )}
                    </div>
                    {errors[field.key] && (
                      <p id={`pay-${field.key}-error`} role="alert" className="text-sm text-red-800">{errors[field.key]}</p>
                    )}
                    <p id={`pay-${field.key}-hint`} className="text-sm text-muted-foreground">{field.hint}</p>
                  </div>
                ))}
              </div>
            )}

            {saveError && (
              <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-red-800">
                {saveError}
              </p>
            )}

            <div className="flex flex-col gap-3 sm:flex-row-reverse sm:justify-start">
              <button type="submit" disabled={!option || saving} className={primaryButton}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {saving ? "Saving…" : "Save and continue"}
              </button>
              <button type="button" onClick={() => setView("skipped")} disabled={saving} className={secondaryButton}>
                Skip, I'll add this later
              </button>
            </div>
          </form>
        )}

        {view === "skipped" && (
          <div className="space-y-6">
            <Clock className="h-10 w-10 text-primary" aria-hidden="true" />
            <div className="space-y-2">
              <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
                No problem, add it when you're ready
              </h1>
              <p className="text-base">
                Until then, clients can see your booking page but can't finish a booking.
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4 text-sm">
              <p className="font-semibold">When you have your details</p>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
                {options.length > 1 ? (
                  <>
                    <li>In your dashboard, open Integrations.</li>
                    <li>Choose {optionNames} and enter your details.</li>
                  </>
                ) : (
                  <>
                    <li>In your dashboard, open Settings and save your PayShap number as your Contact Phone.</li>
                    <li>Open Integrations and switch on PayShap.</li>
                  </>
                )}
              </ol>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              {dashboardLink}
              <button type="button" onClick={() => setView("form")} className={secondaryButton}>
                Add payment details now
              </button>
            </div>
          </div>
        )}

        {view === "saved" && (
          <div className="space-y-6">
            <CheckCircle2 className="h-10 w-10 text-primary" aria-hidden="true" />
            <div className="space-y-2">
              <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
                {option?.name} is saved
              </h1>
              <p className="text-base">
                {option?.id === "payshap"
                  ? "Clients will see your number when they book. Confirm each booking once the money is in your account."
                  : "Clients can now pay when they book. Make a small test booking yourself before you share your link."}
              </p>
              <p className="text-sm text-muted-foreground">
                You can change this any time in your dashboard, under Integrations.
              </p>
            </div>
            <div className="flex">{dashboardLink}</div>
          </div>
        )}
      </main>
    </div>
  );
};

export default PaymentSetup;
