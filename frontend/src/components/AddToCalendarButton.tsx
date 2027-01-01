import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarPlus, ChevronDown, Download, ExternalLink, X } from 'lucide-react';
import {
  type GuestVoucher,
  type HotelPropertyInfo,
  buildGoogleCalendarUrl,
  downloadVoucherIcs,
} from '../types/guestPortal';

interface AddToCalendarButtonProps {
  voucher: GuestVoucher;
  property: HotelPropertyInfo;
  variant?: 'solid' | 'outline' | 'compact' | 'icon';
  align?: 'left' | 'right';
  className?: string;
}

export default function AddToCalendarButton({
  voucher,
  property,
  variant = 'outline',
  align = 'right',
  className = '',
}: AddToCalendarButtonProps) {
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false,
  );
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (isMobile) return; // Mobile uses backdrop click
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open, isMobile]);

  if (voucher.status === 'CANCELLED') return null;

  const isIcon = variant === 'icon';
  const btnClass =
    variant === 'solid'
      ? 'w-full bg-[#0077B6] text-white hover:bg-[#005F94] border border-[#0077B6] min-h-[38px] px-3.5 py-1.5 text-xs'
      : isIcon
        ? 'bg-white text-[#002B49] hover:bg-[#F1F5F9] border border-[#CBD5E1] h-9 w-9 p-0 shrink-0'
        : variant === 'compact'
          ? 'w-full bg-white text-[#002B49] hover:bg-[#F1F5F9] border border-[#CBD5E1] min-h-[38px] px-3 py-1.5 text-[11px]'
          : 'w-full bg-white text-[#002B49] hover:bg-[#F1F5F9] border border-[#CBD5E1] min-h-[36px] px-3 py-1.5 text-xs';

  const gcalUrl = buildGoogleCalendarUrl(voucher, property);

  return (
    <div ref={wrapRef} className={`no-print relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Add to Calendar"
        title="Add to Calendar"
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition cursor-pointer ${btnClass}`}
      >
        <CalendarPlus className="h-4 w-4 shrink-0" />
        {!isIcon && (
          <>
            <span className="whitespace-nowrap">Add to Calendar</span>
            <ChevronDown
              className={`h-3 w-3 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </>
        )}
      </button>

      {open &&
        (isMobile && typeof document !== 'undefined'
          ? createPortal(
              <div className="no-print fixed inset-0 z-[100] flex items-end justify-center p-3 bg-black/40 backdrop-blur-[1px]" onClick={() => setOpen(false)}>
                <div
                  className="w-full max-w-md overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-2xl"
                  style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC]">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#002B49]">
                      Add Stay to Calendar
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#E2E8F0]"
                      aria-label="Close"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <a
                    href={gcalUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setOpen(false)}
                    className="flex min-h-[50px] items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-[#0F172A] hover:bg-[#F1F5F9] transition"
                  >
                    <span>Google Calendar</span>
                    <ExternalLink className="h-4 w-4 text-[#0077B6]" />
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      downloadVoucherIcs(voucher, property);
                      setOpen(false);
                    }}
                    className="w-full flex min-h-[50px] items-center justify-between gap-2 border-t border-[#E2E8F0] px-4 py-3 text-sm font-semibold text-[#0F172A] hover:bg-[#F1F5F9] transition cursor-pointer text-left"
                  >
                    <span>Apple / Outlook (.ics)</span>
                    <Download className="h-4 w-4 text-[#0077B6]" />
                  </button>
                </div>
              </div>,
              document.body,
            )
          : (
              <div
                className={`absolute top-full mt-1.5 z-50 w-56 ${
                  align === 'right' ? 'right-0' : 'left-0'
                } overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-lg`}
              >
                <a
                  href={gcalUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] transition"
                >
                  <span>Google Calendar</span>
                  <ExternalLink className="h-3.5 w-3.5 text-[#64748B]" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    downloadVoucherIcs(voucher, property);
                    setOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-2 border-t border-[#E2E8F0] px-3.5 py-2.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] transition cursor-pointer text-left"
                >
                  <span>Apple / Outlook (.ics)</span>
                  <Download className="h-3.5 w-3.5 text-[#64748B]" />
                </button>
              </div>
            ))}
    </div>
  );
}
