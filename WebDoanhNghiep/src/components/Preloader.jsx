import { useEffect, useLayoutEffect, useRef } from 'react';
import { gsap } from '../lib/gsap';
import { useApp } from '../context/AppContext';
import { BRAND } from '../data/content';

/**
 * Preloader "Lồng giặt": % tăng tốc + lồng giặt tối giản quay nhanh dần,
 * mực nước dâng theo tiến độ. Đạt 100% → gọi onReveal() để bung clip-path circle().
 */
export default function Preloader({ onReveal }) {
  const brand = useApp()?.brand || BRAND;
  const root = useRef(null);
  const counter = useRef(null);
  const drum = useRef(null);
  const drumWrap = useRef(null);
  const water = useRef(null);
  const bar = useRef(null);
  const ui = useRef(null);
  const onRevealRef = useRef(onReveal);
  onRevealRef.current = onReveal;

  useLayoutEffect(() => {
    if (water.current) gsap.set(water.current, { yPercent: 100 });
    if (bar.current) gsap.set(bar.current, { scaleX: 0 });
  }, []);

  useEffect(() => {
    const rootEl = root.current;
    const drumEl = drum.current;
    const drumWrapEl = drumWrap.current;
    const waterEl = water.current;
    const barEl = bar.current;
    const uiEl = ui.current;
    if (!rootEl || !drumEl || !drumWrapEl || !waterEl || !barEl || !uiEl) return undefined;

    let cancelled = false;
    let revealed = false;

    const ctx = gsap.context(() => {
      const state = { p: 0 };
      const spin = gsap.to(drumEl, {
        rotation: 360,
        duration: 2.2,
        ease: 'none',
        repeat: -1,
        transformOrigin: '50% 50%',
      });

      gsap.from('[data-pl-fade]', { autoAlpha: 0, y: 14, duration: 0.8, stagger: 0.08, ease: 'power2.out' });

      const waitAssets = Promise.race([
        document.fonts ? document.fonts.ready : Promise.resolve(),
        new Promise((r) => setTimeout(r, 1800)),
      ]);

      const tl = gsap.timeline({ delay: 0.25 });
      tl.to(state, {
        p: 100,
        duration: 2.6,
        ease: 'power2.in', // số % tăng tốc dần
        onUpdate: () => {
          if (cancelled) return;
          const v = Math.round(state.p);
          if (counter.current) counter.current.textContent = v;
          spin.timeScale(1 + (state.p / 100) * 6);
          gsap.set(waterEl, { yPercent: 100 - state.p * 0.92 });
          gsap.set(barEl, { scaleX: state.p / 100 });
        },
      });
      tl.add(() => tl.pause());
      waitAssets.then(() => {
        const resume = () => {
          if (cancelled) return;
          if (tl.paused()) tl.play();
          else requestAnimationFrame(resume);
        };
        resume();
      });
      tl.to(uiEl, { autoAlpha: 0, y: -20, duration: 0.45, ease: 'power2.in' });
      tl.to(drumWrapEl, { scale: 0.86, duration: 0.35, ease: 'power2.inOut' }, '<');
      tl.add(() => {
        if (revealed || cancelled) return;
        revealed = true;
        // Chạy ngoài gsap.context của Preloader để khi Preloader unmount không revert clipPath của Site
        setTimeout(() => {
          if (!cancelled) onRevealRef.current?.();
        }, 0);
      });
      tl.to(drumWrapEl, { scale: 2.6, autoAlpha: 0, duration: 1.1, ease: 'expo.inOut' }, '<');
    }, rootEl);

    return () => {
      cancelled = true;
      ctx.revert();
    };
  }, []);

  return (
    <div ref={root} className="fixed inset-0 z-0 overflow-hidden mesh-ink text-ink" aria-busy="true" aria-label="Đang tải trang">
      <div ref={ui} className="absolute inset-0">
        <div className="container-x flex items-center justify-between pt-8" data-pl-fade>
          <div className="flex items-baseline gap-2">
            <span className="text-display text-2xl tracking-tight text-ink">{brand.name}</span>
            <span className="eyebrow text-cobalt">{brand.suffix}</span>
          </div>
          <span className="eyebrow hidden text-slate-500 sm:block">Hotline / Zalo · {brand.hotline}</span>
        </div>

        <div className="absolute bottom-8 left-0 right-0">
          <div className="container-x flex items-end justify-between gap-6">
            <div className="max-w-xs" data-pl-fade>
              <p className="font-serif text-xl italic text-cobalt-2">{(brand.slogan || BRAND.slogan).split('–')[0]}</p>
              <p className="mt-2 text-sm text-slate-600">Đang chuẩn bị không gian thơm sạch cho bạn…</p>
              <div className="mt-5 h-1 w-56 overflow-hidden rounded-full bg-blue-200/80">
                <div ref={bar} className="h-full w-full origin-left bg-cobalt" />
              </div>
            </div>
            <div className="text-display flex items-start leading-none text-ink" data-pl-fade>
              <span ref={counter} className="text-[26vw] tabular-nums sm:text-[17vw] lg:text-[13vw]">
                0
              </span>
              <span className="mt-[2vw] text-[6vw] text-cobalt sm:text-[4vw] lg:text-[3vw]">%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Lồng giặt */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div ref={drumWrap} className="relative size-44 rounded-full bg-white shadow-[0_24px_60px_-20px_rgba(37,99,235,0.24)] sm:size-56">
          <div className="absolute inset-0 rounded-full border-2 border-blue-200" />
          <div className="absolute inset-3 overflow-hidden rounded-full bg-sky-50">
            <div ref={water} className="absolute inset-0">
              <div className="absolute -top-4 left-0 h-8 w-[200%] wave-track" style={{ '--dur': '2.4s' }}>
                <svg viewBox="0 0 400 32" preserveAspectRatio="none" className="h-full w-full">
                  <path d="M0 16 Q50 0 100 16 T200 16 T300 16 T400 16 V32 H0 Z" fill="#3B82F6" fillOpacity="0.85" />
                </svg>
              </div>
              <div className="absolute inset-x-0 bottom-0 top-3 bg-gradient-to-b from-[#3B82F6]/85 to-cobalt" />
            </div>
          </div>
          <svg ref={drum} viewBox="0 0 200 200" className="absolute inset-0 h-full w-full">
            <circle cx="100" cy="100" r="80" fill="none" stroke="#2563EB" strokeOpacity="0.45" strokeWidth="1.6" strokeDasharray="2 10" />
            <circle cx="100" cy="100" r="64" fill="none" stroke="#1E40AF" strokeOpacity="0.22" strokeWidth="1" />
            {[0, 120, 240].map((a) => (
              <rect key={a} x="97" y="22" width="6" height="22" rx="3" fill="#2563EB" fillOpacity="0.75" transform={`rotate(${a} 100 100)`} />
            ))}
            <circle cx="72" cy="66" r="6" fill="#ffffff" fillOpacity="0.85" />
          </svg>
          <div className="absolute inset-0 rounded-full shadow-[inset_0_0_32px_rgba(37,99,235,0.12)]" />
        </div>
      </div>
    </div>
  );
}
