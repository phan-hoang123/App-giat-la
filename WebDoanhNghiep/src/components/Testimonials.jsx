import { useCallback, useEffect, useRef, useState } from 'react';
import { animate, motion, useInView, useMotionValue } from 'framer-motion';
import { DISTRICTS, TESTIMONIALS } from '../data/content';
import { useStackOut } from '../hooks/useStackOut';

const GAP = 20;

function Stars({ active = false }) {
  return (
    <div className={`flex gap-0.5 ${active ? 'text-amber-300' : 'text-amber-400'}`} aria-label="5 sao">
      {Array.from({ length: 5 }).map((_, i) => (
        <svg key={i} viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden="true">
          <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1L12 2Z" />
        </svg>
      ))}
    </div>
  );
}

export default function Testimonials() {
  const section = useRef(null);
  const inner = useRef(null);
  const viewport = useRef(null);
  const [index, setIndex] = useState(0);
  const [cardW, setCardW] = useState(360);
  const [paused, setPaused] = useState(false);
  const x = useMotionValue(0);
  const inView = useInView(viewport, { margin: '-20%' });
  const max = TESTIMONIALS.length - 1;
  useStackOut(section, inner);

  useEffect(() => {
    const el = viewport.current;
    const measure = () => {
      const w = el.clientWidth;
      setCardW(w >= 1024 ? Math.min(520, w * 0.4) : w >= 640 ? w * 0.6 : w * 0.86);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const go = useCallback((i) => setIndex(Math.max(0, Math.min(max, i))), [max]);

  useEffect(() => {
    const c = animate(x, -index * (cardW + GAP), { type: 'spring', stiffness: 160, damping: 26, mass: 0.9 });
    return () => c.stop();
  }, [index, cardW, x]);

  // Tự chạy
  useEffect(() => {
    if (paused || !inView) return undefined;
    const t = setInterval(() => setIndex((i) => (i >= max ? 0 : i + 1)), 5200);
    return () => clearInterval(t);
  }, [paused, inView, max]);

  const onDragEnd = (_, info) => {
    const step = cardW + GAP;
    const projected = -x.get() - info.velocity.x * 0.25;
    go(Math.round(projected / step));
    setPaused(false);
  };

  return (
    <section id="danh-gia" ref={section} className="scroll-mt-24 relative z-10 bg-cream-2">
      <div ref={inner} className="relative origin-top overflow-hidden bg-cream py-16 will-change-transform sm:py-32">
        <div className="pointer-events-none absolute -left-40 top-20 size-[480px] rounded-full bg-blue-100/70 blur-[120px]" />
        <div className="container-x relative">
          <div className="flex flex-col justify-between gap-8 md:flex-row md:items-end">
            <div>
              <span className="eyebrow text-cobalt">(05) — Khách hàng nói gì</span>
              <motion.h2
                initial={{ opacity: 0, y: 40 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
                className="text-display mt-5 text-[clamp(2.2rem,5.4vw,5rem)] text-ink"
              >
                Tin yêu tại <span className="font-serif font-medium italic text-cobalt">{DISTRICTS.length - 1} thôn xóm</span>
                <br className="hidden sm:block" /> & các điểm thu gom đại lý
              </motion.h2>
            </div>
            <div className="flex gap-3">
              {[-1, 1].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => go(index + d)}
                  disabled={d < 0 ? index === 0 : index === max}
                  aria-label={d < 0 ? 'Đánh giá trước' : 'Đánh giá tiếp theo'}
                  className="grid size-11 place-items-center rounded-full border border-slate-300 bg-white text-ink shadow-xs transition hover:border-cobalt hover:bg-cobalt hover:text-white active:scale-95 disabled:opacity-35 disabled:hover:border-slate-300 disabled:hover:bg-white disabled:hover:text-ink sm:size-14"
                >
                  <svg viewBox="0 0 24 24" className={`size-5 ${d < 0 ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h14M13 6l6 6-6 6" />
                  </svg>
                </button>
              ))}
            </div>
          </div>

          <div ref={viewport} className="mt-8 overflow-hidden sm:mt-14 sm:overflow-visible" data-cursor="Kéo">
            <motion.ul
              className="flex cursor-grab touch-pan-y active:cursor-grabbing"
              style={{ x, gap: GAP }}
              drag="x"
              dragConstraints={{ left: -max * (cardW + GAP), right: 0 }}
              dragElastic={0.12}
              onDragStart={() => setPaused(true)}
              onDragEnd={onDragEnd}
              onPointerEnter={() => setPaused(true)}
              onPointerLeave={() => setPaused(false)}
            >
              {TESTIMONIALS.map((t, i) => (
                <li
                  key={t.name}
                  className={`relative shrink-0 select-none rounded-3xl p-5 transition-all duration-700 sm:rounded-[2rem] sm:p-9 ${
                    i === index
                      ? 'border border-blue-500 bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-[0_28px_60px_-24px_rgba(37,99,235,0.48)]'
                      : 'border border-slate-200/95 bg-white text-ink opacity-95 shadow-sm'
                  }`}
                  style={{ width: cardW }}
                >
                  <svg viewBox="0 0 48 48" className={`size-8 sm:size-10 ${i === index ? 'text-sky-200/85' : 'text-blue-200'}`} fill="currentColor" aria-hidden="true">
                    <path d="M8 36V24C8 14 13 9 21 8v6c-4 1-6 4-6 9h6v13H8Zm19 0V24c0-10 5-15 13-16v6c-4 1-6 4-6 9h6v13H27Z" />
                  </svg>
                  <p className={`mt-4 min-h-[6.5rem] text-[15px] leading-relaxed sm:mt-5 sm:min-h-[7.5rem] sm:text-lg ${i === index ? 'text-white' : 'text-slate-700'}`}>
                    “{t.text}”
                  </p>
                  <div className={`mt-6 flex items-center gap-3 border-t pt-4 sm:mt-8 sm:gap-4 sm:pt-6 ${i === index ? 'border-white/20' : 'border-slate-200'}`}>
                    <span className={`grid size-12 shrink-0 place-items-center rounded-full bg-gradient-to-br ${t.color} text-sm font-bold text-white shadow-xs`}>
                      {t.name.split(' ').slice(-2).map((w) => w[0]).join('')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">{t.name}</p>
                      <p className={`text-sm ${i === index ? 'text-blue-100' : 'text-slate-500'}`}>
                        {t.place} · {t.service}
                      </p>
                    </div>
                    <Stars active={i === index} />
                  </div>
                </li>
              ))}
            </motion.ul>
          </div>

          <div className="mt-10 flex items-center gap-2" role="tablist" aria-label="Chọn đánh giá">
            {TESTIMONIALS.map((t, i) => (
              <button
                key={t.name}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`Đánh giá ${i + 1}`}
                onClick={() => go(i)}
                className="relative h-2 overflow-hidden rounded-full bg-slate-200 transition-all duration-500"
                style={{ width: i === index ? 56 : 20 }}
              >
                {i === index && (
                  <motion.span
                    key={`${index}-${paused}`}
                    className="absolute inset-0 origin-left rounded-full bg-cobalt"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: paused ? 1 : 1 }}
                    transition={{ duration: paused ? 0.3 : 5.2, ease: 'linear' }}
                  />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
