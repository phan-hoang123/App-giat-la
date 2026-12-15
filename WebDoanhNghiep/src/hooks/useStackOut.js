import { useEffect } from 'react';
import { gsap } from '../lib/gsap';

/**
 * Sticky Overlapping: chỉ kích hoạt ghim đè lớp trên màn hình lớn (>= 1024px).
 * Trên điện thoại, tắt pin chồng lớp để cuộn cảm ứng mượt 60fps và không bị nhảy thanh địa chỉ trình duyệt.
 */
export function useStackOut(sectionRef, innerRef, { scale = 0.92, opacity = 0.35, radius = 48 } = {}) {
  useEffect(() => {
    const sectionEl = sectionRef.current;
    const innerEl = innerRef.current;
    if (!sectionEl || !innerEl) return undefined;

    const mm = gsap.matchMedia();
    mm.add('(min-width: 1024px)', () => {
      gsap.to(innerEl, {
        scale,
        opacity,
        borderRadius: radius,
        ease: 'none',
        scrollTrigger: {
          trigger: sectionEl,
          start: 'bottom bottom',
          end: 'bottom top',
          scrub: true,
          pin: true,
          pinSpacing: false,
        },
      });
    });

    return () => mm.revert();
  }, [sectionRef, innerRef, scale, opacity, radius]);
}
