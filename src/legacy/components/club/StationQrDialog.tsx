import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, Printer, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { tableUrl } from '@/lib/tableOrders';
import { storeTheme } from '@/lib/store-themes';
import type { Station } from '@/lib/clubSessions';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const TAGLINE = 'Digital Services, Live Sessions & Smart GST Billing';
const CTA = 'Own a business? Launch your digital store for free at www.hisaaboo.com';
const CSS = `*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;color:#111}.card{width:105mm;height:148mm;border:3mm solid var(--accent);border-radius:6mm;padding:5mm;display:flex;flex-direction:column;align-items:center;text-align:center;background:#fff;overflow:hidden;print-color-adjust:exact}.top{width:100%;background:var(--accent);color:var(--fg);border-radius:3mm;padding:3mm}.shop{font-size:17pt;font-weight:900;line-height:1.1;overflow-wrap:anywhere}.head{font-size:11pt;font-weight:700;margin-top:1mm}.msg{font-size:8.5pt;line-height:1.3;margin-top:2mm;white-space:pre-line;overflow-wrap:anywhere}.qr{width:58mm;height:58mm;margin-top:2mm}.spot{background:var(--deep);color:var(--deepfg);padding:1.5mm 5mm;border-radius:3mm;font-size:16pt;font-weight:900;max-width:100%;overflow-wrap:anywhere}.brand{margin-top:auto;border-top:.4mm dashed #bbb;padding-top:2mm;width:100%}.pb{font-size:10pt}.tag,.cta{font-size:7pt;margin-top:1mm}.cta{font-weight:700}.sheet{display:grid;break-after:page}.four{grid-template-columns:105mm 105mm;grid-template-rows:148mm 148mm}.two{grid-template-columns:148mm 148mm}.two .card{width:148mm;height:209mm;padding:8mm}.two .qr{width:85mm;height:85mm}.two .shop{font-size:24pt}.two .head{font-size:15pt}.two .msg{font-size:11pt}.two .spot{font-size:22pt}.two .pb{font-size:13pt}.two .tag,.two .cta{font-size:9pt}.slot{outline:.2mm dashed #999}`;
function card(name: string, qr: string, shop: string, headline: string, message: string, accent?: string | null) {
  const t = storeTheme(accent);
  return `<div class="card" style="--accent:${t.store};--fg:${t.fg};--deep:${t.deep};--deepfg:${t.id === 'charcoal' ? '#111' : '#fff'}"><div class="top"><div class="shop">${esc(shop)}</div><div class="head">${esc(headline)}</div></div><div class="msg">${esc(message)}</div><img class="qr" src="${qr}" alt="QR code"/><div class="spot">${esc(name)}</div><div class="brand"><div class="pb">⚡ Powered by <b>Hisaaboo</b></div><div class="tag">${TAGLINE}</div><div class="cta">${CTA}</div></div></div>`;
}
export function StationQrDialog({ station, stations = [], slug, shopName = '', accent, onClose }: { station: Station | null; stations?: Station[]; slug?: string; shopName?: string; accent?: string | null | undefined; onClose: () => void }) {
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);
  const [headline, setHeadline] = useState('Scan to View Services & Your Bill');
  const [message, setMessage] = useState('View services, follow your session and request add-ons. Ask the counter for your session PIN.');
  const [layout, setLayout] = useState<'four' | 'two'>('four');
  const [all, setAll] = useState(false);
  const [error, setError] = useState('');
  const url = station && slug ? tableUrl(window.location.origin, slug, station.name) : '';
  useEffect(() => { let alive = true; setQr(''); if (url) void QRCode.toDataURL(url, { width: 600, margin: 2 }).then(d => { if (alive) setQr(d); }).catch(() => { if (alive) setError('Could not generate the QR. Close this window and try again.'); }); return () => { alive = false; }; }, [url]);
  const preview = qr && station ? `<html><head><style>${CSS}body{display:flex;justify-content:center;padding:8px;background:transparent}</style></head><body>${card(station.name, qr, shopName, headline, message, accent)}</body></html>` : '';
  async function print() {
    if (!station || !slug || !qr) return;
    const w = window.open('', '_blank'); if (!w) { setError('Allow pop-ups to print your standee.'); return; }
    const chosen = all && stations.length ? stations : [station];
    const per = layout === 'four' ? 4 : 2;
    const cards = await Promise.all(chosen.map(async st => card(st.name, await QRCode.toDataURL(tableUrl(window.location.origin, slug, st.name), { width: 900, margin: 2 }), shopName, headline, message, accent)));
    const sheets = []; for (let i=0; i<cards.length; i+=per) sheets.push(`<div class="sheet ${layout}">${cards.slice(i,i+per).map(c => `<div class="slot">${c}</div>`).join('')}</div>`);
    w.document.write(`<html><head><title>${esc(shopName)} QR standees</title><style>@page{size:A4 ${layout === 'four' ? 'portrait' : 'landscape'};margin:0}${CSS}</style></head><body>${sheets.join('')}<script>window.onload=()=>window.print()<\/script></body></html>`); w.document.close();
  }
  async function download() {
    if (!qr || !station) return;
    const cv = document.createElement('canvas'); cv.width=800; cv.height=1100; const g=cv.getContext('2d'); if (!g) return;
    const t=storeTheme(accent); const img=new Image(); await new Promise<void>((resolve,reject) => { img.onload=()=>resolve(); img.onerror=reject; img.src=qr; });
    const lines = (text: string, y: number, font: string, color: string, width: number, lineHeight: number) => { g.font=font; g.fillStyle=color; let line=''; let at=y; for (const word of text.split(/\s+/)) { const next=`${line} ${word}`.trim(); if(g.measureText(next).width > width && line) { g.fillText(line,400,at); at+=lineHeight; line=word; } else line=next; } if(line) g.fillText(line,400,at); return at; };
    g.fillStyle='#fff';g.fillRect(0,0,800,1100);g.strokeStyle=t.store;g.lineWidth=20;g.strokeRect(10,10,780,1080);g.fillStyle=t.store;g.fillRect(35,35,730,160);g.textAlign='center';
    lines(shopName,90,'900 42px system-ui',t.fg,690,45);lines(headline,156,'700 25px system-ui',t.fg,690,30);
    lines(message,232,'400 22px system-ui','#444',690,27);g.drawImage(img,155,325,490,490);g.fillStyle=t.deep;g.fillRect(70,822,660,66);lines(station.name,866,'900 34px system-ui',t.id === 'charcoal' ? '#111' : '#fff',620,36);
    lines('⚡ Powered by Hisaaboo',944,'700 28px system-ui','#111',700,32);lines(TAGLINE,982,'400 20px system-ui','#444',700,23);lines(CTA,1024,'700 18px system-ui','#111',690,22);
    const a=document.createElement('a');a.href=cv.toDataURL('image/png');a.download=`${slug}-${station.name.replace(/\s+/g,'-').toLowerCase()}-standee.png`;a.click();
  }
  return <Dialog open={!!station} onOpenChange={v => { if (!v) onClose(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>QR standee · {station?.name}</DialogTitle><DialogDescription>Your shop-branded display with Hisaaboo marketing. Preview, print or download the complete card.</DialogDescription></DialogHeader>{!slug ? <p role="alert">Set up your online shop first to get a QR link.</p> : <div className="space-y-4">
    <label className="block text-sm">Headline<input className="mt-1 w-full rounded-md border px-3 py-2" maxLength={40} value={headline} onChange={e=>setHeadline(e.target.value)} /></label><label className="block text-sm">Message for customers<textarea className="mt-1 w-full rounded-md border px-3 py-2" maxLength={140} rows={2} value={message} onChange={e=>setMessage(e.target.value)} /></label>
    {preview ? <iframe title="Activity standee preview" srcDoc={preview} className="mx-auto block h-[420px] w-full max-w-[430px] sm:h-[590px] rounded-lg border bg-muted" /> : <p role="status">Making QR…</p>}
    <label className="block text-sm">Cards per page<select className="ml-2 rounded-md border p-2" value={layout} onChange={e=>setLayout(e.target.value as 'four'|'two')}><option value="four">4 per A4 page (A6)</option><option value="two">2 per A4 page (A5)</option></select></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)} />Print all spots ({stations.length})</label>
    <div className="grid gap-2 sm:flex sm:flex-wrap"><Button onClick={()=>void print()} disabled={!qr}><Printer className="size-4"/>Print standee</Button><Button variant="outline" disabled={!qr} onClick={()=>void download().catch(()=>setError('Could not download. Please try again.'))}><Download className="size-4"/>Download PNG</Button><Button variant="outline" onClick={()=>void navigator.clipboard.writeText(url).then(()=>setCopied(true)).catch(()=>setError('Could not copy. Please copy the link below.'))}><Copy className="size-4"/>{copied?'Copied':'Copy link'}</Button></div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}<p className="break-all text-xs text-muted-foreground">{url}</p><p className="text-xs text-muted-foreground">Renaming a spot needs a new printed QR. PNG downloads the selected spot.</p>
  </div>}</DialogContent></Dialog>;
}
