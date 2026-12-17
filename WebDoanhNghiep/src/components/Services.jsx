import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useSpring } from 'framer-motion';
import { gsap } from '../lib/gsap';
import { useApp } from '../context/AppContext';
import { useFinePointer } from '../hooks/useMedia';
import { SERVICES, img } from '../data/content';
import MagneticButton, { ArrowIcon } from './MagneticButton';

const LAYOUT = [
  'lg:col-span-7',
  'lg:col-span-5',
  'lg:col-span-5',
  'lg:col-span-7',
];

function ServiceCard({ s, onOpen }) {
  const ref = useRef(null);
  const fine = useFinePointer();
  const rx = useSpring(0, { stiffness: 140, damping: 16 });
  const ry = useSpring(0, { stiffness: 140, damping: 16 });

  const onMove = (e) => {
    const el = ref.current;
    const r = el.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    el.style.setProperty('--mx', `${x}px`);
    el.style.setProperty('--my', `${y}px`);
    if (fine) {
      ry.set((x / r.width - 0.5) * 9);
      rx.set(-(y / r.height - 0.5) * 9);
    }
  };
  const onLeave = () => {
    rx.set(0);
    ry.set(0);
  };

  return (
    <motion.article
      ref={ref}
      role="button"
      tabIndex={0}
      aria-label={`Xem chi tiết dịch vụ ${s.title}`}
      data-cursor="Xem"
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onClick={() => onOpen(s)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen(s))}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 1100 }}
      className="glow-card group relative h-full w-full overflow-hidden rounded-[2rem] border border-blue-200/80 bg-slate-900 text-white shadow-[0_22px_50px_-24px_rgba(15,23,42,0.28)] outline-none focus-visible:ring-4 focus-visible:ring-cobalt/50"
    >
      <img
        src={img(s.image, 1200)}
        alt={s.title}
        loading="lazy"
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1800ms] ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/88 via-slate-900/38 to-slate-900/10" />
      <div className="absolute inset-0 bg-cobalt/0 mix-blend-multiply transition-colors duration-700 group-hover:bg-cobalt/15" />
      <div className="glow-spot" />
      <div className="glow-border" />

      <div className="relative flex h-full flex-col justify-between p-5 sm:p-8">
        <div className="flex items-start justify-between gap-2">
          <span className="rounded-full border border-white/25 bg-slate-900/55 px-3 py-1 text-display text-xs text-white backdrop-blur-md">
            ({s.index})
          </span>
          <span className="rounded-full border border-white/90 bg-white/95 px-3.5 py-1.5 text-[11px] font-bold text-cobalt-2 shadow-md backdrop-blur-md sm:text-xs">
            {s.price}
          </span>
        </div>

        <div className="mt-8 sm:mt-0">
          <h3 className="text-display max-w-lg text-2xl sm:text-3xl lg:text-[2.1rem]">{s.title}</h3>
          <p className="mt-2.5 max-w-lg text-[13.5px] leading-relaxed text-white/85 sm:mt-3 sm:text-[15px]">{s.short}</p>
          <div className="mt-4 flex items-end justify-between gap-3 sm:mt-5 sm:gap-4">
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              {s.tags.map((t) => (
                <span key={t} className="rounded-full border border-white/25 bg-slate-900/45 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
                  {t}
                </span>
              ))}
            </div>
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-ink transition-all duration-500 group-hover:-rotate-45 group-hover:bg-cobalt group-hover:text-white sm:size-12">
              <ArrowIcon className="size-4 sm:size-5" />
            </span>
          </div>
        </div>
      </div>
    </motion.article>
  );
}

