import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronRight, ChevronsLeft, ChevronsRight, Heart, CalendarDays, MessageSquare, ClipboardList, Cake, TrendingUp, BarChart3 } from "lucide-react";
import {
  DashboardIcon,
  BookingsIcon,
  ServicesIcon,
  AvailabilityIcon,
  StockIcon,
  ClientManagementIcon,
  IntegrationsIcon,
  SettingsIcon,
  TermsIcon,
} from "@/components/icons/BrandIcons";
import { HelpCircle } from "lucide-react";
import { useTenant } from "@/contexts/TenantContext";
import { useTenantSettings } from "@/hooks/useSupabaseSettings";
import { useAdminViewport, type AdminViewport } from "@/hooks/use-admin-viewport";
import { ADMIN_NAV_GROUPS } from "@/components/admin/adminNavigation";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useStockAlerts } from "@/hooks/useStockAlerts";
import { useSupabaseBookings } from "@/hooks/useSupabaseBookings";

const iconMap: Record<string, React.ElementType> = {
  "Dashboard":          DashboardIcon,
  "Analytics":          BarChart3,
  "Calendar":           CalendarDays,
  "Bookings":           BookingsIcon,
  "Services":           ServicesIcon,
  "Availability":       AvailabilityIcon,
  "Stock":              StockIcon,
  "Client Management":  ClientManagementIcon,
  "Loyalty":            Heart,
  "Consistency Pricing": Heart,
  "Integrations":       IntegrationsIcon,
  "Communications":     MessageSquare,
  "Settings":           SettingsIcon,
  "Terms & Conditions": TermsIcon,
  "Help":               HelpCircle,
  "Recommendations":    TrendingUp,
  "Consultations":       ClipboardList,
  "Special Occasions":   Cake,
};

type NavItem =
  | { kind: "direct"; label: string; view: string }
  | { kind: "group";  label: string; icon: React.ElementType; children: string[] };

const groupIconMap: Record<string, React.ElementType> = {
  schedule: BookingsIcon,
  catalogue: ServicesIcon,
  clients: ClientManagementIcon,
  business: SettingsIcon,
};

const NAV: NavItem[] = [
  { kind: "direct", label: "Dashboard", view: "Dashboard" },
  { kind: "direct", label: "Analytics", view: "Analytics" },
  { kind: "direct", label: "Calendar", view: "Calendar" },
  { kind: "direct", label: "Recommendations", view: "Recommendations" },
  ...ADMIN_NAV_GROUPS.filter((group) => group.sidebarChildren.length > 0).map((group) => ({
    kind: "group" as const,
    label: group.label,
    icon: groupIconMap[group.iconKey],
    children: [...group.sidebarChildren],
  })),
];

const parentGroupOf = (view: string): string | null => {
  for (const item of NAV) {
    if (item.kind === "group" && item.children.includes(view)) return item.label;
  }
  return null;
};

interface AdminSidebarProps {
  views: string[];
  activeView: string;
  onSelect: (view: string) => void;
  isOpen: boolean;
  onClose?: () => void;
  viewport?: AdminViewport;
}

const DESKTOP_COLLAPSE_KEY = "ns_admin_sidebar_collapsed";

export interface AdminSidebarViewProps extends AdminSidebarProps {
  tenantName?: string | null;
  logoUrl?: string | null;
  stockAlerts: { out: number; low: number; total: number };
  pendingCount: number;
  isMobile: boolean;
  /** false in the marketing demo so it never touches a real admin's saved preference */
  persistCollapse?: boolean;
}

