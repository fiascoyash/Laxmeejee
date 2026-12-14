<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Contact enquiries use validated email drafts only; never claim receipt or store form data without an approved support workflow. Public legal links require approved pages; the inline contact notice is not a full Privacy Policy.

- The Hisaaboo app lives in `src/legacy/` and renders client-only at `/billing`; preserve its hash navigation and localStorage. Shared billing-navigation helpers recognize billing bookmarks on `/`, default empty/invalid `/billing` hashes to `#home`, and redirect `/billing#landing` to `/` so only the public homepage renders the welcome screen and public section hashes stay public.
- Editing an existing invoice saves directly (status derived from recorded payments, Draft preserved); the payment decision dialog is only for new invoices or explicitly finalizing a draft — keeps editing and payment collection separate.
- `storage.saveInvoice` keeps the `updatedAt` the caller passed and only generates one when absent, because App.tsx verifies an edit by re-reading that exact stamp — regenerating it makes every saved edit show a false "Could not save changes" error.
- Invoice deletion uses the shared draft-only lifecycle guard in UI and storage; single/bulk draft deletion needs an in-app dialog and a fresh status preflight before stock changes. Issued invoices use cancellation regardless of GSTIN so blank snapshots cannot bypass protection.
- Keep desktop sidebar collapse separate from the mobile drawer state and use the existing shared hamburger; navigation closes only the drawer so desktop collapse survives page changes.
- Add Stock uses operation IDs, an invoker-permission RPC for atomic cloud histories, and snapshot-backed existing local keys for catalog/history; keep these boundaries to avoid duplicate increments and preserve the browser-local catalog. Additive decimal history fields retain compatibility with legacy integer workflows; use their fallback values in Product Details.
- The GSTR-2B Analyzer (Reports tab) parses workbooks fully in the browser (src/legacy/utils/gstr2b.ts) and keeps results only in component state; headline totals use original sheets only so amendments/reversals are never double-counted.
- The GSTR-3B preparation view (src/legacy/utils/gstr3b.ts + components/gst/Gstr3bPrep.tsx) is opened from the GSTR-2B Analyzer, keeps user inputs in component state only, prefers portal summary lines over row-level sums, and reads saved purchases read-only — so no records are created and nothing is double-counted.
- GSTR-1 exports (components/gst/Gstr1Exports.tsx + utils/gstr1Json.ts) only read invoices; invoice PDFs reuse exportTemplatePDF with returnBlob so ZIP PDFs match the normal invoice download.
- Credit/Debit Notes (src/legacy/utils/creditDebitNotes.ts, components/notes/) live only in localStorage key `hisaaboo_credit_debit_notes` and never modify invoices; GSTR-1 tables/JSON, GSTR-3B 3.1(a) books figure and customer khata all derive from those notes so adjustments are never stored twice.
- Invoice PDFs take a Rule 48 `copies` option in exportTemplatePDF; "All 3 copies" renders one multi-page PDF (never several downloads) and the default stays Original for Recipient.
- Tenancy: every cloud billing table carries `business_id` (defaulted by `current_business_id()`) and RLS via `is_business_member()`; businesses are created only through the `create_business` RPC (atomic shop + owner row). This keeps legacy billing inserts unchanged while isolating shops.
- `BusinessGate` wraps the legacy app at `/billing` for owner sign-in and onboarding; public shop pages live at `/shop/$slug` and read only published rows via a publishable-key server function.
- Public shop catalogue is a cloud snapshot (shop_products) the owner pushes from the browser-local catalogue; the local catalogue stays the source of truth.
- Online-store controls share the BusinessGate merchant-store context and existing settings/order dialogs; realtime refreshes the dashboard and navigation together, and GST billing uses the existing invoice event flow to avoid duplicate order state.
- Pickup-order recovery stays in the existing order queue and invoice event flow; status changes match business and prior status and confirm an updated row so stale or denied updates cannot appear successful.
- Public discovery owns `/` inside the original legacy LandingPage (heroSearch/directory slots) with URL-backed filters and Query loaders; server reads use anonymous publishable-key RLS, safe projections, and paged scans so owner sessions cannot reveal unpublished shops or private billing data.
- Shop response ratings come from pickup-order status timestamps stamped by a DB trigger and exposed only as aggregates (shop_response_stats) and code+phone lookups (track_pickup_order); never expose raw orders publicly. Active-code recovery requires phone plus case-insensitive nickname through a rate-limited RPC, never phone alone; browser-saved pickup references are separate from merchant billing storage and removed only after confirmed terminal status.

- Images the app imports or serves must be embedded as text (data-URL/base64 .ts modules, or a server route decoding them) — the owner's Lovable→GitHub export drops binary files and a missing import breaks the Cloudflare build.
- `.env.production` holds the original backend's public connection values and must stay in sync with the original backend — Vite production builds (Cloudflare) prefer it over `.env`, which the Lovable platform may rewrite to point at its own Cloud instance.
- Homepage search loads the whole public directory once (`loadDirectoryIndex`, same safe columns as `searchDirectory`) and does relevance, suggestions, tabs and nearby ranking in the browser (src/lib/localSearch.ts, src/lib/customerLocation.ts) — typing never waits on the network and the customer's location never leaves the device except for the optional reverse-geocode lookup.
- Homepage search navigations pass `resetScroll: false` and reveal results with a single scroll; never combine scrollIntoView with a router navigation that resets scroll (that caused the jump-and-snap-back bug).
- Table QR orders carry the table as a "[Table X]" prefix in the existing order note (src/lib/tableOrders.ts) and are parsed back for the queue, alerts and GST note — no database change needed.
- Customer feedback uses code-and-phone-authorized RPCs with immutable per-order submissions, private member reads and public aggregates only; docs/customer-reviews-setup.sql is an owner-applied original-backend setup script, never apply it to the unrelated managed database.

- Invoice audit diffs live in `src/legacy/utils/invoiceAudit.ts`; append independent `invoice_audit` entries through existing billing storage on save/payment/cancellation/deletion, never accept editable history or delete retained entries. Independent IDs preserve concurrent entries and deleted-draft history without schema changes.

- Merchant activity sessions use the existing business_records collection activity_stations, scoped by business ID; compare updated_at before updating one station so concurrent counters cannot overwrite sessions. No public access to these private records.
- LiveSessions keeps station/session writes server-confirmed, locks active rates and snapshots ended rates; stable per-session invoice IDs reopen the same bill and GST-inclusive tab amounts become manual invoice amounts to avoid adding tax twice.
- Customer Live Sessions views (src/components/tenant/LiveClub.tsx, src/lib/club-public.ts) read only through owner-applied definer RPCs in docs/club-live-setup.sql: the public board exposes tariff and free/busy, and session details need the PIN or full mobile with limited tries; the section hides when the RPCs are missing.
- Station QR standees (src/legacy/components/club/StationQrDialog.tsx) link to /shop/<slug>?table=<station name>, the same link LiveClub matches by name — so renaming a station needs a reprint.
- SpotForm keeps numbers as text (clearable); new add-ons save via onAddProducts into the local catalogue.