function ServiceModal({ service, onClose, onBook }) {
  const { lenis } = useApp();

  useEffect(() => {
    if (!service) return undefined;
    lenis?.stop();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      lenis?.start();
    };
  }, [service, lenis, onClose]);

  return (
    <AnimatePresence>
      {service && (
        <motion.div
          key="svc-modal"
          className="fixed inset-0 z-[95] flex items-end justify-center p-0 sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { delay: 0.15 } }}
          role="dialog"
          aria-modal="true"
          aria-label={service.title}
        >
          <div className="absolute inset-0 bg-slate-900/45 backdrop-blur-md" onClick={onClose} />
          <motion.div
            initial={{ y: 50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="safe-bottom relative grid max-h-[90svh] w-full max-w-5xl overflow-y-auto rounded-t-[1.75rem] border border-blue-100 bg-white shadow-2xl sm:rounded-[2rem] md:grid-cols-2"
            data-lenis-prevent
          >
            <div className="relative h-44 overflow-hidden sm:h-60 md:h-auto md:min-h-[540px]">
              <motion.img
                initial={{ scale: 1.25 }}
                animate={{ scale: 1 }}
                transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
                src={img(service.image, 1100)}
                alt={service.title}
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/70 to-transparent" />
              <span className="text-display absolute bottom-5 left-6 text-7xl text-white/90 sm:text-8xl">{service.index}</span>
            </div>
            <div className="flex flex-col p-6 sm:p-10">
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng"
                className="absolute right-4 top-4 grid size-11 place-items-center rounded-full bg-white/90 text-ink shadow-lg transition hover:rotate-90 hover:bg-ink hover:text-white"
              >
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
              <span className="eyebrow text-cobalt">Dịch vụ {service.index}</span>
              <h3 className="text-display mt-3 text-4xl text-ink sm:text-5xl">{service.title}</h3>
              <p className="mt-4 text-ink/65">{service.short}</p>
              <ul className="mt-6 space-y-3">
                {service.details.map((d, i) => (
                  <motion.li
                    key={d}
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.25 + i * 0.07, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                    className="flex gap-3 text-[15px] text-ink/80"
                  >
                    <span className="mt-1 grid size-5 shrink-0 place-items-center rounded-full bg-cobalt text-white">
                      <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="3">
                        <path d="m5 12 5 5 9-10" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                    {d}
                  </motion.li>
                ))}
              </ul>
              <div className="mt-6 flex flex-col gap-3 border-t border-ink/10 pt-5 sm:mt-10 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:pt-6">
                <div className="flex items-baseline justify-between sm:block">
                  <span className="text-xs text-ink/50">Giá niêm yết</span>
                  <p className="text-display text-xl text-ink sm:text-2xl">{service.price}</p>
                </div>
                <MagneticButton strength={0} className="w-full sm:w-auto" onClick={() => onBook(service)}>
                  Đặt lịch dịch vụ này <ArrowIcon />
                </MagneticButton>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default function Services() {
  const { openBooking, servicesCatalog } = useApp();
  const servicesList = servicesCatalog?.length ? servicesCatalog : SERVICES;
  const root = useRef(null);
  const [active, setActive] = useState(null);

  useEffect(() => {
    if (!root.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.fromTo('.svc-kinetic-a', { xPercent: 8 }, { xPercent: -12, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'center top', scrub: true } });
      gsap.fromTo('.svc-kinetic-b', { xPercent: -14 }, { xPercent: 4, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'center top', scrub: true } });
    }, root.current);
    return () => ctx.revert();
  }, []);

  const close = useCallback(() => setActive(null), []);

  return (
    <section id="dich-vu" ref={root} className="scroll-mt-24 relative z-10 overflow-hidden bg-cream pb-16 pt-8 sm:pb-32 sm:pt-10">
      <div className="container-x">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <span className="eyebrow text-cobalt">(01) — Dịch vụ nổi bật</span>
            <p className="mt-4 max-w-md text-slate-600">
              Đầy đủ dịch vụ từ chăn đông cỡ lớn, đệm bông ép 3 mảnh, mành rèm thảm trải cho tới quần áo hằng ngày và lô chăn đại lý.
            </p>
          </div>
          <span className="hidden text-sm font-medium text-slate-500 md:block">Di chuột để khám phá · Nhấn để xem chi tiết</span>
        </div>
      </div>

      <div className="pointer-events-none my-8 select-none sm:my-12" aria-hidden="true">
        <div className="svc-kinetic-a text-display whitespace-nowrap text-[17vw] leading-[0.95] text-ink lg:text-[13vw]">
          Chăm sóc <span className="font-serif font-medium italic text-cobalt">mọi</span> chất liệu
        </div>
        <div
          className="svc-kinetic-b text-display whitespace-nowrap text-[17vw] leading-[0.95] text-transparent lg:text-[13vw]"
          style={{ WebkitTextStroke: '1.6px rgba(37,99,235,0.34)' }}
        >
          chăn to · đệm 3 mảnh · mành rèm · thảm trải
        </div>
      </div>

      <div className="container-x">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12 lg:grid-rows-[380px_380px] lg:gap-5">
          {servicesList.map((s, i) => (
            <motion.div
              key={s.id}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-50px' }}
              transition={{ duration: 0.75, delay: (i % 2) * 0.08, ease: [0.16, 1, 0.3, 1] }}
              className={`min-h-[300px] sm:h-[360px] lg:h-auto ${LAYOUT[i]}`}
              style={{ perspective: 1100 }}
            >
              <ServiceCard s={s} onOpen={setActive} />
            </motion.div>
          ))}
        </div>
      </div>

      <ServiceModal
        service={active}
        onClose={close}
        onBook={(s) => {
          setActive(null);
          setTimeout(() => openBooking({ services: [s.id] }), 250);
        }}
      />
    </section>
  );
}
