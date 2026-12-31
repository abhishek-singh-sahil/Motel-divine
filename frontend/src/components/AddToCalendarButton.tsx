import { useEffect, useRef, useState } from 'react';
import { CalendarPlus, ChevronDown, Download, ExternalLink } from 'lucide-react';
import {
  type GuestVoucher,
  type HotelPropertyInfo,
  buildGoogleCalendarUrl,
  downloadVoucherIcs,
} from '../types/guestPortal';

interface AddToCalendarButtonProps {
  voucher: GuestVoucher;
  property: HotelPropertyInfo;
  variant?: 'solid' | 'outline' | 'compact';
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
      ? 'bg-[#0077B6] text-white hover:bg-[#005F94] border border-[#0077B6]'
      : variant === 'compact'
        ? 'bg-white text-[#002B49] hover:bg-[#F1F5F9] border border-[#CBD5E1]'
        : 'bg-white text-[#002B49] hover:bg-[#F1F5F9] border border-[#CBD5E1]';

  const padClass = variant === 'compact' ? 'min-h-[38px] px-3 py-1.5 text-[11px]' : 'min-h-[36px] px-3 py-1.5 text-xs';

  return (
    <div ref={wrapRef} className={`no-print relative inline-block ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition cursor-pointer ${padClass} ${btnClass}`}
      >
        <CalendarPlus className="h-3.5 w-3.5 shrink-0" />
        <span className="whitespace-nowrap">Add to Calendar</span>
        <ChevronDown className={`h-3 w-3 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} top-full mt-1.5 z-40 w-52 overflow-hidden rounded-xl border border-[#CBD5E1] bg-white shadow-lg`}
        >
          <a
            href={buildGoogleCalendarUrl(voucher, property)}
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
      )}
    </div>
  );
}
