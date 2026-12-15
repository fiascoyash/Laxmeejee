# Tech invoice and quotation themes
- [ ] Add Tech Slate and Tech Monochrome presets for A4/A5 and a distinct monochrome Tech POS receipt.
- [ ] Connect template selection, live previews and PDF export while preserving existing templates and calculations.
- [ ] Verify template availability, PDF exports and desktop/mobile previews; physical printer checks require the owner's hardware.

# Saved ITC history
- [x] Show all existing shop-scoped saved months in the GSTR-2B Analyzer, including filename, save date, eligible input and month-end balance.
- [x] Verify history reload, save refresh, calculation, paging and failure handling with 17 passing checks and a clean preview build.
- [ ] Verify the history with live signed-in records after deployment — requires the owner's session; the sandbox cannot sign into the external account.

# Live ITC wallet & monthly GSTR-3B draft
- [ ] Add tested tax-head set-off, monthly sales/notes and eligible 2B totals.
- [ ] Add business-scoped ledger saving, live invoice/quotation strips and monthly CSV draft.
- [ ] Verify calculations, save failures, desktop/mobile screens and signed-in flow.
- [ ] Confirm owner applied the business-based ledger SQL; never apply database changes here.

# Billing data cloud sync
- [x] Prepare owner-applied business_records SQL with member-only access and local SQL tests.
- [x] Owner runs docs/business-records-setup.sql on the original database and confirms success.
- [x] Connect existing billing saves to per-shop cache, first-upload confirmation, record-level saves, retry queue, realtime refresh and save status.
- [x] Verify sync rules (19 checks) and clean build.
- [ ] Live signed-in check on two devices — needs the owner, to avoid test data in the real database.

# Add Stock
- [x] Keep Add Stock within the viewport with a scrolling form and fixed controls.
- [x] Validate unit-aware quantities/costs and save optional details with purchase/movement history exactly once.
- [x] Refresh existing product details and verify desktop/mobile saves and failures.

# Stage 1 — Tenant foundation
- [x] Shops + owner membership with per-shop data isolation
- [x] Owner sign-in (email, Google) and business setup
- [x] Public shop page at /shop/<address>
- [x] Stage 2: shop profile editor, counter QR, public catalogue, name sync

# Collected-order recovery
- [x] Allow GST billing from collected orders and reopening to Ready for pickup.
- [x] Verify recovery controls and failure handling.

# Stage 6 — Local discovery
- [x] Public homepage search for shops and products with city, locality, and category filters.
- [x] Keep owner billing separate and link search results to existing pickup storefronts.
- [x] Verify public visibility, search, filters, and mobile layout.

# Unified landing page
- [x] One homepage for customers (shop search) and shopkeepers (login), using the original Hisaaboo design.
- [x] Showcase newly added features: shop page, counter QR, pickup orders, live chime, 1-click GST bill, GST tools.

# Clear homepage routing
- [x] Default billing to the dashboard and return retired billing landing bookmarks to the shared homepage.
- [x] Add a visible Find local shops link to the billing header and verify public/merchant navigation.

# Online store hub — Option A
- [x] Replace the floating shop menu with sidebar store actions, a top-bar order bell, and sign-out.
- [x] Add a dashboard store hub with live catalogue/order counts, sharing, QR, and quick GST billing.
- [x] Verify live updates, compact layouts, and pickup recovery through GST invoice prefill; restore the checked order to Collected without saving an invoice.
- [x] Run all 64 behavior checks and confirm the signed-in desktop/compact views, QR, and catalogue controls have no page errors.

## Customer ordering & shop response (done)
- [x] Add products and place pickup orders straight from homepage search results
- [x] Customer order tracking page (/track) with accepted / ready / collected steps
- [x] 15-minute reply window for shops, reply timer in order queue, public response rating

## Nickname checkout & tracking
- [x] Playful nickname checkout with one Track Order button and saved active codes.
- [x] Mobile + nickname recovery for active orders only, with limited guesses and no phone-only lookup.
- [x] Validate Indian mobile numbers in guest checkout/tracking and normalize an optional +91 country code.
- [x] Verify checkout, reload recovery, privacy failures, and tracking on desktop/mobile; cancel the test order and verify saved-code cleanup. All 88 checks pass.

