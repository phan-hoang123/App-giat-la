import { useLayoutEffect,useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { gsap } from '../lib/gsap';
import { useMediaQuery } from '../hooks/useMedia';
import { PROCESS_STEPS, img } from '../data/content';

const RISE = Array.from({ length: 16 }, (_, i) => ({
  left: ((i * 37) % 92) + 4,
  size: 8 + ((i * 13) % 22),
  dur: 3 + ((i * 7) % 30) / 10,
  delay: -((i * 11) % 40) / 10,
  dx: ((i % 5) - 2) * 14,
}));
const STEAM = Array.from({ length: 7 }, (_, i) => ({
  left: 12 + i * 12,
  dur: 4 + (i % 3),
  delay: -i * 0.8,
  dx: (i % 2 ? 1 : -1) * 24,
}));

function ShirtIcon({ className, style }) {
  return (
    <svg viewBox="0 0 48 48" className={className} style={style} fill="none" aria-hidden="true">
      <path
        d="M17 6c1.5 3 4 4.5 7 4.5S29.5 9 31 6l9 4.5 5 9-6.5 3.5-3-4.5V42H12.5V18.5l-3 4.5L3 19.5l5-9L17 6Z"
        fill="currentColor"
        stroke="#ffffff"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Giao diện Mobile/Tablet (< 1024px): Dòng chảy 4 thẻ dọc mượt mà, không khóa cuộn 3.800px gây mỏi tay trên điện thoại.
 */
function MobileProcessTimeline() {
  return (
    <section
      id="quy-trinh"
      aria-label="Quy trình giặt sấy 4 bước"
      className="mesh-ink scroll-mt-24 relative z-10 overflow-hidden rounded-t-[2.25rem] border-t border-blue-200/80 py-16 text-ink sm:py-24"
    >
      <div className="grain pointer-events-none absolute inset-0 opacity-30" />
      <div className="container-x relative">
        <span className="eyebrow text-cobalt">(02) — Quy trình 4 bước</span>
        <h2 className="text-display mt-3 text-[clamp(2rem,8.5vw,3.4rem)] text-ink">
          Hành trình chăm sóc <span className="font-serif font-medium italic text-cobalt">từng chiếc chăn</span>
        </h2>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600 sm:text-base">
          Từ lúc tiếp nhận, giặt lồng công nghiệp cho đến sấy khô đóng túi – mọi công đoạn đều minh bạch và sạch khuẩn.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {PROCESS_STEPS.map((s, idx) => (
            <motion.article
              key={s.no}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.45, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
              className="relative overflow-hidden rounded-3xl border border-blue-200/90 bg-white p-5 shadow-[0_16px_38px_-20px_rgba(15,23,42,0.14)]"
            >
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-1.5"
                style={{ backgroundColor: s.accent }}
              />
              <div className="flex items-center gap-4">
                <div className="relative size-18 shrink-0 overflow-hidden rounded-full border-2 border-blue-200 bg-slate-900 shadow-md">
                  <img
                    src={img(s.image, 360)}
                    alt={s.title}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 rounded-full shadow-[inset_0_0_16px_rgba(15,23,42,0.35)]" />
                </div>
                <div className="min-w-0 flex-1">
                  <span
                    className="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tracking-wider text-white shadow-xs"
                    style={{ backgroundColor: s.accent }}
                  >
                    BƯỚC {s.no}
                  </span>
                  <h3 className="text-display mt-1.5 text-xl leading-snug text-ink">
                    {s.title}
                  </h3>
                </div>
              </div>

              <p className="mt-3.5 text-sm leading-relaxed text-slate-600">{s.desc}</p>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {s.meta.map((m) => (
                  <span
                    key={m}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold text-slate-700"
                  >
                    {m}
                  </span>
                ))}
              </div>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * Giao diện Desktop (>= 1024px): Lồng giặt 3D GSAP ScrollTrigger pin + Curtain Reveal.
 */
function DesktopProcessPin() {
  const wrapperRef = useRef(null);
  const root = useRef(null);
  const n = PROCESS_STEPS.length;

  useLayoutEffect(() => {
    const rootEl = root.current;
    if (!rootEl) return undefined;
    const ctx = gsap.context(() => {
      gsap
        .timeline({ scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'top top', scrub: true } })
        .to('.curtain-l', { scaleX: 0.08, ease: 'power2.inOut' }, 0)
        .to('.curtain-r', { scaleX: 0.08, ease: 'power2.inOut' }, 0)
        .to('.curtain-l, .curtain-r', { autoAlpha: 0, duration: 0.15 }, 0.85)
        .fromTo('.proc-stage', { scale: 0.85, autoAlpha: 0.3 }, { scale: 1, autoAlpha: 1, ease: 'power2.out' }, 0.1);

      gsap.set('.proc-text:not(:first-child)', { autoAlpha: 0, y: 50 });
      gsap.set('.proc-img:not(:first-child)', { clipPath: 'circle(0% at 50% 50%)' });
      gsap.set('.proc-num:first-child', { autoAlpha: 1, yPercent: 0 });
      gsap.set('.proc-num:not(:first-child)', { autoAlpha: 0, yPercent: 20 });
      gsap.set('.proc-counter', { yPercent: 0, y: 0 });
      gsap.set('.proc-fx', { autoAlpha: 0 });
      gsap.set('.proc-fx-0', { autoAlpha: 1 });
      gsap.set(root.current, { '--accent': PROCESS_STEPS[0].accent });

      const texts = gsap.utils.toArray('.proc-text');
      const imgs = gsap.utils.toArray('.proc-img');
      const nums = gsap.utils.toArray('.proc-num');
      const nodes = gsap.utils.toArray('.proc-node');

      const HOLD = 0.45;
      const T = 1;
      const total = HOLD + (n - 1) * (T + HOLD);

      const tl = gsap.timeline({
        defaults: { ease: 'power2.inOut' },
        scrollTrigger: {
          trigger: root.current,
          start: 'top top',
          end: () => `+=${window.innerHeight * (n - 0.2)}`,
          pin: true,
          scrub: 0.8,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          snap: {
            snapTo: (v) => {
              const points = PROCESS_STEPS.map((_, i) =>
                i === 0 ? 0 : (HOLD + i * (T + HOLD) - HOLD / 2) / total
              );
              points[n - 1] = 1;
              return points.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
            },
            duration: { min: 0.3, max: 0.8 },
            delay: 0.08,
            ease: 'power2.inOut',
          },
        },
      });

      tl.set('.proc-counter', { yPercent: 0 }, 0);
      tl.to('.proc-progress', { scaleX: 1, ease: 'none', duration: total }, 0);
      tl.to('.proc-ring', { rotation: 270, ease: 'none', duration: total }, 0);
      tl.to(nodes[0], { scale: 1.25, duration: 0.01 }, 0);

      for (let i = 1; i < n; i++) {
        const at = HOLD + (i - 1) * (T + HOLD);
        const s = PROCESS_STEPS[i];
        tl.to(root.current, { backgroundColor: s.bg, '--accent': s.accent, duration: T }, at)
          .to(texts[i - 1], { autoAlpha: 0, y: -50, duration: T * 0.5, ease: 'power2.in' }, at)
          .to(texts[i], { autoAlpha: 1, y: 0, duration: T * 0.6, ease: 'power3.out' }, at + T * 0.4)
          .to(nums[i - 1], { autoAlpha: 0, yPercent: -20, duration: T * 0.5 }, at)
          .to(nums[i], { autoAlpha: 1, yPercent: 0, duration: T * 0.6 }, at + T * 0.4)
          .to(imgs[i], { clipPath: 'circle(75% at 50% 50%)', duration: T, ease: 'power3.inOut' }, at)
          .fromTo(imgs[i].querySelector('img'), { scale: 1.35 }, { scale: 1, duration: T, ease: 'power3.out' }, at)
          .to(`.proc-fx-${i - 1}`, { autoAlpha: 0, duration: T * 0.4 }, at)
          .to(`.proc-fx-${i}`, { autoAlpha: 1, duration: T * 0.5 }, at + T * 0.5)
          .fromTo(
            '.proc-counter',
            { yPercent: (-100 / n) * (i - 1) },
            { yPercent: (-100 / n) * i, duration: T * 0.7, ease: 'power3.inOut', immediateRender: false },
            at + T * 0.15
          )
          .to('.proc-shirt', { x: `${(i / (n - 1)) * 100}%`, duration: T, ease: 'power2.inOut' }, at)
          .to(nodes[i - 1], { scale: 1, duration: T * 0.4 }, at)
          .to(nodes[i], { scale: 1.25, backgroundColor: s.accent, borderColor: s.accent, duration: T * 0.5 }, at + T * 0.5);
      }
      tl.to({}, { duration: HOLD }, total - HOLD);
    }, rootEl);
    return () => {
      ctx.revert();
    };
  }, [n]);

  return (
    <div ref={wrapperRef} className="relative">
      <section
        id="quy-trinh"
        ref={root}
        className="relative z-10 h-[100svh] overflow-hidden border-y border-blue-200/70 text-ink"
        style={{ backgroundColor: PROCESS_STEPS[0].bg, '--accent': PROCESS_STEPS[0].accent }}
        aria-label="Quy trình giặt sấy 4 bước"
      >
      <div
        className="pointer-events-none absolute inset-0 opacity-55"
        style={{
          background:
            'radial-gradient(48% 45% at 75% 46%, color-mix(in srgb, var(--accent) 18%, white), transparent 72%)',
        }}
      />
      <div className="grain pointer-events-none absolute inset-0" />

      <div className="pointer-events-none absolute -left-[3vw] bottom-[-6vw] select-none" aria-hidden="true">
        {PROCESS_STEPS.map((s, i) => (
          <span
            key={s.no}
            className={`proc-num text-display block whitespace-nowrap tabular-nums text-[30vw] leading-none text-transparent ${
              i === 0 ? 'relative' : 'absolute inset-0'
            }`}
            style={{ WebkitTextStroke: '1.6px rgba(37, 99, 235, 0.14)' }}
          >
            {s.no}
          </span>
        ))}
      </div>

      <div className="container-x relative grid h-full grid-cols-2 grid-rows-[1fr_auto] gap-4 gap-x-16 pb-10 pt-28">
        <div className="relative flex flex-col justify-center">
          <div className="flex items-center gap-4">
            <span className="eyebrow font-bold text-slate-600">(02) — Quy trình</span>
            <span className="h-px w-10 bg-slate-300" />
            <span className="inline-flex h-5 items-start overflow-hidden font-display text-sm font-extrabold tracking-tight tabular-nums">
              <span
                className="proc-counter flex flex-col self-start will-change-transform"
                style={{ color: 'var(--accent)', height: `${n * 1.25}rem` }}
              >
                {PROCESS_STEPS.map((s) => (
                  <span key={s.no} className="flex h-5 shrink-0 items-center leading-none">
                    {s.no}
                  </span>
                ))}
              </span>
              <span className="flex h-5 shrink-0 items-center leading-none text-slate-500">
                &nbsp;/ {String(n).padStart(2, '0')}
              </span>
            </span>
          </div>
          <h2 className="text-display mt-4 text-[clamp(2.2rem,4vw,3.8rem)] text-ink">
            Hành trình của{' '}
            <span className="font-serif font-medium italic" style={{ color: 'var(--accent)' }}>
              từng sợi vải
            </span>
          </h2>

          <div className="relative mt-8 grid">
            {PROCESS_STEPS.map((s) => (
              <article
                key={s.no}
                className="proc-text col-start-1 row-start-1 rounded-3xl border border-white/90 bg-white/82 p-7 shadow-[0_22px_50px_-26px_rgba(15,23,42,0.16)] backdrop-blur-md"
              >
                <h3 className="text-display text-[clamp(1.9rem,2.8vw,2.65rem)] text-ink">
                  <span style={{ color: 'var(--accent)' }}>{s.no}.</span> {s.title}
                </h3>
                <p className="mt-4 max-w-lg text-[16.5px] leading-relaxed text-slate-700">{s.desc}</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  {s.meta.map((m) => (
                    <span
                      key={m}
                      className="rounded-full border border-blue-200/90 bg-blue-50/80 px-4 py-1.5 text-xs font-semibold text-slate-800"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="proc-stage relative flex items-center justify-center">
          <div className="relative aspect-square w-[min(34vw,62svh)]">
            <svg viewBox="0 0 200 200" className="proc-ring absolute -inset-[9%] h-[118%] w-[118%]" aria-hidden="true">
              <circle cx="100" cy="100" r="96" fill="none" stroke="var(--accent)" strokeOpacity="0.6" strokeWidth="0.9" strokeDasharray="1.5 5" />
              <circle cx="100" cy="4" r="2.8" fill="var(--accent)" />
            </svg>
            <div
              className="absolute inset-0 rounded-full p-[4.5%] shadow-[0_32px_70px_-22px_rgba(15,23,42,0.34)] ring-1 ring-slate-300/80"
              style={{
                background:
                  'conic-gradient(from 210deg, #f8fafc, #94a3b8, #ffffff, #cbd5e1, #f1f5f9, #94a3b8, #f8fafc)',
              }}
            >
              <div className="relative h-full w-full overflow-hidden rounded-full bg-slate-900">
                {PROCESS_STEPS.map((s) => (
                  <div key={s.no} className="proc-img absolute inset-0">
                    <img src={img(s.image, 900)} alt={s.title} loading="lazy" className="h-full w-full object-cover" />
                  </div>
                ))}
                <div className="absolute inset-0 bg-gradient-to-br from-transparent via-transparent to-slate-950/45" />

                <div className="proc-fx proc-fx-0 absolute inset-0">
                  <div
                    className="spin-slow absolute inset-0 mix-blend-screen"
                    style={{
                      '--dur': '3s',
                      background:
                        'conic-gradient(from 0deg, transparent 0 70%, rgba(142,162,255,0.65) 92%, transparent)',
                    }}
                  />
                  <div className="absolute inset-0 bg-[#4f46e5]/20 mix-blend-color" />
                </div>
                <div className="proc-fx proc-fx-1 absolute inset-0">
                  <div className="absolute inset-0 bg-cobalt/20 mix-blend-multiply" />
                  {RISE.map((b, i) => (
                    <span
                      key={i}
                      className="bubble rise-bubble absolute bottom-[-30px]"
                      style={{
                        left: `${b.left}%`,
                        width: b.size,
                        height: b.size,
                        '--dur': `${b.dur}s`,
                        '--delay': `${b.delay}s`,
                        '--dx': `${b.dx}px`,
                      }}
                    />
                  ))}
                </div>
                <div className="proc-fx proc-fx-2 absolute inset-0">
                  <div className="absolute inset-0 bg-[#7c3aed]/15 mix-blend-multiply" />
                  {STEAM.map((s, i) => (
                    <span
                      key={i}
                      className="steam absolute bottom-[-10%] size-24 rounded-full bg-white/70 blur-2xl"
                      style={{
                        left: `${s.left}%`,
                        '--dur': `${s.dur}s`,
                        '--delay': `${s.delay}s`,
                        '--dx': `${s.dx}px`,
                      }}
                    />
                  ))}
                </div>
                <div className="proc-fx proc-fx-3 absolute inset-0 grid place-items-center">
                  <div className="glass flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-ink">
                    <span className="grid size-6 place-items-center rounded-full bg-[#10b981] text-white">
                      <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="3">
                        <path d="m5 12 5 5 9-10" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                    Sẵn sàng giao
                  </div>
                </div>

                <div className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.35),transparent_40%)]" />
                <div className="pointer-events-none absolute inset-0 rounded-full shadow-[inset_0_0_60px_rgba(0,0,0,0.55)]" />
              </div>
            </div>
          </div>
        </div>

        <div className="relative col-span-2">
          <div className="relative mx-3 h-16">
            <div className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-slate-300/90" />
            <div
              className="proc-progress absolute inset-x-0 top-1/2 h-[3px] origin-left -translate-y-1/2 rounded-full"
              style={{ background: 'var(--accent)', transform: 'scaleX(0)' }}
            />
            {PROCESS_STEPS.map((s, i) => (
              <div key={s.no} className="absolute top-1/2" style={{ left: `${(i / (n - 1)) * 100}%` }}>
                <span
                  className="proc-node absolute left-0 top-0 block size-4 rounded-full border-2 border-slate-400 bg-white shadow-xs"
                  style={{
                    marginLeft: -8,
                    marginTop: -8,
                    ...(i === 0 ? { backgroundColor: s.accent, borderColor: s.accent } : {}),
                  }}
                />
                <span
                  className={`absolute top-4 whitespace-nowrap text-xs font-semibold text-slate-700 ${
                    i === 0 ? 'left-0' : i === n - 1 ? 'right-0' : '-translate-x-1/2'
                  }`}
                >
                  {s.title}
                </span>
              </div>
            ))}
            <div className="proc-shirt pointer-events-none absolute inset-x-0 top-0">
              <ShirtIcon
                className="absolute -top-3.5 left-0 size-8 -translate-x-1/2 drop-shadow-[0_6px_12px_rgba(37,99,235,0.28)]"
                style={{ color: 'var(--accent)' }}
              />
            </div>
          </div>
        </div>
      </div>

      {['l', 'r'].map((side) => (
        <div
          key={side}
          className={`curtain-${side} pointer-events-none absolute inset-y-0 z-40 w-1/2 ${
            side === 'l' ? 'left-0 origin-left' : 'right-0 origin-right'
          }`}
          style={{
            background:
              'linear-gradient(180deg, rgba(0,0,0,0) 70%, rgba(11,19,43,0.08)), repeating-linear-gradient(90deg, #f7f6f2 0px, #ffffff 18px, #ebe8df 42px, #f2f0ea 58px, #f7f6f2 72px)',
            boxShadow:
              side === 'l'
                ? 'inset -30px 0 40px -20px rgba(11,19,43,0.25)'
                : 'inset 30px 0 40px -20px rgba(11,19,43,0.25)',
          }}
          aria-hidden="true"
        />
      ))}
    </section>
    </div>
  );
}

export default function ProcessScroll() {
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  return isDesktop ? <DesktopProcessPin /> : <MobileProcessTimeline />;
}
