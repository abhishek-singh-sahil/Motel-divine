import { useRef } from 'react';
import { Calendar } from 'lucide-react';
import { formatDateDDMMMYYYY } from '../utils/dates';

interface BoldDatePickerProps {
  value: string;
  onChange: (nextDate: string) => void;
  min?: string;
  required?: boolean;
  className?: string;
}

export function BoldDatePicker({
  value,
  onChange,
  min,
  required,
  className = '',
}: BoldDatePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const openPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    if (typeof el.showPicker === 'function') {
      el.showPicker();
    } else {
      el.focus();
      el.click();
    }
  };

  return (
    <div
      onClick={openPicker}
      className={`relative flex items-center justify-between gap-2 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white hover:bg-slate-50 cursor-pointer select-none ${className}`}
    >
      <div className="flex items-center gap-1.5">
        <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        <span className="text-xs sm:text-sm font-bold text-slate-900 tracking-tight">
          {formatDateDDMMMYYYY(value)}
        </span>
      </div>
      <input
        ref={inputRef}
        type="date"
        required={required}
        min={min}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="sr-only"
        tabIndex={-1}
      />
    </div>
  );
}
