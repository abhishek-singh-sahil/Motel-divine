import { useState } from 'react';
import {
  BadgePercent,
  BedDouble,
  Globe,
  MapPin,
  PartyPopper,
  UtensilsCrossed,
  Wine,
  X,
  ZoomIn,
} from 'lucide-react';

const MENU_PAGES = [
  { id: 1, label: 'Menu', src: '/motelmenu/page-1.webp', alt: 'Motel Divine Menu Page 1' },
  { id: 2, label: 'Breakfast', src: '/motelmenu/page-2.webp', alt: 'Motel Divine Breakfast Page 2' },
  { id: 3, label: 'Combos', src: '/motelmenu/page-3.webp', alt: 'Motel Divine Combos Page 3' },
  { id: 4, label: 'Coupons', src: '/motelmenu/page-4.webp', alt: 'Motel Divine Coupons Page 4' },
];

const LINKS = [
  { label: 'For Room', sub: 'Room Tariff & Stay', href: 'https://www.moteldivine.co.in/rooms', icon: BedDouble },
  { label: 'For Party', sub: 'Banquet & Party Plans', href: 'https://www.moteldivine.co.in/party', icon: PartyPopper },
  { label: 'Family Meals', sub: 'Full Food Menu', href: 'https://www.moteldivine.co.in/food', icon: UtensilsCrossed },
  { label: 'Bar Menu', sub: 'Drinks & Beverages', href: 'https://www.moteldivine.co.in/bar', icon: Wine },
  { label: 'EMI Offers', sub: 'Easy Payment Plans', href: 'https://www.moteldivine.co.in/others', icon: BadgePercent },
  { label: 'Google Location', sub: 'Motel Divine International', href: 'https://goo.gl/maps/1k2khCSy8zoQMF368', icon: MapPin },
  { label: 'Hotel Heavens Garden', sub: 'Partner Property', href: 'https://moteldivine.co.in/hotel-heavens-garden', icon: Globe },
];

export default function MotelMenuPage() {
  const [zoomed, setZoomed] = useState<(typeof MENU_PAGES)[number] | null>(null);

  return (
    <div className="min-h-screen bg-[#f7f3ec] text-[#302720] pb-10">
      <header className="sticky top-0 z-30 bg-[#49352a] text-[#f7f3ec] px-4 py-3 shadow-md">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div>
            <h1 className="text-base font-extrabold tracking-tight">Motel Divine International</h1>
            <p className="text-[11px] text-[#e8dcc8]">Digital Menu &amp; Guest Catalogue</p>
          </div>
          <a
            href="#quick-links"
            className="px-3 py-1 rounded-full bg-[#e8dcc8] text-[#34251e] text-xs font-bold"
          >
            Quick Links
          </a>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-3 sm:p-4 space-y-4">
        <div className="space-y-3">
          {MENU_PAGES.map((page) => (
            <div
              key={page.id}
              onClick={() => setZoomed(page)}
              className="relative bg-white rounded-2xl border border-[#d4c0a5] overflow-hidden shadow-sm cursor-pointer group"
            >
              <div className="px-3 py-1.5 bg-[#e8dcc8] text-[#34251e] text-xs font-extrabold flex items-center justify-between">
                <span>{page.label}</span>
                <span className="inline-flex items-center gap-1 text-[10px]">
                  <ZoomIn className="w-3 h-3" /> Tap to zoom
                </span>
              </div>
              <img src={page.src} alt={page.alt} className="w-full h-auto block" loading="lazy" />
            </div>
          ))}
        </div>

        <section id="quick-links" className="pt-2 space-y-2.5">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#49352a]">
            Quick Links
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-3 p-3 rounded-xl bg-white border border-[#d4c0a5] hover:border-[#49352a] shadow-2xs"
                >
                  <div className="w-9 h-9 rounded-lg bg-[#e8dcc8] text-[#49352a] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-[#302720]">{item.label}</div>
                    <div className="text-[11px] text-[#958273]">{item.sub}</div>
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      </main>

      {zoomed && (
        <div
          onClick={() => setZoomed(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm p-3 flex flex-col items-center justify-center"
        >
          <button
            type="button"
            onClick={() => setZoomed(null)}
            className="mb-2 inline-flex items-center gap-1 px-4 py-1.5 rounded-full bg-[#e8dcc8] text-[#34251e] text-xs font-extrabold"
          >
            Close <X className="w-4 h-4" />
          </button>
          <img
            src={zoomed.src}
            alt={zoomed.alt}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[86vh] max-w-full rounded-xl shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
