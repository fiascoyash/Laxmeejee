import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import type { Session, Station } from './clubSessions';

export type FinishedSession = Session & { endedAt: number; invoiceId: string; stationSnapshot: Station };
export type StationRecord = { station: Station; active?: Session; history: FinishedSession[] };
export type ClubRecord = { record_id: string; data: StationRecord; updated_at: string };
export interface ClubRepository {
  read(businessId: string): Promise<ClubRecord[]>;
  create(businessId: string, data: StationRecord): Promise<ClubRecord>;
  update(businessId: string, previous: ClubRecord, data: StationRecord): Promise<ClubRecord>;
  remove?(businessId: string, previous: ClubRecord): Promise<void>;
}
const client: SupabaseClient = supabase;
const collection = 'activity_stations';
const columns = 'record_id,data,updated_at';
const failed = 'Could not confirm the change. Check your connection and retry; the last saved session is unchanged.';
export const clubRepository: ClubRepository = {
  async read(businessId) {
    const rows: ClubRecord[] = [];
    for (let offset = 0; ; offset += 200) {
      const { data, error } = await client.from('business_records').select(columns)
        .eq('business_id', businessId).eq('collection', collection).eq('deleted', false)
        .order('record_id').range(offset, offset + 199).abortSignal(AbortSignal.timeout(20000));
      if (error) throw new Error('Could not load your sessions. Check your connection and existing shop-record access, then retry.');
      const page = (data ?? []) as ClubRecord[];
      rows.push(...page);
      if (page.length < 200) return rows;
    }
  },
  async create(businessId, data) {
    const { data: row, error } = await client.from('business_records').insert({
      business_id: businessId, collection, record_id: data.station.id, data, deleted: false,
    }).select(columns).abortSignal(AbortSignal.timeout(20000)).single();
    if (error || !row) throw new Error(failed);
    return row as ClubRecord;
  },
  async update(businessId, previous, data) {
    const { data: row, error } = await client.from('business_records').update({ data })
      .eq('business_id', businessId).eq('collection', collection).eq('record_id', previous.record_id)
      .eq('updated_at', previous.updated_at).eq('deleted', false)
      .select(columns).abortSignal(AbortSignal.timeout(20000)).maybeSingle();
    if (error) throw new Error(failed);
    if (!row) throw new Error('This station changed at another counter. Refresh and review it before trying again.');
    return row as ClubRecord;
  },
  async remove(businessId, previous) {
    // Soft delete with the same version check, so a spot that changed at another counter is never removed blindly.
    const { data: row, error } = await client.from('business_records').update({ deleted: true })
      .eq('business_id', businessId).eq('collection', collection).eq('record_id', previous.record_id)
      .eq('updated_at', previous.updated_at).eq('deleted', false)
      .select('record_id').abortSignal(AbortSignal.timeout(20000)).maybeSingle();
    if (error) throw new Error(failed);
    if (!row) throw new Error('This spot changed at another counter. Refresh and try again.');
  },
};

/** Rate-card heading on the shop page, kept as one private record (collection club_settings, id brochure). */
export type BrochureSettings = { title: string; subtitle: string; statusTitle?: string };
export async function readBrochure(businessId: string): Promise<BrochureSettings | null> {
  const { data, error } = await client.from('business_records').select('data')
    .eq('business_id', businessId).eq('collection', 'club_settings').eq('record_id', 'brochure').eq('deleted', false).maybeSingle();
  if (error || !data) return null;
  return (data as { data: BrochureSettings }).data;
}
export async function saveBrochure(businessId: string, value: BrochureSettings): Promise<void> {
  const q = () => client.from('business_records');
  const { data: found, error: readError } = await q().select('record_id')
    .eq('business_id', businessId).eq('collection', 'club_settings').eq('record_id', 'brochure').maybeSingle();
  if (readError) throw new Error(failed);
  const { error } = found
    ? await q().update({ data: value, deleted: false }).eq('business_id', businessId).eq('collection', 'club_settings').eq('record_id', 'brochure')
    : await q().insert({ business_id: businessId, collection: 'club_settings', record_id: 'brochure', data: value, deleted: false });
  if (error) throw new Error('Could not save the heading. Check your connection and retry.');
}
