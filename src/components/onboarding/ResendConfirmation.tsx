import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { resendConfirmation } from "@/lib/onboarding";

const COOLDOWN_SECONDS = 60;

/** "Resend email" with the one-minute wait the mail service enforces. */
const ResendConfirmation = ({ email }: { email: string }) => {
  const [sending, setSending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const handleResend = async () => {
    setSending(true);
    setMessage("");
    const error = await resendConfirmation(email);
    setSending(false);
    setMessage(error ?? `If ${email.trim()} still needs confirming, a new link is on its way. Check spam too.`);
    if (!error) setSecondsLeft(COOLDOWN_SECONDS);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
      <button
        type="button"
        onClick={handleResend}
        disabled={sending || secondsLeft > 0 || !email.trim()}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-current px-5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
      >
        {sending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {secondsLeft > 0 ? `Resend in ${secondsLeft}s` : "Resend email"}
      </button>
      <p role="status" className="max-w-sm text-center text-sm">{message}</p>
    </div>
  );
};

export default ResendConfirmation;