# Homepage resilience
- [x] Bundle the original hero illustration with the site instead of depending on a preview URL.
- [x] Keep the shared homepage visible when directory loading fails; show and verify an inline retry in the results area.
- [x] Verify desktop/mobile artwork, layout, forced-outage recovery, hydration, all 81 checks, and a clean preview build.

# About Us page
- [x] Founder-led About page at /about from the brief, with SEO metadata, sitemap entry and homepage menu/footer links.
- [x] Founder photo at the end of the page, bundled with the site so it works on Cloudflare.

# Table QR standees
- [x] "Counter & Table QR" tab: counter or table QR, single or bulk tables (up to 50), custom headline/message, shop colours, Powered by Hisaaboo footer, print 2/4 per A4, PNG download.
- [x] Shop page reads ?table=, shows "Ordering from Table X" with Clear, and tags the order.
- [x] Order queue, dashboard, instant alert and GST bill note show the table.

- [x] Table QR geofence setup, dashboard location labels, alert warning, merchant cancel reasons
- [x] Customer receipt confirmation, optional ratings and issues, private merchant read access, protected aggregate shop ratings and anti-fake-rating tests.
- [ ] Activate and verify live reviews — owner must run docs/customer-reviews-setup.sql on the original backend; no access to that database from here.

# Contact Us page
- [x] Finish the frontend with matching header/footer, contact sections, and working support links.
- [x] Verify email-draft submission, SEO, and desktop/mobile layouts; save the completed changes.
- [ ] Link the full Privacy Policy — waiting for the owner's approved URL; the inline contact notice is available meanwhile.
- [ ] Direct submission and confirmed receipt — requires an approved support workflow; frontend-only email drafts do not confirm delivery.

# Invoice cancellation and draft safeguards
- [x] Protect issued GST invoices from single/bulk deletion and retain cancellation/payment history.
- [x] Add cancellation controls, stock handling and read-only cancelled invoice views.
- [x] Exclude cancelled records from financial/GST totals, retain document-series reporting, and label drafts safely in previews/PDFs.
- [x] Run lifecycle, stock, report and document checks; live external-account verification requires the owner's session.

# Issued-invoice deletion fix
- [x] Allow deletion only for drafts and use in-app single/bulk confirmation.
- [x] Verify GST label fallback, storage guards, cancellation and draft deletion with automated and browser checks.

# Invoice edit audit history
- [x] Add detailed diffs and retained append-only audit records across invoice save, payment, cancellation and draft deletion paths.
- [x] Add read-only per-invoice and retained-history viewers across all invoice list views.
- [x] Run audit/lifecycle/sync tests and verify desktop/mobile rendering and a clean build.

# Invoice save confirmation
- [x] Keep the caller's updatedAt in storage.saveInvoice so saving an edited bill confirms instead of showing a red error.

# Universal activity sessions
- [x] Add merchant Live Sessions and Stations & Rates with shop-scoped, confirmed saves in existing records.
- [x] Start, pause/resume, add catalogue/custom items, end and retain immutable-rate session summaries.
- [x] Connect ended sessions to the existing draft-invoice form without claiming payment.
- [x] Verify session lifecycle, concurrent-save failures, invoice totals and navigation (309 tests pass).
- [x] Shop page: live availability gauge, rates & tariff, table QR privacy lock with PIN/mobile unlock, live clock/tab, ended-session summary and split bill.
- [ ] Activate it — owner runs docs/club-live-setup.sql on the original backend; until then the section stays hidden.
- [ ] Customer self-start on a vacant table — needs a counter-approval flow; not built yet.

# Universal service upgrade
- [x] Hourly/fixed pricing, service/duration check-in and upfront items; consistent totals and invoices.
- [x] Wide shop, horizontal/list cards and customizable live status heading.
- [x] Branded editable QR preview, A6/A5 print layouts and full-card PNG.
- [x] Tests and desktop/mobile browser checks; provide owner-applied public projection SQL.

- [ ] Owner re-runs updated docs/club-brochure-setup.sql to expose fixed pricing and custom status headings on the real shop. Live signed-in verification needs the owner’s external account; browser checks used sample records.
