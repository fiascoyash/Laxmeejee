// @vitest-environment node
import { it, expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
it('projects universal public pricing without exposing customer data', async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated;
      CREATE TABLE businesses(id text PRIMARY KEY, slug text, is_published boolean);
      CREATE TABLE business_records(business_id text, record_id text, collection text, deleted boolean, data jsonb);
      INSERT INTO businesses VALUES ('a','sample',true),('b','hidden',false);
      INSERT INTO business_records VALUES ('a','bay','activity_stations',false,'{"station":{"name":"Bay 1","kind":"carcare","ratePerHour":350,"pricingType":"fixed","priceUnit":"wash"},"active":{"customerName":"Private","phone":"123","pin":"9999","startedAt":1}}'),
      ('a','brochure','club_settings',false,'{"title":"Wash menu","statusTitle":"Live bays"}'),
      ('b','bay','activity_stations',false,'{"station":{"name":"Secret","ratePerHour":10}}');`);
    await db.exec(readFileSync('docs/club-brochure-setup.sql','utf8'));
    await db.exec('SET ROLE anon');
    const board = await db.query<Record<string, unknown>>("SELECT * FROM public_station_board('sample')");
    expect(board.rows[0]).toMatchObject({ name: 'Bay 1', pricing_type: 'fixed', price_unit: 'wash', status: 'busy' });
    expect(JSON.stringify(board.rows)).not.toMatch(/Private|9999|phone|customerName/);
    expect((await db.query("SELECT * FROM public_station_board('hidden')")).rows).toEqual([]);
    expect((await db.query<{ public_club_brochure: unknown }>("SELECT public_club_brochure('sample')")).rows[0]?.public_club_brochure).toMatchObject({ statusTitle:'Live bays' });
  } finally { await db.close(); }
}, 30000);
