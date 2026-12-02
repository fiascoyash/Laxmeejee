import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { ITC_HEADS, validPeriod, type TaxAmounts } from '@/legacy/utils/rule88a';

export type ItcLedger = {
  business_id: string; period_month: string;
  igst_input: number; cgst_input: number; sgst_input: number;
  opening_igst: number; opening_cgst: number; opening_sgst: number;
  source_filename: string | null; updated_at: string;
};
const columns = 'business_id,period_month,igst_input,cgst_input,sgst_input,opening_igst,opening_cgst,opening_sgst,source_filename,updated_at';
// Owner-applied table: reuse the original client; do not change generated types or connections.
const client: SupabaseClient = supabase;
export function ledgerAmounts(row: ItcLedger | null | undefined) {
  return {
    opening: { igst: Number(row?.opening_igst || 0), cgst: Number(row?.opening_cgst || 0), sgst: Number(row?.opening_sgst || 0) },
    input: { igst: Number(row?.igst_input || 0), cgst: Number(row?.cgst_input || 0), sgst: Number(row?.sgst_input || 0) },
  };
}
export function ledgerPayload(businessId: string, period: string, opening: TaxAmounts, input: TaxAmounts, filename: string | null) {
  if (!businessId || !validPeriod(period)) throw new Error('Select a shop and a valid month.');
  for (const amounts of [opening, input]) for (const h of ITC_HEADS) {
    if (!Number.isFinite(amounts[h]) || amounts[h] < 0 || amounts[h] > 9999999999.99) throw new Error('Enter valid non-negative ITC amounts, up to 9,999,999,999.99.');
  }
  const r = (n: number) => Math.round(n * 100) / 100;
  return { business_id: businessId, period_month: period,
    igst_input: r(input.igst), cgst_input: r(input.cgst), sgst_input: r(input.sgst),
    opening_igst: r(opening.igst), opening_cgst: r(opening.cgst), opening_sgst: r(opening.sgst),
    source_filename: filename, updated_at: new Date().toISOString() };
}
export async function readItcLedger(businessId: string, period: string, signal?: AbortSignal): Promise<ItcLedger | null> {
  if (!businessId || !validPeriod(period)) throw new Error('Select a shop and month.');
  let query = client.from('gst_itc_ledger').select(columns).eq('business_id', businessId).eq('period_month', period);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error('ITC could not be loaded. Check your connection and the shop-based gst_itc_ledger setup.');
  return data ? data as ItcLedger : null;
}
export async function saveItcLedger(payload: ReturnType<typeof ledgerPayload>): Promise<ItcLedger> {
  const { data, error } = await client.from('gst_itc_ledger').upsert(payload, { onConflict: 'business_id,period_month' })
    .select(columns).abortSignal(AbortSignal.timeout(20000)).single();
  if (error || !data || data['business_id'] !== payload.business_id || data['period_month'] !== payload.period_month) {
    throw new Error('ITC save was not confirmed. Your entries are still here; check your connection and retry.');
  }
  return data as ItcLedger;
}
export function subscribeItcLedger(businessId: string, changed: () => void) {
  const channel = client.channel(`itc-${businessId}-${crypto.randomUUID()}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'gst_itc_ledger', filter: `business_id=eq.${businessId}` }, changed).subscribe();
  return () => { void client.removeChannel(channel); };
}
/** Latest saved month strictly before `period`, used to roll unused credit forward. */
export async function readPreviousItcLedger(businessId: string, period: string, signal?: AbortSignal): Promise<ItcLedger | null> {
  if (!businessId || !validPeriod(period)) throw new Error('Select a shop and month.');
  let query = client.from('gst_itc_ledger').select(columns).eq('business_id', businessId).lt('period_month', period)
    .order('period_month', { ascending: false }).limit(1);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query.maybeSingle();
  if (error) throw new Error('Earlier ITC could not be loaded. Check your connection and retry.');
  return data ? data as ItcLedger : null;
}

/** Read every saved month; page to avoid the Data API row limit. */
export async function readItcHistory(businessId: string, signal?: AbortSignal): Promise<ItcLedger[]> {
  if (!businessId) throw new Error('Select a shop to view saved ITC.');
  const rows: ItcLedger[] = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    let query = client.from('gst_itc_ledger').select(columns).eq('business_id', businessId)
      .order('period_month', { ascending: false }).range(offset, offset + pageSize - 1);
    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query;
    if (error) throw new Error('Saved ITC history could not be loaded. Check your connection and retry.');
    const page = (data || []) as ItcLedger[];
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}
