import { useEffect, useRef } from 'react';
import { gsap } from '../lib/gsap';
import { MARQUEE_ITEMS } from '../data/content';

function Star({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" className={`inline-block shrink-0 ${className}`} fill="currentColor" aria-hidden="true">
      <path d="M12 0c.6 6.4 5.6 11.4 12 12-6.4.6-11.4 5.6-12 12-.6-6.4-5.6-11.4-12-12C6.4 11.4 11.4 6.4 12 0Z" />
    </svg>
  );
}

/**
 * Một dải marquee vô tận. Chạy bằng gsap.ticker + transform (GPU),
 * tăng tốc theo vận tốc cuộn và ĐỔI CHIỀU khi người dùng cuộn ngược lên.
 */
function MarqueeRow({
  items,
  speed = 1,
  reverse = false,
  outline = false,
  strokeColor = 'rgba(37,99,235,0.75)',
  starClass = 'text-sky-200',
  className = '',
}) {
  const wrap = useRef(null);
  const track = useRef(null);

  useEffect(() => {
    const el = track.current;
    let x = 0;
    let boost = 0;
    let scrollDir = 1;
    let last = window.scrollY;
    let w = el.scrollWidth / 2;
    let visible = true;
    const baseDir = reverse ? 1 : -1;

    const ro = new ResizeObserver(() => (w = el.scrollWidth / 2));
    ro.observe(el);
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(wrap.current);

    const onScroll = () => {
      const y = window.scrollY;
      const d = y - last;
      if (d !== 0) {
        scrollDir = d > 0 ? 1 : -1;
        boost = Math.min(Math.abs(d) * 0.35, 18);
      }
      last = y;
    };
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = (_t, dt) => {
      if (!visible || !w || reduced) return;
      const step = (speed + boost) * (dt / 16.667);
      x += step * baseDir * scrollDir;
      if (x <= -w) x += w;
      if (x > 0) x -= w;
      el.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
      boost *= 0.92;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
      window.removeEventListener('scroll', onScroll);
      ro.disconnect();
      io.disconnect();
    };
  }, [speed, reverse]);

  const content = (dup) => (
    <div className="flex shrink-0 items-center" aria-hidden={dup || undefined}>
      {items.map((t, i) => (
        <span key={`${t}-${i}`} className="flex items-center">
          <span
            className={`text-display whitespace-nowrap px-6 text-[clamp(2rem,5.4vw,4.75rem)] sm:px-10 ${outline && i % 2 === 0 ? 'text-transparent' : ''}`}
            style={outline && i % 2 === 0 ? { WebkitTextStroke: `1.75px ${strokeColor}` } : undefined}
          >
            {t}
          </span>
          <Star className={`size-6 sm:size-9 ${starClass}`} />
        </span>
      ))}
    </div>
  );

  return (
    <div ref={wrap} className={`overflow-hidden py-4 sm:py-6 ${className}`}>
      <div ref={track} className="flex w-max will-change-transform">
        {content(false)}
        {content(true)}
      </div>
    </div>
  );
}

export default function Marquee() {
  return (
    <section
      aria-label="Cam kết dịch vụ"
      className="relative z-10 -mt-px overflow-hidden rounded-t-[2.5rem] border-t border-blue-100 bg-cream pb-10 pt-16 shadow-[0_-24px_54px_-28px_rgba(37,99,235,0.16)] sm:rounded-t-[3.5rem] sm:pt-20"
    >
      <div className="relative -mx-[5%] w-[110%] -rotate-2 bg-cobalt text-white shadow-[0_24px_50px_-24px_rgba(37,99,235,0.55)]">
        <MarqueeRow items={MARQUEE_ITEMS} speed={1.1} starClass="text-sky-200" />
      </div>
      <div className="relative -mx-[5%] -mt-3 w-[110%] rotate-[1.5deg] border-y-2 border-blue-200 bg-[#EAF2FF] text-ink shadow-sm">
        <MarqueeRow
          items={[...MARQUEE_ITEMS].reverse()}
          speed={0.8}
          reverse
          outline
          strokeColor="rgba(37, 99, 235, 0.78)"
          starClass="text-cobalt"
        />
      </div>
    </section>
  );
}
