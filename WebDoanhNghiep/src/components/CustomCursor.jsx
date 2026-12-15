import { useEffect, useRef, useState } from 'react';
import { gsap } from '../lib/gsap';
import { useFinePointer } from '../hooks/useMedia';

const SCALES = { default: 0.4, hover: 0.62, label: 1, text: 0.18, nav: 0.22 };

/**
 * Con trỏ tuỳ biến (chỉ desktop có chuột). Phần tử có data-cursor="Xem" | "Kéo"
 * sẽ khiến vòng tròn phóng to và hiện chữ.
 */
export default function CustomCursor() {
  const fine = useFinePointer();
  const dotWrap = useRef(null);
  const ringWrap = useRef(null);
  const ring = useRef(null);
  const [label, setLabel] = useState('');
  const [mode, setMode] = useState('default'); // default | hover | label | text
  const modeRef = useRef('default');
  modeRef.current = mode;

  useEffect(() => {
    if (!fine) return undefined;
    const html = document.documentElement;
    html.classList.add('has-cursor');

    gsap.set([dotWrap.current, ringWrap.current], { xPercent: -50, yPercent: -50, x: -100, y: -100, autoAlpha: 0 });
    const xd = gsap.quickTo(dotWrap.current, 'x', { duration: 0.12, ease: 'power3' });
    const yd = gsap.quickTo(dotWrap.current, 'y', { duration: 0.12, ease: 'power3' });
    const xr = gsap.quickTo(ringWrap.current, 'x', { duration: 0.5, ease: 'power3' });
    const yr = gsap.quickTo(ringWrap.current, 'y', { duration: 0.5, ease: 'power3' });

    let shown = false;
    const show = (v) => {
      if (shown === v) return;
      shown = v;
      gsap.to([dotWrap.current, ringWrap.current], { autoAlpha: v ? 1 : 0, duration: 0.3 });
    };

    const onMove = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      show(true);
      xd(e.clientX);
      yd(e.clientY);
      xr(e.clientX);
      yr(e.clientY);
    };
    const onOver = (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      if (target.closest('[data-navbar], [role="dialog"]')) {
        setMode('nav');
        return;
      }
      const labelled = target.closest('[data-cursor]');
      if (labelled && labelled.dataset.cursor) {
        setLabel(labelled.dataset.cursor);
        setMode('label');
        return;
      }
      if (target.closest('input, textarea, select')) {
        setMode('text');
        return;
      }
      if (target.closest('a, button, [role="button"], label, [data-cursor-hover]')) {
        setMode('hover');
        return;
      }
      setMode('default');
    };
    const onLeave = () => show(false);
    const onDown = () => gsap.to(ring.current, { scale: SCALES[modeRef.current] * 0.82, duration: 0.15, overwrite: 'auto' });
    const onUp = () => gsap.to(ring.current, { scale: SCALES[modeRef.current], duration: 0.4, ease: 'expo.out', overwrite: 'auto' });

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerover', onOver, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    return () => {
      html.classList.remove('has-cursor');
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerover', onOver);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
    };
  }, [fine]);

  // Phản hồi trạng thái
  useEffect(() => {
    if (!fine || !ring.current) return;
    const cfg = {
      default: { scale: 0.4, backgroundColor: 'rgba(255,255,255,0)', borderColor: 'rgba(255,255,255,1)' },
      hover: { scale: 0.62, backgroundColor: 'rgba(255,255,255,1)', borderColor: 'rgba(255,255,255,1)' },
      label: { scale: 1, backgroundColor: 'rgba(37,99,235,0.95)', borderColor: 'rgba(191,215,255,0.6)' },
      text: { scale: 0.18, backgroundColor: 'rgba(255,255,255,1)', borderColor: 'rgba(255,255,255,1)' },
      nav: { scale: 0, backgroundColor: 'rgba(255,255,255,0)', borderColor: 'rgba(255,255,255,0)' },
    }[mode];
    gsap.to(ring.current, { ...cfg, duration: 0.25, ease: 'expo.out', overwrite: 'auto' });
    gsap.to(dotWrap.current.firstChild, { scale: mode === 'default' ? 1 : 0, duration: 0.2, overwrite: 'auto' });
  }, [mode, fine]);

  if (!fine) return null;

  return (
    <>
      <div ref={ringWrap} className="pointer-events-none fixed left-0 top-0 z-[9999]" aria-hidden="true" style={{ mixBlendMode: mode === 'label' || mode === 'nav' ? 'normal' : 'difference' }}>
        <div
          ref={ring}
          className="flex size-[88px] items-center justify-center rounded-full border"
          style={{ transform: 'scale(0.4)', borderColor: '#fff' }}
        >
          <span
            className="text-[13px] font-semibold tracking-wide text-white transition-opacity duration-300"
            style={{ opacity: mode === 'label' ? 1 : 0 }}
          >
            {label}
          </span>
        </div>
      </div>
      <div ref={dotWrap} className="pointer-events-none fixed left-0 top-0 z-[9999] mix-blend-difference" aria-hidden="true">
        <div className="size-2 rounded-full bg-white" />
      </div>
    </>
  );
}
