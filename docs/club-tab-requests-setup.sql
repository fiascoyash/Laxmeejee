-- OWNER-APPLIED ONLY: run in the ORIGINAL production Supabase SQL editor.
-- Lets a player with an unlocked live session send add-on items to the counter.
-- Items wait in the session as "requests" until the merchant accepts them onto the bill.
-- Prices come from shop_products (never from the phone). Same PIN/mobile check and
-- wrong-try limit as unlock_station_session. Max 5 pending requests, 20 lines, qty 1-20.
BEGIN;

CREATE OR REPLACE FUNCTION public.request_station_items(_slug text, _station_id text, _secret text, _items jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  biz uuid; rec jsonb; s jsonb; lines jsonb := '[]'::jsonb; it jsonb; p record; q int;
  secret text := regexp_replace(coalesce(_secret, ''), '\D', '', 'g');
BEGIN
  IF length(secret) > 10 THEN secret := right(secret, 10); END IF;
  IF length(secret) NOT IN (4, 10) OR jsonb_typeof(_items) <> 'array'
     OR jsonb_array_length(_items) = 0 OR jsonb_array_length(_items) > 20 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
  END IF;
  SELECT id INTO biz FROM public.businesses WHERE slug = lower(_slug) AND is_published;
  IF biz IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'invalid'); END IF;
  IF (SELECT count(*) FROM public.club_unlock_attempts
      WHERE business_id = biz AND station_id = _station_id AND at > now() - interval '10 minutes') >= 5 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'locked');
  END IF;

  SELECT data INTO rec FROM public.business_records
   WHERE business_id = biz AND collection = 'activity_stations' AND record_id = _station_id AND NOT deleted
   FOR UPDATE;
  IF rec IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'invalid'); END IF;
  s := rec->'active';
  IF s IS NULL OR jsonb_typeof(s) <> 'object' THEN RETURN jsonb_build_object('ok', false, 'reason', 'ended'); END IF;
  IF NOT (s->>'pin' = secret OR right(regexp_replace(coalesce(s->>'phone',''), '\D', '', 'g'), 10) = secret) THEN
    INSERT INTO public.club_unlock_attempts (business_id, station_id) VALUES (biz, _station_id);
    RETURN jsonb_build_object('ok', false, 'reason', 'wrong');
  END IF;
  IF jsonb_array_length(coalesce(s->'requests', '[]'::jsonb)) >= 5 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'busy');
  END IF;

  FOR it IN SELECT value FROM jsonb_array_elements(_items) LOOP
    q := CASE WHEN (it->>'qty') ~ '^\d+$' THEN (it->>'qty')::int ELSE 0 END;
    IF q < 1 OR q > 20 THEN RETURN jsonb_build_object('ok', false, 'reason', 'invalid'); END IF;
    SELECT sp.product_id, sp.name, sp.price INTO p FROM public.shop_products sp
     WHERE sp.business_id = biz AND sp.product_id = it->>'product_id' AND sp.in_stock;
    IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'invalid'); END IF;
    lines := lines || jsonb_build_object('productId', p.product_id, 'name', p.name, 'qty', q, 'price', p.price);
  END LOOP;

  UPDATE public.business_records
     SET data = jsonb_set(data, '{active,requests}',
           coalesce(data->'active'->'requests', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
             'id', gen_random_uuid()::text, 'at', (extract(epoch FROM now()) * 1000)::bigint, 'items', lines))),
         updated_at = now()
   WHERE business_id = biz AND collection = 'activity_stations' AND record_id = _station_id;
  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE ALL ON FUNCTION public.request_station_items(text, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_station_items(text, text, text, jsonb) TO anon, authenticated;

COMMIT;
