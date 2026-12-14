import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestTabItems } from "@/lib/club-public";
import type { LiveTab } from "./LiveClub";
import type { useCart } from "./PickupCart";

type P = { product_id: string; name: string; price: number };

/** Cart checkout for a player with an unlocked live session: sends items to the counter for this spot's bill — no pickup name, phone or code. */
export function TabCheckout({ slug, tab, products, cart, onSent }: { slug: string; tab: LiveTab; products: P[]; cart: ReturnType<typeof useCart>; onSent: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);
  const lines = products.filter((p) => (cart.qty[p.product_id] ?? 0) > 0);
  const total = lines.reduce((s, p) => s + Number(p.price) * (cart.qty[p.product_id] ?? 0), 0);
  if (!lines.length) return sent ? (
    <p role="status" className="flex items-start gap-2 rounded-lg border border-primary bg-primary/5 p-4 text-sm font-semibold text-foreground"><CheckCircle2 className="size-5 shrink-0 text-primary" />Sent to the counter for {tab.stationName}. It joins your bill once they accept it.</p>
  ) : null;

  async function send() {
    setBusy(true); setErr("");
    const r = await requestTabItems(slug, tab.stationId, tab.secret, lines.map((p) => ({ product_id: p.product_id, qty: cart.qty[p.product_id] ?? 0 })));
    setBusy(false);
    if (r.ok) { cart.clear(); setSent(true); onSent(); return; }
    setErr(r.reason === "ended" ? "This session has ended. Please order at the counter."
      : r.reason === "busy" ? "You already have several requests waiting. Please wait for the counter to accept them."
      : r.reason === "locked" ? "Too many tries. Please wait 10 minutes or ask the counter."
      : r.reason === "unavailable" ? "Could not reach the shop right now. Please try again."
      : "Some items could not be added. Check they're in stock and try again.");
  }

  return (
    <div className="space-y-3 rounded-lg border p-4">
      <h2 className="text-lg font-semibold text-foreground">Add to {tab.stationName} bill</h2>
      <p className="rounded-md bg-muted px-3 py-2 text-xs font-medium text-foreground">Playing as {tab.customerName}. The counter brings it to you and adds it to your running bill.</p>
      <ul className="text-sm">
        {lines.map((p) => <li key={p.product_id} className="flex justify-between"><span>{p.name} × {cart.qty[p.product_id]}</span><span>₹{(Number(p.price) * (cart.qty[p.product_id] ?? 0)).toLocaleString("en-IN")}</span></li>)}
        <li className="mt-1 flex justify-between border-t pt-1 font-semibold"><span>Adds to your bill</span><span>₹{total.toLocaleString("en-IN")}</span></li>
      </ul>
      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      <Button type="button" size="lg" className="w-full" disabled={busy} onClick={() => void send()}>{busy ? "Sending…" : `Send to counter (${tab.stationName})`}</Button>
    </div>
  );
}
