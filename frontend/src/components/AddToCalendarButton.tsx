import { useEffect, useRef, useState } from 'react';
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
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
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
  }, [open]);

  if (voucher.status === 'CANCELLED') return null;

  const btnClass =
    variant === 'solid'
      ? 'bg-[#0077B6] text-white hover:bg-[#005F94] border border-[#0077B6] min-h-[38px] px-3.5 py-1.5 text-xs'
      : variant === 'icon'
        ? 'bg-white text-[#002B49] hover:bg-[#F1F5F9] border border-[#CBD5E1] h-9 w-9 p-0'
        : variant === 'compact'
          ? 'bg-white text-[#002B49] hover:bg-[#F1F5F9] border border-[#CBD5E1] min-h-[38px] px-3 py-1.5 text-[11px]'
          : 'bg-white text-[#002B49] hover:bg-[#F1F5F9] border border-[#CBD5E1] min-h-[36px] px-3 py-1.5 text-xs';

  return (
    <div ref={wrapRef} className={`no-print relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Add to Calendar"
        title="Add to Calendar"
        className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition cursor-pointer ${btnClass}`}
      >
        <CalendarPlus className="h-4 w-4 shrink-0" />
        {variant !== 'icon' && (
          <>
            <span className="whitespace-nowrap">Add to Calendar</span>
            <ChevronDown
              className={`h-3 w-3 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </>
        )}
      </button>

      {open && (
        <>
          {/* Mobile backdrop (prevents off-screen popover clipping in narrow WhatsApp WebView) */}
          <div
            className="fixed inset-0 z-40 bg-black/35 sm:hidden"
            onClick={() => setOpen(false)}
          />

          <div
            className={`fixed left-3 right-3 bottom-[max(1rem,env(safe-area-inset-bottom,0px))] z-50 sm:bottom-auto sm:top-full sm:mt-1.5 sm:w-56 sm:absolute ${
              align === 'right' ? 'sm:left-auto sm:right-0' : 'sm:right-auto sm:left-0'
            } overflow-hidden rounded-2xl sm:rounded-xl border border-[#CBD5E1] bg-white shadow-2xl sm:shadow-lg`}
          >
            <div className="sm:hidden flex items-center justify-between px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC]">
              <span className="text-xs font-bold uppercase tracking-wider text-[#002B49]">
                Add Stay to Calendar
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg text-[#64748B] hover:bg-[#E2E8F0]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <a
              href={buildGoogleCalendarUrl(voucher, property)}
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpen(false)}
              className="flex min-h-[48px] sm:min-h-0 items-center justify-between gap-2 px-4 sm:px-3.5 py-3 sm:py-2.5 text-sm sm:text-xs font-semibold sm:font-medium text-[#0F172A] hover:bg-[#F1F5F9] transition"
            >
              <span>Google Calendar</span>
              <ExternalLink className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-[#0077B6] sm:text-[#64748B]" />
            </a>
            <button
              type="button"
              onClick={() => {
                downloadVoucherIcs(voucher, property);
                setOpen(false);
              }}
              className="w-full flex min-h-[48px] sm:min-h-0 items-center justify-between gap-2 border-t border-[#E2E8F0] px-4 sm:px-3.5 py-3 sm:py-2.5 text-sm sm:text-xs font-semibold sm:font-medium text-[#0F172A] hover:bg-[#F1F5F9] transition cursor-pointer text-left"
            >
              <span>Apple / Outlook (.ics)</span>
              <Download className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-[#0077B6] sm:text-[#64748B]" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
