import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Printer, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { tableUrl } from '@/lib/tableOrders';
import { KIND_LABEL, type Station } from '@/lib/clubSessions';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** One-tap QR standee for a station: links to /shop/<slug>?table=<station name>, which opens the customer companion. */
export function StationQrDialog({ station, slug, shopName, onClose }: { station: Station | null; slug?: string; shopName?: string; onClose: () => void }) {
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const url = station && slug ? tableUrl(window.location.origin, slug, station.name) : '';
  useEffect(() => {
    let alive = true; setQr('');
    if (url) void QRCode.toDataURL(url, { width: 600, margin: 1 }).then(d => { if (alive) setQr(d); });
    return () => { alive = false; };
  }, [url]);
  function print() {
    if (!station || !qr) return;
    const w = window.open('', '_blank'); if (!w) return;
    w.document.write(`<html><head><title>${esc(station.name)} QR</title><style>@page{size:A6;margin:0}body{margin:0;font-family:system-ui,sans-serif}
.c{width:105mm;height:148mm;box-sizing:border-box;border:3mm solid #111;border-radius:6mm;padding:5mm;display:flex;flex-direction:column;align-items:center;text-align:center}
.s{font-size:16pt;font-weight:900}.k{font-size:10pt;color:#555;margin-top:1mm}.n{margin-top:2mm;background:#111;color:#fff;font-weight:900;font-size:18pt;padding:1.5mm 6mm;border-radius:3mm}
img{width:62mm;height:62mm;margin-top:3mm}.r{font-size:12pt;font-weight:700;margin-top:2mm}.i{font-size:9pt;margin-top:2mm;line-height:1.35}.b{margin-top:auto;font-size:8pt;color:#666}</style></head>
<body><div class="c"><div class="s">${esc(shopName ?? '')}</div><div class="k">${esc(KIND_LABEL[station.kind])}</div><div class="n">${esc(station.name.toUpperCase())}</div>
<img src="${qr}"/><div class="r">₹${station.ratePerHour}/hour</div><div class="i">Scan to see your live time &amp; bill,<br/>split the bill and order snacks.<br/>Ask the counter for your 4-digit PIN.</div><div class="b">⚡ Powered by Hisaaboo</div></div>
<script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`);
    w.document.close();
  }
  return <Dialog open={!!station} onOpenChange={v => { if (!v) onClose(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto">
    <DialogHeader><DialogTitle>QR standee · {station?.name}</DialogTitle><DialogDescription>Stick this on the station. Customers scan it to follow their time, bill and order snacks.</DialogDescription></DialogHeader>
    {!slug ? <p role="alert" className="text-sm text-destructive">Set up your online shop first to get a QR link.</p> : <div className="space-y-4 text-center">
      {qr ? <img src={qr} alt={`QR code for ${station?.name ?? ''}`} className="mx-auto size-56 rounded-xl border" /> : <p role="status">Making QR…</p>}
      <p className="break-all text-xs text-muted-foreground">{url}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={print} disabled={!qr}><Printer className="h-4 w-4" />Print standee</Button>
        <Button variant="outline" disabled={!qr} onClick={() => { const a = document.createElement('a'); a.href = qr; a.download = `${slug}-${(station?.name ?? 'station').replace(/\s+/g, '-').toLowerCase()}-qr.png`; a.click(); }}><Download className="h-4 w-4" />Download</Button>
        <Button variant="outline" onClick={() => { void navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }); }}><Copy className="h-4 w-4" />{copied ? 'Copied' : 'Copy link'}</Button>
      </div>
      <p className="text-xs text-muted-foreground">The link uses the station name — if you rename the station, print a new QR.</p>
    </div>}
  </DialogContent></Dialog>;
}