/** Presentational sidebar. Used by the live admin (via AdminSidebar) and the marketing demo. */
export const AdminSidebarView = ({
  views, activeView, onSelect, isOpen, onClose,
  tenantName, logoUrl: logoUrlProp = null, stockAlerts, pendingCount, isMobile,
  persistCollapse = true, viewport: viewportProp,
}: AdminSidebarViewProps) => {

  // Desktop-only icon-rail collapse. Mobile keeps its own full off-canvas
  // open/close behaviour (isOpen/onClose) — this is a separate axis.
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined" || !persistCollapse) return false;
    return window.localStorage.getItem(DESKTOP_COLLAPSE_KEY) === "1";
  });

  useEffect(() => {
    if (!persistCollapse) return;
    window.localStorage.setItem(DESKTOP_COLLAPSE_KEY, collapsed ? "1" : "0");
  }, [collapsed, persistCollapse]);

  const viewport = viewportProp ?? (isMobile ? "compact" : "desktop");
  const isCompact = viewport === "compact";
  const isTablet = viewport === "tablet";
  const [openRailGroup, setOpenRailGroup] = useState<string | null>(null);
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => {
    const parent = parentGroupOf(activeView);
    return parent ? new Set([parent]) : new Set();
  });

  const toggleGroup = (label: string) => {
    setOpenGroups(prev => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  };

  const handleSelect = (view: string) => {
    const parent = parentGroupOf(view);
    if (parent) setOpenGroups(prev => new Set([...prev, parent]));
    onSelect(view);
  };

  const getAbbreviation = (name: string) => {
    if (!name) return "NS";
    const words = name.split(" ").filter(Boolean);
    if (words.length >= 2) return words.slice(0, 2).map(w => w[0]?.toUpperCase()).join("");
    return name.slice(0, 2).toUpperCase();
  };

  const businessName = tenantName;
  const logoUrl      = logoUrlProp;
  const abbreviation = businessName ? getAbbreviation(String(businessName)) : "NS";
  const xPos = isCompact ? (isOpen ? 0 : "-100%") : 0;
  const railCollapsed = isTablet || (!isCompact && collapsed);

  // ── Child item ──────────────────────────────────────────────────────────────
  const renderChild = (view: string) => {
    if (!views.includes(view)) return null;
    const Icon       = iconMap[view] || DashboardIcon;
    const isActive   = activeView === view;
    const isStock    = view === "Stock";
    const isBookings = view === "Bookings";
    const hasOutage  = isStock && stockAlerts.out > 0;
    const hasLow     = isStock && stockAlerts.low > 0 && stockAlerts.out === 0;

    return (
      <button
        key={view}
        onClick={() => { handleSelect(view); onClose?.(); }}
        className={`relative flex items-center gap-3 pl-10 pr-4 py-2 rounded-xl text-sm font-medium transition-all duration-200 text-left w-full overflow-hidden ${
          isActive
            ? "bg-[#D99B43]/[0.14] text-[#F5CD8B] border border-[#D99B43]/20"
            : "text-white/35 hover:text-white/65 hover:bg-white/[0.03]"
        }`}
      >
        {isActive && (
          <motion.div
            layoutId="sidebar-active"
            className="absolute inset-0 rounded-xl bg-[#D99B43]/[0.12] border border-[#D99B43]/20"
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
          />
        )}
        <div className="relative z-10 w-4 h-4 shrink-0">
          {hasOutage && <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-red-500" />}
          {hasLow    && <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-amber-400" />}
          <Icon className="w-4 h-4" />
        </div>
        <span className="relative z-10 truncate">{view}</span>
        {isBookings && pendingCount > 0 && (
          <span className="relative z-10 ml-auto flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-white/[0.12] text-[10px] font-bold text-white">
            {pendingCount}
          </span>
        )}
        {isStock && stockAlerts.total > 0 && (
          <span className={`relative z-10 ml-auto flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold ${
            stockAlerts.out > 0 ? "bg-red-500/20 text-red-400" : "bg-amber-500/20 text-amber-400"
          }`}>
            {stockAlerts.total}
          </span>
        )}
      </button>
    );
  };

  // ── Direct nav item ──────────────────────────────────────────────────
  const renderDirect = (item: Extract<NavItem, { kind: "direct" }>) => {
    if (!views.includes(item.view)) return null;
    const Icon = iconMap[item.view] || DashboardIcon;
    const isActive = activeView === item.view;

    const button = (
      <button
        key={item.view}
        type="button"
        onClick={() => { handleSelect(item.view); onClose?.(); }}
        title={railCollapsed ? item.label : undefined}
        aria-label={item.label}
        aria-current={isActive ? "page" : undefined}
        className={`relative flex min-h-11 w-full items-center gap-3 rounded-xl text-left text-sm font-medium transition-all duration-200 overflow-hidden ${
          railCollapsed ? "justify-center px-0 py-2.5" : "px-4 py-2.5"
        } ${
          isActive ? "bg-[#D99B43]/[0.14] text-[#F5CD8B] border border-[#D99B43]/20" : "text-white/40 hover:text-white/70 hover:bg-white/[0.03]"
        }`}
      >
        {isActive && <motion.div layoutId="sidebar-active" className="absolute inset-0 rounded-xl bg-[#D99B43]/[0.12] border border-[#D99B43]/20" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
        <div className="relative z-10 w-4 h-4 shrink-0"><Icon className="w-4 h-4" /></div>
        {!railCollapsed && <span className="relative z-10 truncate">{item.label}</span>}
      </button>
    );

    if (!railCollapsed) return button;
    return (
      <Tooltip key={item.view}>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent side="right" className="nexty-glass-strong text-white">{item.label}</TooltipContent>
      </Tooltip>
    );
  };

  // ── Group header + collapsible children ─────────────────────────────────────
  const renderGroup = (item: Extract<NavItem, { kind: "group" }>) => {
    const visibleChildren = item.children.filter(v => views.includes(v));
    if (visibleChildren.length === 0) return null;
    const isExpanded = openGroups.has(item.label);
    const hasActive  = visibleChildren.includes(activeView);
    const GroupIcon  = item.icon;

    if (railCollapsed) {
      return (
        <Popover key={item.label} open={openRailGroup === item.label} onOpenChange={(open) => setOpenRailGroup(open ? item.label : null)}>
          <PopoverTrigger asChild>
            <button
              type="button"
              title={item.label}
              aria-label={item.label}
              aria-expanded={openRailGroup === item.label}
              className={`flex min-h-11 w-full items-center justify-center rounded-xl px-0 py-2.5 transition-colors duration-200 ${
                hasActive ? "text-white/85 bg-white/[0.05]" : "text-white/40 hover:text-white/70 hover:bg-white/[0.03]"
              }`}
            >
              <div className="w-4 h-4 shrink-0"><GroupIcon className="w-4 h-4" /></div>
            </button>
          </PopoverTrigger>
          <PopoverContent side="right" align="start" sideOffset={10} className="nexty-glass-strong z-[70] w-60 p-2 text-white">
            <p className="px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/35">{item.label}</p>
            <div className="flex flex-col gap-1">
              {visibleChildren.map((view) => {
                const Icon = iconMap[view] || DashboardIcon;
                const active = activeView === view;
                const isStock = view === "Stock";
                const isBookings = view === "Bookings";
                return (
                  <button
                    key={view}
                    type="button"
                    onClick={() => { handleSelect(view); onClose?.(); setOpenRailGroup(null); }}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                      active ? "bg-[#D99B43]/[0.14] text-[#F5CD8B]" : "text-white/65 hover:bg-white/[0.05] hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{view}</span>
                    {isBookings && pendingCount > 0 && <span className="rounded-full bg-white/[0.12] px-1.5 text-[10px] font-bold text-white">{pendingCount}</span>}
                    {isStock && stockAlerts.total > 0 && <span className={`rounded-full px-1.5 text-[10px] font-bold ${stockAlerts.out > 0 ? "bg-red-500/20 text-red-400" : "bg-amber-500/20 text-amber-400"}`}>{stockAlerts.total}</span>}
                  </button>
                );
              })}
            </div>
          </PopoverContent>
        </Popover>
      );
    }

    return (
      <div key={item.label} className="flex flex-col">
        <button
          onClick={() => toggleGroup(item.label)}
          className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 text-left w-full ${
            hasActive
              ? "text-white/85"
              : "text-white/40 hover:text-white/70 hover:bg-white/[0.03]"
          }`}
        >
          <div className="w-4 h-4 shrink-0">
            <GroupIcon className="w-4 h-4" />
          </div>
          <span className="flex-1 truncate">{item.label}</span>
          <motion.div
            animate={{ rotate: isExpanded ? 90 : 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 28 }}
            className="shrink-0"
          >
            <ChevronRight className={`w-3.5 h-3.5 ${ hasActive ? "text-white/40" : "text-white/20" }`} />
          </motion.div>
        </button>

        <AnimatePresence initial={false}>
          {isExpanded && (
            <motion.div
              key="children"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeInOut" }}
              className="overflow-hidden flex flex-col gap-0.5 pb-1"
            >
              {visibleChildren.map(renderChild)}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  return (
    <>
      {isCompact && isOpen && (
        <div className="fixed inset-0 z-40 bg-black/60" onClick={onClose} />
      )}

      <motion.aside
        animate={{ x: xPos, width: railCollapsed ? 76 : 256 }}
        transition={{ type: "spring", stiffness: 300, damping: 35 }}
        className={`${isCompact ? "fixed z-50" : "relative z-auto"} nexty-glass-strong flex flex-col h-dvh !rounded-none !border-y-0 !border-l-0 overflow-y-auto overflow-x-hidden shrink-0`}
      >
        {/* Brand header */}
        <div className={`flex items-center gap-3 py-5 border-b border-white/[0.05] ${railCollapsed ? "justify-center px-2" : "px-4"}`}>
          {!railCollapsed && (
            <div className="relative w-9 h-9 rounded-xl bg-white/[0.07] border border-white/[0.1] flex items-center justify-center overflow-hidden shrink-0">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={String(businessName)}
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                    const fallback = (e.currentTarget.parentNode as HTMLElement).querySelector(".logo-fallback") as HTMLElement | null;
                    if (fallback) fallback.style.display = "flex";
                  }}
                />
              ) : null}
              <span
                className="logo-fallback absolute inset-0 flex items-center justify-center text-[10px] font-bold text-white/60"
                style={{ display: logoUrl ? "none" : "flex" }}
              >
                {abbreviation}
              </span>
            </div>
          )}

          {!railCollapsed && (
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white/80 truncate">{businessName}</p>
              <p className="text-[10px] text-white/30">Admin</p>
            </div>
          )}

          {isCompact && !railCollapsed && (
            <button onClick={onClose} className="text-white/30 hover:text-white/60 transition-colors shrink-0" aria-label="Close navigation">
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
              </svg>
            </button>
          )}

          {/* Desktop-only rail collapse toggle */}
          {!isCompact && !isTablet && (
            <button
              onClick={() => setCollapsed((v) => !v)}
              className="flex min-h-11 min-w-11 items-center justify-center text-white/30 hover:text-white/60 transition-colors shrink-0"
              aria-label={railCollapsed ? "Expand navigation" : "Collapse navigation"}
              title={railCollapsed ? "Expand" : "Collapse"}
            >
              {railCollapsed ? <ChevronsRight className="w-4 h-4" /> : <ChevronsLeft className="w-4 h-4" />}
            </button>
          )}
        </div>

        {/* Nav */}
        <TooltipProvider delayDuration={250}>
        <nav aria-label="Main navigation" className={`flex flex-col gap-0.5 py-3 flex-1 ${railCollapsed ? "px-2" : "px-2"}`}>
          {NAV.map((item) =>
            item.kind === "direct" ? renderDirect(item) : renderGroup(item)
          )}
        </nav>
        </TooltipProvider>
      </motion.aside>
    </>
  );
};

const AdminSidebar = (props: AdminSidebarProps) => {
  const { tenantId }            = useTenant();
  const { data: tenant }        = useTenantSettings();
  const detectedViewport        = useAdminViewport();
  const viewport                = props.viewport ?? detectedViewport;
  const isMobile                = viewport === "compact";
  const stockAlerts             = useStockAlerts();
  const { data: bookings = [] } = useSupabaseBookings();
  const pendingCount = bookings.filter(b => b.status === "pending").length;

  return (
    <AdminSidebarView
      {...props}
      tenantName={tenant?.name || tenantId}
      logoUrl={tenant?.logo_url ?? null}
      stockAlerts={stockAlerts}
      pendingCount={pendingCount}
      isMobile={isMobile}
      viewport={viewport}
    />
  );
};

export default AdminSidebar;
