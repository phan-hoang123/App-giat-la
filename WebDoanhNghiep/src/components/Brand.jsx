import { useApp } from '../context/AppContext';
import { BRAND } from '../data/content';

export function Logo({ light = false, className = '' }) {
  const brand = useApp()?.brand || BRAND;
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className={`relative grid size-8 place-items-center rounded-full bg-ink ${light ? 'ring-1 ring-white/25' : ''}`}>
        <span className="absolute inset-[5px] rounded-full border-[2.5px] border-cobalt" />
        <span className="size-2.5 rounded-full bg-ice" />
      </span>
      <span className="flex items-baseline gap-1.5">
        <span className={`text-display text-lg ${light ? 'text-white' : 'text-ink'}`}>{brand.name}</span>
        <span className={`text-[9px] font-semibold tracking-[0.24em] ${light ? 'text-ice/70' : 'text-ink/50'}`}>{brand.suffix}</span>
      </span>
    </span>
  );
}

export function PhoneIcon({ className = 'size-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}
