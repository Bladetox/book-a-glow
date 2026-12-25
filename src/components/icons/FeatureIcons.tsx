import type { ReactNode } from "react";

/** Gold fills are accents; the ink outline carries the shape and its contrast. */
const GOLD = "#C8965A";
const INK = "#2E271F";

export type FeatureIconProps = { size?: number };

const Icon = ({ size = 26, children }: FeatureIconProps & { children: ReactNode }) => (
  <svg
    className="feature-icon"
    width={size}
    height={size}
    style={{ flexShrink: 0 }}
    viewBox="0 0 24 24"
    fill="none"
    stroke={INK}
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    {children}
  </svg>
);

/** Phone with a confirmed booking. */
export const BookingIcon = ({ size }: FeatureIconProps) => (
  <Icon size={size}>
    <path d="M16 9V4.5A2.5 2.5 0 0 0 13.5 2h-6A2.5 2.5 0 0 0 5 4.5v15A2.5 2.5 0 0 0 7.5 22H11" />
    <path d="M9.3 5h2.4" />
    <circle cx="16.5" cy="16.5" r="5.2" fill={GOLD} />
    <path d="m14.3 16.6 1.6 1.6 2.9-3.2" />
  </Icon>
);

/** Clipboard with answers and a signature. */
export const FormIcon = ({ size }: FeatureIconProps) => (
  <Icon size={size}>
    <rect x="4" y="4" width="16" height="18" rx="2.5" />
    <rect x="8.3" y="2" width="7.4" height="4.2" rx="1.4" fill={GOLD} />
    <path d="M8 10.5h8M8 13.8h5" />
    <path d="M8 18.3c1.2-2 2-2 2.3-.7s1.1.9 1.9-.1 1.5-.3 1.7.3 1.1.6 2.1.1" />
  </Icon>
);

/** Video camera with a person on screen. */
export const VideoIcon = ({ size }: FeatureIconProps) => (
  <Icon size={size}>
    <rect x="2" y="5" width="14" height="14" rx="3" />
    <path d="m16 10.7 6-3.2v9l-6-3.2z" fill={GOLD} />
    <circle cx="9" cy="10.3" r="1.9" />
    <path d="M5.6 16.2a3.5 3.5 0 0 1 6.8 0" />
  </Icon>
);

/** Shield over a bank card. */
export const PaymentIcon = ({ size }: FeatureIconProps) => (
  <Icon size={size}>
    <path d="M10.5 18H4.5A2.5 2.5 0 0 1 2 15.5v-9A2.5 2.5 0 0 1 4.5 4h15A2.5 2.5 0 0 1 22 6.5V9" />
    <path d="M2 8.5h20M5.5 14h3" />
    <path d="M17.5 11.5 22 13v3.4c0 2.6-1.9 4.4-4.5 5.6-2.6-1.2-4.5-3-4.5-5.6V13z" fill={GOLD} />
    <path d="m15.8 16.6 1.3 1.3 2.2-2.5" />
  </Icon>
);

/** Rand coin. */
export const DepositIcon = ({ size }: FeatureIconProps) => (
  <Icon size={size}>
    <circle cx="12" cy="12" r="10" />
    <circle cx="12" cy="12" r="7" fill={GOLD} stroke="none" />
    <path d="M9.9 16V8h2.7a2.3 2.3 0 0 1 0 4.6H9.9m2.7 0 2.2 3.4" />
  </Icon>
);

/** Client with a clock. */
export const HistoryIcon = ({ size }: FeatureIconProps) => (
  <Icon size={size}>
    <circle cx="9.5" cy="7" r="4.2" />
    <path d="M2 20.5c0-4 3.2-6.5 7.5-6.5" />
    <circle cx="17" cy="16.5" r="5.2" fill={GOLD} />
    <path d="M17 13.7v2.8l1.9 1.2" />
  </Icon>
);

/** Calendar with an open day. */
export const CalendarIcon = ({ size }: FeatureIconProps) => (
  <Icon size={size}>
    <rect x="2.5" y="4" width="19" height="17.5" rx="3" />
    <path d="M2.5 9.3h19M7.5 2v4M16.5 2v4" />
    <rect x="12.5" y="12.3" width="5.7" height="5.7" rx="1.4" fill={GOLD} />
    <path d="M6.5 13.5h2.5M6.5 17h2.5" />
  </Icon>
);

/** Heart with a gold centre. */
export const LoyaltyIcon = ({ size }: FeatureIconProps) => (
  <Icon size={size}>
    <path d="M12 21S2.5 15.6 2.5 8.9A5.2 5.2 0 0 1 12 6.2a5.2 5.2 0 0 1 9.5 2.7C21.5 15.6 12 21 12 21z" />
    <path d="M12 17.2s-5.8-3.5-5.8-7.7A2.5 2.5 0 0 1 12 8.7a2.5 2.5 0 0 1 5.8.8c0 4.2-5.8 7.7-5.8 7.7z" fill={GOLD} stroke="none" />
  </Icon>
);

/** Line graph with the latest point picked out. */
export const InsightsIcon = ({ size }: FeatureIconProps) => (
  <Icon size={size}>
    <path d="M2.5 2.5v16.5a2.5 2.5 0 0 0 2.5 2.5h16.5" />
    <path d="m6.3 16.5 4.2-6 4 3.2L19 6.5" />
    <circle cx="19.2" cy="6" r="2.3" fill={GOLD} />
  </Icon>
);

/** Nexty's orb. */
export const NextyIcon = ({ size }: FeatureIconProps) => (
  <Icon size={size}>
    <circle cx="12" cy="12" r="5.6" fill={GOLD} />
    <path d="M9.7 10.6a2.9 2.9 0 0 1 2-1.5" stroke="#FFFDFA" />
    <path d="M12 2a10 10 0 0 1 10 10M12 22A10 10 0 0 1 2 12" />
    <circle cx="19.1" cy="19.1" r="1.1" fill={INK} stroke="none" />
    <circle cx="4.9" cy="4.9" r="1.1" fill={INK} stroke="none" />
  </Icon>
);

/** Map pin. */
export const LocationIcon = ({ size }: FeatureIconProps) => (
  <Icon size={size}>
    <path d="M12 22S4 15.8 4 9.8a8 8 0 0 1 16 0C20 15.8 12 22 12 22z" />
    <circle cx="12" cy="9.8" r="3.3" fill={GOLD} />
  </Icon>
);

/** Two links of a chain. */
export const ConnectIcon = ({ size }: FeatureIconProps) => (
  <Icon size={size}>
    <rect x="1.8" y="7.5" width="12" height="9" rx="4.5" fill={GOLD} />
    <path d="M10.6 12a4.5 4.5 0 0 1 4.5-4.5h2.6a4.5 4.5 0 0 1 0 9h-2.6a4.5 4.5 0 0 1-4.5-4.5z" />
    <path d="M6.3 12h1.5M17 12h1.5" />
  </Icon>
);

/** Shield. */
export const ProtectIcon = ({ size }: FeatureIconProps) => (
  <Icon size={size}>
    <path d="M12 2l8.5 3.2v6.3c0 5-3.5 8.5-8.5 10.5-5-2-8.5-5.5-8.5-10.5V5.2z" />
    <path d="M12 6l4.8 1.8v3.9c0 2.9-1.9 5-4.8 6.3-2.9-1.3-4.8-3.4-4.8-6.3V7.8z" fill={GOLD} stroke="none" />
    <path d="m9.5 11.8 1.9 1.9 3.3-3.7" />
  </Icon>
);
