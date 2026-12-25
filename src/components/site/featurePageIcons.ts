import type { ComponentType } from "react";
import {
  BookingIcon,
  CalendarIcon,
  ConnectIcon,
  DepositIcon,
  FormIcon,
  HistoryIcon,
  InsightsIcon,
  LocationIcon,
  LoyaltyIcon,
  NextyIcon,
  PaymentIcon,
  ProtectIcon,
  type FeatureIconProps,
} from "@/components/icons/FeatureIcons";

type FeatureIcon = ComponentType<FeatureIconProps>;

/** One icon per section, in the order the sections appear in seo-content.json. */
export const SECTION_ICONS: Record<string, FeatureIcon[]> = {
  "/online-booking-software": [BookingIcon, DepositIcon, InsightsIcon],
  "/business-management-software": [CalendarIcon, HistoryIcon, InsightsIcon],
  "/booking-software-south-africa": [BookingIcon, PaymentIcon, LocationIcon, ConnectIcon],
  "/client-management": [HistoryIcon, FormIcon, LoyaltyIcon],
  "/business-analytics": [InsightsIcon, CalendarIcon, NextyIcon],
  "/mobile-service-businesses": [LocationIcon, DepositIcon, CalendarIcon],
  "/payments": [BookingIcon, PaymentIcon, DepositIcon],
  "/consultation-forms": [HistoryIcon, FormIcon, ProtectIcon],
  "/business-growth": [InsightsIcon, NextyIcon, CalendarIcon],
};

/** The icon that stands for a whole page in "Keep exploring". */
export const PAGE_ICONS: Record<string, FeatureIcon> = {
  "/online-booking-software": BookingIcon,
  "/business-management-software": CalendarIcon,
  "/booking-software-south-africa": LocationIcon,
  "/client-management": HistoryIcon,
  "/business-analytics": InsightsIcon,
  "/mobile-service-businesses": LocationIcon,
  "/payments": PaymentIcon,
  "/consultation-forms": FormIcon,
  "/business-growth": NextyIcon,
  "/case-study/phenomebeauty": LoyaltyIcon,
  "/pricing": DepositIcon,
};
