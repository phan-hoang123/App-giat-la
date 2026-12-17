import { useEffect, useRef } from 'react';
import { gsap } from '../lib/gsap';
import { useApp } from '../context/AppContext';
import { BRAND, NAV_LINKS, SERVICES } from '../data/content';
import MagneticButton, { ArrowIcon } from './MagneticButton';
import { Logo } from './Brand';

export default function Footer() {
  const { openBooking, openTracker, scrollTo, brand: ctxBrand, servicesCatalog } = useApp();
  const brand = ctxBrand || BRAND;
  const servicesList = servicesCatalog?.length ? servicesCatalog : SERVICES;
  const root = useRef(null);
  const inner = useRef(null);

  useEffect(() => {
    if (!root.current || !inner.current) return undefined;
    const ctx = gsap.context(() => {
      // Reveal từ dưới lên: nội dung trượt ra như được "mở" phía sau trang
      gsap.fromTo(
        inner.current,
        { yPercent: -30, opacity: 0.4 },
        { yPercent: 0, opacity: 1, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'bottom bottom', scrub: true } }
      );
      gsap.fromTo(
        '.ft-letter',
        { yPercent: 110 },
        {
          yPercent: 0,
          duration: 1.2,
          stagger: 0.06,
          ease: 'expo.out',
          scrollTrigger: { trigger: '.ft-word', start: 'top 95%', toggleActions: 'play none none reverse' },
        }
      );
    }, root.current);
    return () => ctx.revert();
  }, []);

  const link = (href) => (e) => {
    e.preventDefault();
    scrollTo(href);
  };

  return (
    <footer
      ref={root}
      className="relative z-10 overflow-hidden border-t border-blue-200/95 bg-gradient-to-b from-[#EAF2FF] via-[#E2EEFF] to-[#D8E7FF] text-ink"
    >
      <div ref={inner} className="will-change-transform">
        <div className="container-x pt-14 sm:pt-28">
          <div className="flex flex-col items-stretch justify-between gap-7 sm:items-start lg:flex-row lg:items-end lg:gap-10">
            <h2 className="text-display max-w-3xl text-[clamp(2rem,7vw,5.6rem)] text-ink">
              Sẵn sàng cho tủ đồ <span className="font-serif font-medium italic text-cobalt">thơm tinh khiết?</span>
            </h2>
            <MagneticButton size="xl" strength={0} className="w-full sm:w-auto" onClick={() => openBooking()}>
              Đặt lịch lấy đồ ngay <ArrowIcon className="size-5" />
            </MagneticButton>
          </div>

          <div className="mt-20 grid gap-10 border-t border-blue-200/90 pt-12 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <Logo />
              <p className="mt-5 max-w-xs font-serif text-lg italic text-slate-600">{brand.slogan}</p>
            </div>
            <div className="lg:col-span-2">
              <h3 className="eyebrow font-bold text-cobalt">Khám phá</h3>
              <ul className="mt-5 space-y-3 text-sm">
                {NAV_LINKS.map((l) => (
                  <li key={l.href}>
                    <a href={l.href} onClick={link(l.href)} className="font-medium text-slate-700 transition hover:text-cobalt">
                      {l.label}
                    </a>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    onClick={() => openTracker('')}
                    className="text-left font-bold text-cobalt transition hover:underline"
                  >
                    Tra cứu tiến độ đơn giặt
                  </button>
                </li>
              </ul>
            </div>
            <div className="lg:col-span-3">
              <h3 className="eyebrow font-bold text-cobalt">Dịch vụ</h3>
              <ul className="mt-5 space-y-3 text-sm">
                {servicesList.map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => openBooking({ services: [s.id] })} className="text-left font-medium text-slate-700 transition hover:text-cobalt">
                      {s.title}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div className="lg:col-span-3">
              <h3 className="eyebrow font-bold text-cobalt">Liên hệ</h3>
              <ul className="mt-5 space-y-3 text-sm text-slate-700">
                <li>
                  Hotline / Zalo:{' '}
                  <a href={`tel:${brand.hotlineRaw}`} className="font-bold text-cobalt-2 hover:underline">
                    {brand.hotline}
                  </a>
                </li>
                <li>
                  <a href={brand.zalo} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-cobalt">
                    Chat Zalo: {brand.hotline}
                  </a>
                </li>
                <li>{brand.address}</li>
                <li>{brand.hours}</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="ft-word pointer-events-none mt-16 select-none overflow-hidden px-[3vw]" aria-hidden="true">
          <div className="text-display flex justify-between whitespace-nowrap text-[12.5vw] leading-[0.88] tracking-[-0.04em]">
            {Array.from(brand.name || 'TƯƠI DUYNH').map((c, i) => (
              <span key={i} className="ft-letter inline-block bg-gradient-to-b from-cobalt/35 via-blue-500/20 to-blue-400/5 bg-clip-text pb-[2vw] text-transparent">
                {c === ' ' ? '\u00A0' : c}
              </span>
            ))}
          </div>
        </div>

        <div className="container-x flex flex-col items-center justify-between gap-3 border-t border-blue-200/90 pb-24 pt-6 text-center text-xs font-medium text-slate-600 sm:flex-row sm:pb-6 sm:text-left">
          <span>© {new Date().getFullYear()} {brand.fullName}. Hotline / Zalo: {brand.hotline}.</span>
          <span>Giặt sạch sâu · Sấy thơm lâu · Giao nhận tận nhà</span>
        </div>
      </div>
    </footer>
  );
}
