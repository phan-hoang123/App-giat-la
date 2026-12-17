import { forwardRef, useEffect, useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { isFinePointer } from '../hooks/useMedia';

const VARIANTS = {
  primary: {
    base: 'bg-cobalt text-white shadow-[0_16px_34px_-14px_rgba(37,99,235,0.65)]',
    fill: 'bg-ink',
    hoverText: 'group-enabled:group-hover:text-white',
  },
  light: {
    base: 'border border-blue-200 bg-white text-ink shadow-[0_14px_32px_-16px_rgba(15,23,42,0.18)]',
    fill: 'bg-cobalt',
    hoverText: 'group-enabled:group-hover:text-white',
  },
  ghost: {
    base: 'border border-slate-300 bg-white/90 text-ink shadow-xs backdrop-blur',
    fill: 'bg-ink',
    hoverText: 'group-enabled:group-hover:text-cream',
  },
  'ghost-light': {
    base: 'border border-white/30 text-white bg-white/10 backdrop-blur',
    fill: 'bg-white',
    hoverText: 'group-enabled:group-hover:text-ink',
  },
};
const SIZES = {
  sm: 'h-10 px-5 text-[13px]',
  md: 'h-12 px-6 text-sm',
  lg: 'h-14 px-8 text-[15px]',
  xl: 'h-16 px-10 text-base sm:h-20 sm:px-12 sm:text-lg',
};

/**
 * Magnetic button – tự "hút" theo con trỏ khi đưa chuột lại gần (bán kính ~ 1.6× kích thước nút).
 */
const MagneticButton = forwardRef(function MagneticButton(
  { as = 'button', children, className = '', variant = 'primary', size = 'md', strength = 0.4, radius = 1.6, ...props },
  forwarded
) {
  const local = useRef(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 200, damping: 16, mass: 0.5 });
  const sy = useSpring(y, { stiffness: 200, damping: 16, mass: 0.5 });
  const ix = useTransform(sx, (v) => v * 0.35);
  const iy = useTransform(sy, (v) => v * 0.35);

  useEffect(() => {
    if (!isFinePointer()) return undefined;
    let raf = 0;
    const onMove = (e) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = local.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2 - x.get();
        const cy = r.top + r.height / 2 - y.get();
        const dx = e.clientX - cx;
        const dy = e.clientY - cy;
        const reach = Math.max(r.width, r.height) * radius * 0.5 + 30;
        if (Math.abs(dx) < reach && Math.abs(dy) < reach * 0.9) {
          x.set(dx * strength);
          y.set(dy * strength);
        } else if (x.get() !== 0 || y.get() !== 0) {
          x.set(0);
          y.set(0);
        }
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
    };
  }, [x, y, strength, radius]);

  const Comp = as === 'a' ? motion.a : motion.button;
  const v = VARIANTS[variant] || VARIANTS.primary;

  return (
    <Comp
      ref={(node) => {
        local.current = node;
        if (typeof forwarded === 'function') forwarded(node);
        else if (forwarded) forwarded.current = node;
      }}
      style={{ x: sx, y: sy }}
      whileTap={props.disabled ? undefined : { scale: 0.96 }}
      className={`group relative inline-flex select-none items-center justify-center overflow-hidden rounded-full font-semibold tracking-tight transition-colors duration-500 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none ${v.base} ${SIZES[size]} ${className}`}
      {...(as === 'button' && !props.type ? { type: 'button' } : {})}
      {...props}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-full aspect-square w-[160%] -translate-x-1/2 rounded-full transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-enabled:group-hover:-translate-y-[62%] ${v.fill}`}
      />
      <motion.span style={{ x: ix, y: iy }} className={`relative z-10 inline-flex items-center gap-2.5 transition-colors duration-500 ${v.hoverText}`}>
        {children}
      </motion.span>
    </Comp>
  );
});

export default MagneticButton;

export function ArrowIcon({ className = 'size-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
