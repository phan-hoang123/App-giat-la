import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useInView, useMotionValue, useTransform } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { BEFORE_AFTER, BRAND, IMAGES, REASONS, img } from '../data/content';
import { useStackOut } from '../hooks/useStackOut';

// Texture nếp nhăn vải – SVG render 1 lần thành bitmap (không tốn GPU khi kéo)
const WRINKLES =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='700' height='700'><filter id='w'><feTurbulence type='fractalNoise' baseFrequency='0.008 0.03' numOctaves='4' seed='11'/><feDiffuseLighting lighting-color='white' surfaceScale='4'><feDistantLight azimuth='35' elevation='50'/></feDiffuseLighting></filter><rect width='100%' height='100%' filter='url(%23w)'/></svg>\")";
const STAINS =
  'radial-gradient(18% 14% at 46% 22%, rgba(176,138,52,0.55), transparent 70%), radial-gradient(10% 9% at 62% 58%, rgba(150,110,40,0.45), transparent 70%), radial-gradient(14% 10% at 30% 70%, rgba(120,100,60,0.4), transparent 70%), radial-gradient(60% 60% at 50% 50%, rgba(214,190,120,0.35), transparent 80%)';

function CompareSlider({ item, brandName }) {
  const box = useRef(null);
  const pos = useMotionValue(50);
  const clip = useTransform(pos, (v) => `inset(0 ${100 - v}% 0 0)`);
  const left = useTransform(pos, (v) => `${v}%`);
  const [val, setVal] = useState(50);
  const dragging = useRef(false);
  const inView = useInView(box, { once: true, margin: '-25%' });

  useEffect(() => pos.on('change', (v) => setVal(Math.round(v))), [pos]);

  // Gợi ý kéo: tự quét qua lại 1 lần khi xuất hiện
  useEffect(() => {
    if (!inView) return undefined;
    const c = animate(pos, [50, 16, 84, 50], { duration: 2.6, ease: [0.65, 0, 0.35, 1], delay: 0.3 });
    return () => c.stop();
  }, [inView, pos]);

  const setFromX = (clientX) => {
    const r = box.current.getBoundingClientRect();
    pos.set(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  };

  return (
    <div
      ref={box}
      data-cursor="Kéo"
      role="slider"
      tabIndex={0}
      aria-label="Thanh so sánh trước và sau khi giặt"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={val}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        pos.stop();
        setFromX(e.clientX);
      }}
      onPointerMove={(e) => dragging.current && setFromX(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') pos.set(Math.max(0, pos.get() - 5));
        if (e.key === 'ArrowRight') pos.set(Math.min(100, pos.get() + 5));
      }}
      className="relative aspect-[4/3] w-full touch-pan-y select-none overflow-hidden rounded-3xl bg-ink outline-none focus-visible:ring-4 focus-visible:ring-cobalt/40 sm:aspect-[5/4] sm:rounded-[2rem] lg:aspect-[4/5]"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={item.id}
          className="absolute inset-0"
          initial={{ opacity: 0, scale: 1.08 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        >
          {/* SAU */}
          <img src={img(item.image, 1200)} alt={`${item.label} sau khi giặt`} className="absolute inset-0 h-full w-full object-cover" draggable="false" />
          <div className="absolute inset-0 bg-gradient-to-tr from-white/10 via-transparent to-ice/20" />
          {/* TRƯỚC */}
          <motion.div className="absolute inset-0 will-change-[clip-path]" style={{ clipPath: clip }}>
            <img
              src={img(item.image, 1200)}
              alt={`${item.label} trước khi giặt`}
              className="absolute inset-0 h-full w-full object-cover"
              style={{ filter: 'sepia(0.55) saturate(0.55) brightness(0.86) contrast(0.85)' }}
              draggable="false"
            />
            <div className="absolute inset-0 opacity-60 mix-blend-multiply" style={{ backgroundImage: WRINKLES, backgroundSize: 'cover' }} />
            <div className="absolute inset-0 mix-blend-multiply" style={{ background: STAINS }} />
          </motion.div>
        </motion.div>
      </AnimatePresence>

      <span className="absolute left-4 top-4 rounded-full border border-white/30 bg-slate-900/75 px-3.5 py-1.5 text-xs font-semibold text-white shadow-md backdrop-blur-md">
        Trước
      </span>
      <span className="absolute right-4 top-4 rounded-full border border-blue-200 bg-white/95 px-3.5 py-1.5 text-xs font-bold text-cobalt-2 shadow-md backdrop-blur-md">
        Sau · {brandName}
      </span>

      {/* Tay kéo */}
      <motion.div className="pointer-events-none absolute inset-y-0 w-0" style={{ left }}>
        <div className="absolute inset-y-0 -left-px w-0.5 bg-white shadow-[0_0_20px_rgba(255,255,255,0.8)]" />
        <div className="glass absolute left-0 top-1/2 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full">
          <svg viewBox="0 0 24 24" className="size-6 text-ink" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m9 6-6 6 6 6M15 6l6 6-6 6" />
          </svg>
        </div>
      </motion.div>
    </div>
  );
}

export default function BeforeAfter() {
  const brand = useApp()?.brand || BRAND;
  const section = useRef(null);
  const inner = useRef(null);
  const [tab, setTab] = useState(BEFORE_AFTER[0].id);
  const item = BEFORE_AFTER.find((b) => b.id === tab);
  useStackOut(section, inner);

  return (
    <section id="truoc-sau" ref={section} className="scroll-mt-24 relative z-10 bg-cream-2">
      <div ref={inner} className="relative origin-top overflow-hidden bg-cream py-16 will-change-transform sm:py-32">
        <div className="container-x grid gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-6">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <span className="eyebrow text-cobalt">(03) — Trước / Sau</span>
              {/* Tabs – Framer Motion shared layout */}
              <div className="glass flex rounded-full p-1" role="tablist" aria-label="Chọn loại đồ">
                {BEFORE_AFTER.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === b.id}
                    onClick={() => setTab(b.id)}
                    className={`relative rounded-full px-4 py-2 text-[13px] font-semibold transition-colors ${tab === b.id ? 'text-white' : 'text-slate-600 hover:text-ink'}`}
                  >
                    {tab === b.id && (
                      <motion.span layoutId="ba-pill" className="absolute inset-0 rounded-full bg-cobalt shadow-xs" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />
                    )}
                    <span className="relative">{b.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <CompareSlider item={item} brandName={brand.name} />
            <AnimatePresence mode="wait">
              <motion.p
                key={item.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="mt-4 text-sm font-medium text-slate-600"
              >
                {item.note}
              </motion.p>
            </AnimatePresence>
          </div>

          <div className="flex flex-col justify-center lg:col-span-6">
            <motion.h2
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
              className="text-display text-[clamp(2.4rem,5.2vw,4.8rem)] text-ink"
            >
              Sạch đến từng <span className="font-serif font-medium italic text-cobalt">sợi vải</span>, phẳng như mới.
            </motion.h2>
            <p className="mt-5 max-w-lg text-slate-600">
              Không chỉ là giặt sạch. Chúng tôi phục hồi độ trắng, độ mềm và form dáng nguyên bản – để bạn cảm nhận sự khác biệt ngay lần chạm đầu tiên.
            </p>

            <ul className="mt-10 grid gap-px overflow-hidden rounded-[1.75rem] border border-blue-200/90 bg-blue-100/80 shadow-xs sm:grid-cols-2">
              {REASONS.map((r, i) => (
                <motion.li
                  key={r.k}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-60px' }}
                  transition={{ duration: 0.8, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="group relative bg-white p-4 transition-colors duration-500 hover:bg-blue-50/40 sm:p-6"
                >
                  <span className="text-display text-sm text-cobalt">{r.k}</span>
                  <h3 className="text-display mt-3 text-xl text-ink">{r.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{r.desc}</p>
                  <span className="absolute bottom-0 left-0 h-0.5 w-full origin-left scale-x-0 bg-cobalt transition-transform duration-700 group-hover:scale-x-100" />
                </motion.li>
              ))}
            </ul>

            <div className="mt-8 flex items-center gap-5 rounded-[1.75rem] border border-blue-200/95 bg-gradient-to-r from-[#E6F0FF] via-[#F2F7FF] to-white p-4 pr-6 text-ink shadow-sm">
              <img src={img(IMAGES.water, 300)} alt="Giọt nước tinh khiết" loading="lazy" className="size-20 shrink-0 rounded-2xl object-cover shadow-xs" />
              <div>
                <p className="text-display text-2xl text-cobalt">
                  99,9% <span className="text-base font-semibold text-ink">vi khuẩn & mạt bụi bị loại bỏ</span>
                </p>
                <p className="mt-1 text-sm text-slate-600">Nước lọc sạch · Giặt khử khuẩn · Sấy nhiệt cao khô kiệt</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
