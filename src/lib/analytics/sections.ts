/** Analytics tab sections, in page order. Shared by the tab and Nexty. */
export type SectionId = "money" | "time" | "clients" | "lost" | "services" | "visits" | "travel";

export const SECTION_TITLES: Record<SectionId, string> = {
  money: "Money",
  time: "Time",
  clients: "Clients",
  lost: "Money lost",
  services: "Services",
  visits: "Booking link",
  travel: "Travel",
};
