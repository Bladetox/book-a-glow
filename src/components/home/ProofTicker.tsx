import { FONT_BODY } from "./tokens";
import {
  BookingIcon,
  FormIcon,
  VideoIcon,
  PaymentIcon,
  DepositIcon,
  HistoryIcon,
  CalendarIcon,
  LoyaltyIcon,
  InsightsIcon,
  NextyIcon,
} from "@/components/icons/FeatureIcons";

const ITEMS = [
  { label: "Online bookings", Icon: BookingIcon },
  { label: "Online consultation & consent forms", Icon: FormIcon },
  { label: "Video consultations", Icon: VideoIcon },
  { label: "Trusted payments (PayShap, Yoco, iKhokha, PayFast)", Icon: PaymentIcon },
  { label: "Deposits", Icon: DepositIcon },
  { label: "Client history", Icon: HistoryIcon },
  { label: "Calendar & availability", Icon: CalendarIcon },
  { label: "Loyalty & retention", Icon: LoyaltyIcon },
  { label: "Business insights", Icon: InsightsIcon },
  { label: "Nexty recommendations", Icon: NextyIcon },
];

export const ProofTicker = () => (
  <div className="home-proof-ticker" style={{
    borderTop:    "1px solid rgba(212,165,116,0.10)",
    borderBottom: "1px solid rgba(212,165,116,0.10)",
    padding: "14px 0",
    overflow: "hidden",
    background: "rgba(184,139,82,0.08)",
  }}>
    <div
      className="proof-track"
      style={{ display: "flex", gap: 0, width: "max-content" }}
    >
      {[...ITEMS, ...ITEMS].map(({ label, Icon }, i) => (
        <div key={i} aria-hidden={i >= ITEMS.length || undefined} style={{
          display: "inline-flex", alignItems: "center", gap: 10,
          padding: "0 24px",
          fontFamily: FONT_BODY,
          fontSize: 13, fontWeight: 600,
          color: "#51483D",
          whiteSpace: "nowrap",
        }}>
          <Icon />
          {label}
        </div>
      ))}
    </div>
  </div>
);
