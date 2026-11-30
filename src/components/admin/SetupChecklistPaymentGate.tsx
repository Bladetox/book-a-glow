/**
 * SetupChecklistPaymentGate
 *
 * A self-contained 6th gate for SetupChecklist that renders the correct
 * payment setup instructions based on the tenant's plan.
 *
 * ┌──────────────────────────────────────────────────────────────────┐
 * │ Plan         │ Required                                          │
 * ├──────────────────────────────────────────────────────────────────┤
 * │ starter      │ PayShap registered number                         │
 * │ flow         │ At least one of: Yoco, iKhokha, or PayFast        │
 * │ professional │ At least one of: Yoco, iKhokha, or PayFast        │
 * │ studio       │ At least one of: Yoco, iKhokha, or PayFast        │
 * │ lifetime-free│ PayShap, or any of Yoco, iKhokha, PayFast         │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * HOW TO ADD TO SetupChecklist
 * ────────────────────────────
 * 1. Import this component into SetupChecklist.tsx:
 *
 *      import { SetupChecklistPaymentGate } from './SetupChecklistPaymentGate';
 *
 * 2. After the GATE_ITEMS.map(...) block, still inside <ul>:
 *
 *      <SetupChecklistPaymentGate onNavigate={onNavigate} />
 *
 * 3. Update the total count in SetupChecklist from 5 to 6.
 *
 * No other changes to existing files are needed.
 *
 * MARK COMPLETE LOGIC
 * ────────────────────
 * The gate reads which gateways are configured from the
 * get_payment_setup_status RPC (booleans only) and checks plan-appropriate
 * completion via hasCompletedPaymentSetup() from planConfig. It keeps
 * payment_setup_complete in app_settings in step with that result, so the
 * parent checklist can count it as a gate.
 *
 * NOTE: paynow_number is intentionally excluded from the query and gate
 * logic. PayNow is not a book-a-glow payment method.
 */

import React, { useEffect } from 'react';
import { CheckCircle2, Circle, ExternalLink } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { useUpsertAppSetting } from '@/hooks/useSupabaseSettings';
import {
  getPlanPaymentFocus,
  getPlanLabel,
  hasCompletedPaymentSetup,
  PAYMENT_SETUP_STATUS_KEY,
  isYocoPlan,
  isLifetimeFree,
} from '@/lib/planConfig';

interface Props {
  /** Pass AdminDashboard's onNavigate so the gate can deep-link to Integrations */
  onNavigate?: (section: string) => void;
}

/**
 * Which payment gateways the tenant has configured, as booleans. The browser
 * cannot read the tenants payment columns (and should not see keys), so this
 * comes from the get_payment_setup_status RPC, which checks each gateway
 * where it is actually configured. paynow is intentionally not part of it.
 */
function usePaymentSetupStatus(tenantId: string | null) {
  return useQuery({
    queryKey: [PAYMENT_SETUP_STATUS_KEY, tenantId],
    enabled: !!tenantId,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_payment_setup_status', {
        p_tenant_id: tenantId!,
      });
      if (error) throw error;
      return data?.[0] ?? null;
    },
  });
}

export function SetupChecklistPaymentGate({ onNavigate }: Props) {
  const { tenantId } = useTenant();
  const { data: tenant, isLoading } = usePaymentSetupStatus(tenantId);
  const upsertSetting = useUpsertAppSetting();
  const queryClient = useQueryClient();

  const plan = tenant?.plan ?? null;
  const lifetimeFree = isLifetimeFree(tenant?.is_lifetime_free);
  const paymentFocus = getPlanPaymentFocus(plan);
  const planLabel = getPlanLabel(plan, tenant?.is_lifetime_free);

  const done = !isLoading && !!tenant && hasCompletedPaymentSetup({
    plan,
    is_lifetime_free: tenant.is_lifetime_free,
    hasPayShap: tenant.has_payshap,
    hasYoco: tenant.has_yoco,
    hasIkhokha: tenant.has_ikhokha,
    hasPayfast: tenant.has_payfast,
  });

  // Keep the checklist flag aligned in both directions with live payment configuration.
  useEffect(() => {
    if (isLoading || !tenantId || !tenant) return;
    upsertSetting.mutate(
      { payment_setup_complete: done ? 'true' : 'false' },
      { onSuccess: () => queryClient.invalidateQueries({ queryKey: ['setup-checklist', tenantId] }) },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, isLoading, tenantId]);

  if (isLoading) return null;

  // Sub-items shown when gate is incomplete: any one of them completes it
  // (see hasCompletedPaymentSetup). Lifetime-free tenants on a card plan may
  // use PayShap or a card gateway.
  const payshapItem = { label: 'PayShap registered number', done: !!tenant?.has_payshap };
  const cardItems = [
    { label: 'Yoco secret key', done: !!tenant?.has_yoco },
    { label: 'iKhokha app ID and key', done: !!tenant?.has_ikhokha },
    { label: 'PayFast live keys', done: !!tenant?.has_payfast },
  ];
  const subItems = isYocoPlan(plan)
    ? (lifetimeFree ? [payshapItem, ...cardItems] : cardItems)
    : [payshapItem];

  return (
    <li
      className={[
        'flex items-start gap-3 px-5 py-3 transition-opacity',
        done ? 'opacity-50' : 'opacity-100',
      ].join(' ')}
    >
      {/* Status icon */}
      <span className="mt-0.5 shrink-0">
        {done ? (
          <CheckCircle2
            size={18}
            className="text-green-500"
            aria-label="Complete"
          />
        ) : (
          <Circle
            size={18}
            className="text-amber-600"
            aria-label="Incomplete"
          />
        )}
      </span>

      {/* Content */}
      <div className="flex-1 min-w-0">
        {/* Gate title */}
        <p
          className={[
            'text-sm font-medium',
            done
              ? 'line-through text-amber-500/60'
              : 'text-amber-200',
          ].join(' ')}
        >
          Set up payments
          {/* Plan + lifetime badge */}
          <span className="ml-2 text-[10px] font-semibold tracking-wide text-amber-500/70 normal-case">
            {planLabel}
          </span>
        </p>

        {/* Hint (only when not done) */}
        {!done && (
          <p className="mt-0.5 text-xs text-amber-400">
            {paymentFocus.hint}
          </p>
        )}

        {/* Sub-item checklist (only when not done) */}
        {!done && (
          <ul className="mt-2 flex flex-col gap-1.5">
            {subItems.map((sub) => (
              <li key={sub.label} className="flex items-center gap-1.5">
                {sub.done ? (
                  <CheckCircle2 size={13} className="text-green-500 shrink-0" />
                ) : (
                  <Circle size={13} className="text-amber-600/70 shrink-0" />
                )}
                <span
                  className={[
                    'text-xs',
                    sub.done
                      ? 'line-through text-amber-500/50'
                      : 'text-amber-300/80',
                  ].join(' ')}
                >
                  {sub.label}
                </span>
              </li>
            ))}
          </ul>
        )}

        {/* Deep-link to Integrations */}
        {!done && onNavigate && (
          <button
            onClick={() => onNavigate('Integrations')}
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-200 underline underline-offset-2 transition-colors"
          >
            <ExternalLink size={11} />
            Go to Integrations →
          </button>
        )}
      </div>
    </li>
  );
}
