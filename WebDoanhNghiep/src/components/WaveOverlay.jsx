import { forwardRef, useImperativeHandle, useRef } from 'react';
import { gsap } from '../lib/gsap';

/**
 * Liquid / Wave overlay – 2 lớp "nước" có mép sóng trượt qua màn hình
 * (chỉ dùng transform → 60fps). onMid được gọi khi màn hình bị phủ kín.
 */
function WaveCap({ color, flip }) {
  return (
    <div className={`relative h-[18vh] w-full overflow-hidden ${flip ? 'rotate-180 -mt-px' : '-mb-px'}`}>
      <div className="wave-track absolute inset-y-0 left-0 w-[200%]" style={{ '--dur': '3.2s' }}>
        <svg viewBox="0 0 1440 120" preserveAspectRatio="none" className="h-full w-full">
          <path d="M0 120 V60 C90 0 270 120 360 60 S630 120 720 60 S990 120 1080 60 S1350 120 1440 60 V120 Z" fill={color} />
        </svg>
      </div>
    </div>
  );
}

function Sheet({ sheetRef, color, children }) {
  return (
    <div ref={sheetRef} className="absolute inset-x-0 top-[-18vh] flex h-[136vh] flex-col will-change-transform" style={{ transform: 'translateY(100%)' }}>
      <WaveCap color={color} />
      <div className="relative flex flex-1 items-center justify-center" style={{ background: color }}>
        {children}
      </div>
      <WaveCap color={color} flip />
    </div>
  );
}

const WaveOverlay = forwardRef(function WaveOverlay(_, ref) {
  const root = useRef(null);
  const back = useRef(null);
  const front = useRef(null);

  useImperativeHandle(ref, () => ({
    play(onMid, onDone) {
      const sheets = [back.current, front.current];
      gsap.killTweensOf(sheets);
      gsap.set(root.current, { autoAlpha: 1 });
      gsap.set(sheets, { yPercent: 100 });
      const tl = gsap.timeline({
        onComplete: () => {
          gsap.set(root.current, { autoAlpha: 0 });
          onDone?.();
        },
      });
      tl.to(sheets, { yPercent: 0, duration: 0.8, ease: 'power3.inOut', stagger: 0.1 })
        .add(() => onMid?.())
        .to([front.current, back.current], { yPercent: -100, duration: 0.85, ease: 'power3.inOut', stagger: 0.1 }, '+=0.12');
    },
  }));

  return (
    <div ref={root} className="pointer-events-none fixed inset-0 z-[120] overflow-hidden" style={{ visibility: 'hidden', opacity: 0 }} aria-hidden="true">
      <Sheet sheetRef={back} color="#2563EB" />
      <Sheet sheetRef={front} color="#0B132B">
        <div className="flex flex-col items-center gap-4 text-white">
          <div className="relative size-14">
            <div className="spin-slow absolute inset-0 rounded-full border-2 border-white/15 border-t-ice" style={{ '--dur': '0.9s' }} />
            <div className="bubble absolute inset-3" />
          </div>
          <span className="eyebrow text-ice/80">TƯƠI DUYNH · Lịch hẹn</span>
        </div>
      </Sheet>
    </div>
  );
});

export default WaveOverlay;
