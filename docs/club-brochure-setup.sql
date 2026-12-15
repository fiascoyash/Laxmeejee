-- OWNER-APPLIED ONLY: run in your own Supabase SQL editor.
-- Adds custom spot categories to the public board and the shop's own rate-card heading.
BEGIN;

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

CREATE OR REPLACE FUNCTION public.public_club_brochure(_slug text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object('title', left(r.data->>'title', 60), 'subtitle', left(r.data->>'subtitle', 140),
    'statusTitle', left(r.data->>'statusTitle', 60))
  FROM public.business_records r
  JOIN public.businesses b ON b.id = r.business_id
  WHERE b.slug = lower(_slug) AND b.is_published
    AND r.collection = 'club_settings' AND r.record_id = 'brochure' AND NOT r.deleted
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.public_club_brochure(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_club_brochure(text) TO anon, authenticated;

COMMIT;
