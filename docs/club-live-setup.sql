-- OWNER-APPLIED ONLY: run in the ORIGINAL production Supabase SQL editor.
-- Adds read-only customer access to Live Sessions. No new data tables except a
-- small unlock-attempt log; private session records stay member-only.
BEGIN;

-- 1) Public station board: tariff + free/busy only. Never names, phones, PINs or bills.
DROP FUNCTION IF EXISTS public.public_station_board(text);
CREATE FUNCTION public.public_station_board(_slug text)
RETURNS TABLE (station_id text, name text, kind text, rate_per_hour numeric,
  min_minutes int, block_minutes int, status text, started_at bigint,
  title text, description text, image text, category text, activities jsonb, images jsonb,
  pricing_type text, price_unit text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.record_id,
         r.data->'station'->>'name',
         r.data->'station'->>'kind',
         (r.data->'station'->>'ratePerHour')::numeric,
         COALESCE((r.data->'station'->>'minMinutes')::int, 0),
         COALESCE((r.data->'station'->>'blockMinutes')::int, 1),
         CASE WHEN r.data->'active' IS NULL OR jsonb_typeof(r.data->'active') = 'null' THEN 'available'
              WHEN r.data->'active' ? 'pausedAt' THEN 'paused' ELSE 'busy' END,
         (r.data->'active'->>'startedAt')::bigint,
         r.data->'station'->>'title',
         r.data->'station'->>'description',
         r.data->'station'->>'image',
         r.data->'station'->>'category',
         r.data->'station'->'activities',
         r.data->'station'->'images',
         COALESCE(r.data->'station'->>'pricingType', 'hourly'),
         COALESCE(r.data->'station'->>'priceUnit', 'service')
  FROM public.business_records r
  JOIN public.businesses b ON b.id = r.business_id
  WHERE b.slug = lower(_slug) AND b.is_published
    AND r.collection = 'activity_stations' AND NOT r.deleted
  ORDER BY 2;
$$;
REVOKE ALL ON FUNCTION public.public_station_board(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_station_board(text) TO anon, authenticated;


-- 2) Player unlock: PIN or the full 10-digit mobile. Limited to 5 wrong tries
--    per station per 10 minutes. Returns the live tab, or the receipt of a
--    session ended in the last 6 hours.
CREATE TABLE IF NOT EXISTS public.club_unlock_attempts (
  business_id uuid NOT NULL, station_id text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS club_unlock_attempts_idx ON public.club_unlock_attempts (business_id, station_id, at);
ALTER TABLE public.club_unlock_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.club_unlock_attempts FROM anon, authenticated, PUBLIC;

CREATE OR REPLACE FUNCTION public.unlock_station_session(_slug text, _station_id text, _secret text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  biz uuid; rec jsonb; s jsonb; h jsonb; secret text := regexp_replace(coalesce(_secret, ''), '\D', '', 'g');
BEGIN
  IF length(secret) > 10 THEN secret := right(secret, 10); END IF;
  IF length(secret) NOT IN (4, 10) THEN RETURN jsonb_build_object('ok', false, 'reason', 'invalid'); END IF;
  SELECT id INTO biz FROM public.businesses WHERE slug = lower(_slug) AND is_published;
  IF biz IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'invalid'); END IF;
  IF (SELECT count(*) FROM public.club_unlock_attempts
      WHERE business_id = biz AND station_id = _station_id AND at > now() - interval '10 minutes') >= 5 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'locked');
  END IF;
  SELECT data INTO rec FROM public.business_records
   WHERE business_id = biz AND collection = 'activity_stations' AND record_id = _station_id AND NOT deleted;
  IF rec IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'invalid'); END IF;

  s := rec->'active';
  IF s IS NOT NULL AND jsonb_typeof(s) = 'object' AND
     (s->>'pin' = secret OR right(regexp_replace(coalesce(s->>'phone',''), '\D', '', 'g'), 10) = secret) THEN
    RETURN jsonb_build_object('ok', true, 'state', 'live', 'station', rec->'station',
      'session', s - 'pin' - 'phone');
  END IF;
  FOR h IN SELECT value FROM jsonb_array_elements(coalesce(rec->'history', '[]'::jsonb)) LOOP
    IF (h->>'endedAt')::bigint > (extract(epoch FROM now()) * 1000 - 6 * 3600 * 1000) AND
       (h->>'pin' = secret OR right(regexp_replace(coalesce(h->>'phone',''), '\D', '', 'g'), 10) = secret) THEN
      RETURN jsonb_build_object('ok', true, 'state', 'ended', 'station', h->'stationSnapshot',
        'session', h - 'pin' - 'phone' - 'stationSnapshot' - 'invoiceId');
    END IF;
  END LOOP;
  INSERT INTO public.club_unlock_attempts (business_id, station_id) VALUES (biz, _station_id);
  RETURN jsonb_build_object('ok', false, 'reason', 'wrong');
END;
$$;
REVOKE ALL ON FUNCTION public.unlock_station_session(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.unlock_station_session(text, text, text) TO anon, authenticated;

COMMIT;
