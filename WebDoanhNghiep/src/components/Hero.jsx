import { useEffect, useMemo, useRef, useState } from 'react';
import { gsap } from '../lib/gsap';
import { useApp } from '../context/AppContext';
import { useFinePointer } from '../hooks/useMedia';
import { BRAND, IMAGES, formatVND, img } from '../data/content';
import MagneticButton, { ArrowIcon } from './MagneticButton';

function WaveLayer({ color, opacity, dur, className }) {
  return (
    <div className={`pointer-events-none absolute inset-x-0 overflow-hidden ${className}`}>
      <div className="wave-track h-full w-[200%]" style={{ '--dur': dur }}>
        <svg viewBox="0 0 1440 100" preserveAspectRatio="none" className="h-full w-full">
          <path
            d="M0 50 C120 20 240 20 360 50 S600 80 720 50 S960 20 1080 50 S1320 80 1440 50 V100 H0 Z"
            fill={color}
            fillOpacity={opacity}
          />
        </svg>
      </div>
    </div>
  );
}

function CircleText() {
  const text = 'GIẶT CHĂN ĐỆM • THU GOM TẬN NHÀ • 1 MÁY 1 KHÁCH • ';
  return (
    <div className="relative size-24 sm:size-28">
      <svg viewBox="0 0 120 120" className="spin-slow absolute inset-0 h-full w-full" style={{ '--dur': '22s' }} aria-hidden="true">
        <defs>
          <path id="hero-circle" d="M60 60 m-47 0 a47 47 0 1 1 94 0 a47 47 0 1 1 -94 0" />
        </defs>
        <text className="fill-ink" fontSize="7.3" fontWeight="600" letterSpacing="1.25">
          <textPath href="#hero-circle">{text}</textPath>
        </text>
      </svg>
      <div className="glass absolute inset-[26%] grid place-items-center rounded-full">
        <svg viewBox="0 0 24 24" className="size-5 text-cobalt" fill="currentColor" aria-hidden="true">
          <path d="M12 2.5s-6.5 7.2-6.5 11.8a6.5 6.5 0 0 0 13 0C18.5 9.7 12 2.5 12 2.5Z" />
        </svg>
      </div>
    </div>
  );
}

const BUBBLES = [
  { x: 4, y: 20, s: 74, d: 0.6, dur: 7 },
  { x: 41, y: 13, s: 26, d: 1.3, dur: 5 },
  { x: 49, y: 70, s: 118, d: 0.35, dur: 9, blur: true },
  { x: 90, y: 11, s: 54, d: 0.9, dur: 6 },
  { x: 93, y: 74, s: 138, d: 0.25, dur: 10, blur: true },
  { x: 28, y: 86, s: 40, d: 1.1, dur: 6.5 },
  { x: 66, y: 36, s: 22, d: 1.5, dur: 4.5 },
  { x: 13, y: 60, s: 16, d: 1.4, dur: 5.5 },
  { x: 60, y: 92, s: 58, d: 0.75, dur: 8 },
];

export default function Hero() {
  const {
    brand: ctxBrand,
    priceList,
    priceGroups,
    publicSummary,
    myDeviceOrder,
    calcSelection,
    openBooking,
    openTracker,
    scrollTo,
  } = useApp();
  const brand = ctxBrand || BRAND;
  const fine = useFinePointer();
  const root = useRef(null);
  const inner = useRef(null);
  const [inView, setInView] = useState(true);

  // Số liệu thực tế đồng bộ từ CSDL (không fix cứng số ảo)
  const liveStats = useMemo(() => {
    const catalogCount =
      priceGroups?.reduce((sum, g) => sum + (g.items?.length || 0), 0) ||
      priceList?.length ||
      16;
    const totalOrders = Number(publicSummary?.totalOrders || 0);
    return [
      {
        main: String(catalogCount),
        suffix: ' món',
        label: 'dịch vụ niêm yết rõ giá',
      },
      totalOrders > 0
        ? {
            main: new Intl.NumberFormat('vi-VN').format(totalOrders),
            suffix: '+',
            label: 'đơn giặt thực tế tại tiệm',
          }
        : {
            main: String(priceGroups?.length || 4),
            suffix: ' nhóm',
            label: 'chăn đệm · rèm · quần áo',
          },
      {
        main: '1:1',
        suffix: '',
        label: 'lồng giặt riêng từng hộ',
      },
    ];
  }, [priceList, priceGroups, publicSummary]);

  // Thẻ Máy công nghiệp chỉ hiển thị dữ liệu riêng của chính thiết bị đang truy cập
  const deviceMachineCard = useMemo(() => {
    if (myDeviceOrder?.code) {
      const statusMap = {
        WEB_BOOKING: {
          progress: 28,
          left: 'Đã gửi lịch hẹn',
          right: 'Theo dõi đơn →',
        },
        NEED_PICKUP: {
          progress: 52,
          left: 'Đã tiếp nhận kho',
          right: 'Chờ giặt riêng',
        },
        PROCESSING: {
          progress: 78,
          left: 'Đang giặt sấy riêng',
          right: 'Sắp hoàn tất',
        },
        COMPLETED: {
          progress: 100,
          left: 'Đã giặt thơm sạch',
          right: 'Hoàn tất ✓',
        },
      };
      const st = statusMap[myDeviceOrder.status] || statusMap.WEB_BOOKING;
      return {
        eyebrow: 'Đơn thiết bị này',
        badge: `#${myDeviceOrder.code}`,
        title: myDeviceOrder.items || 'Đơn giặt riêng của bạn',
        progress: st.progress,
        left: st.left,
        right: st.right,
        onClick: () => openTracker(myDeviceOrder.code),
      };
    }

    if (calcSelection?.lines?.length > 0) {
      const preview = calcSelection.lines
        .slice(0, 2)
        .map((l) => `${l.q} ${l.name}`)
        .join(' · ');
      const extra =
        calcSelection.lines.length > 2 ? ` +${calcSelection.lines.length - 2}` : '';
      return {
        eyebrow: 'Máy công nghiệp',
        badge: `Đang chọn (${calcSelection.lines.length})`,
        title: `${preview}${extra}`,
        progress: 64,
        left: `Tạm tính ${formatVND(calcSelection.total)}`,
        right: 'Xem đơn nhẩm →',
        onClick: () => scrollTo('#bang-gia'),
      };
    }

    return {
      eyebrow: 'Máy công nghiệp',
      badge: '1 Máy · 1 Khách',
      title: 'Lồng giặt riêng từng hộ gia đình',
      progress: 100,
      left: 'Không giặt chung đồ',
      right: 'Tính giá ngay →',
      onClick: () => scrollTo('#bang-gia'),
    };
  }, [myDeviceOrder, calcSelection, openTracker, scrollTo]);

  // // Trạng thái ban đầu (trước khi preloader mở màn)
  // useLayoutEffect(() => {
  //   if (!root.current) return undefined;
  //   const ctx = gsap.context(() => {
  //     gsap.set('.hero-line .line-inner', { yPercent: 115 });
  //     gsap.set('.hero-fade', { autoAlpha: 0, y: 28 });
  //     gsap.set('.hero-visual', { clipPath: 'inset(100% 0% 0% 0% round 999px)' });
  //     gsap.set('.hero-visual-img', { scale: 1.35 });
  //     gsap.set('.hero-bubble', { scale: 0, autoAlpha: 0 });
  //   }, root.current);
  //   return () => ctx.revert();
  // }, []);

  // // Intro: Masked line reveal + bong bóng
  // useEffect(() => {
  //   if (!ready || !root.current) return undefined;
  //   const ctx = gsap.context(() => {
  //     const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  //     tl.to('.hero-line .line-inner', { yPercent: 0, duration: 1.4, stagger: 0.13 })
  //       .to('.hero-visual', { clipPath: 'inset(0% 0% 0% 0% round 0px)', duration: 1.6, ease: 'expo.inOut' }, 0)
  //       .to('.hero-visual-img', { scale: 1.12, duration: 2.2 }, 0.1)
  //       .to('.hero-fade', { autoAlpha: 1, y: 0, duration: 1.1, stagger: 0.08 }, 0.45)
  //       .to('.hero-bubble', { scale: 1, autoAlpha: 1, duration: 1.4, stagger: 0.06, ease: 'elastic.out(1, 0.6)' }, 0.5);
  //   }, root.current);
  //   return () => ctx.revert();
  // }, [ready]);

  // Scroll: parallax + sticky overlap chỉ bật trên màn hình lớn (>= 1024px) để cuộn điện thoại mượt 60fps
  useEffect(() => {
    if (!root.current || !inner.current) return undefined;
    const mm = gsap.matchMedia();
    mm.add('(min-width: 1024px)', () => {
      gsap.to('.hero-visual-wrap', {
        yPercent: -8,
        ease: 'none',
        scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom top', scrub: true },
      });
      gsap.to(inner.current, {
        scale: 0.96,
        opacity: 0.9,
        borderRadius: 40,
        ease: 'none',
        scrollTrigger: {
          trigger: root.current,
          start: 'bottom bottom',
          end: 'bottom top',
          scrub: true,
          pin: true,
          pinSpacing: false,
        },
      });
    });
    return () => mm.revert();
  }, []);

  // Parallax bong bóng theo chuột
  useEffect(() => {
    if (!fine) return undefined;
    const items = gsap.utils.toArray(root.current.querySelectorAll('[data-depth]'));
    const setters = items.map((el) => ({
      d: parseFloat(el.dataset.depth),
      x: gsap.quickTo(el, 'x', { duration: 1.2, ease: 'power3' }),
      y: gsap.quickTo(el, 'y', { duration: 1.2, ease: 'power3' }),
    }));
    const onMove = (e) => {
      if (window.scrollY > window.innerHeight * 1.2) return;
      const nx = e.clientX / window.innerWidth - 0.5;
      const ny = e.clientY / window.innerHeight - 0.5;
      setters.forEach((s) => {
        s.x(nx * 70 * s.d);
        s.y(ny * 50 * s.d);
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [fine]);

  // Chỉ chạy filter SVG khi hero đang hiển thị (tiết kiệm GPU/CPU)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0 });
    io.observe(root.current);
    return () => io.disconnect();
  }, []);

  return (
    <section id="top" ref={root} className="relative z-0 bg-cream-2">
      <div ref={inner} className="mesh-cream grain relative origin-top overflow-hidden will-change-transform lg:min-h-[min(100svh,880px)]">
        {/* SVG displacement – chỉ render trên desktop có chuột để tiết kiệm pin & GPU điện thoại */}
        {fine && (
          <svg className="pointer-events-none absolute size-0" aria-hidden="true">
            <filter id="fabric-wave" x="-5%" y="-5%" width="110%" height="110%">
              <feTurbulence type="fractalNoise" baseFrequency="0.006 0.014" numOctaves="1" seed="4" result="noise">
                <animate attributeName="baseFrequency" dur="16s" values="0.006 0.014;0.009 0.02;0.006 0.014" repeatCount="indefinite" />
              </feTurbulence>
              <feDisplacementMap in="SourceGraphic" in2="noise" scale="26" xChannelSelector="R" yChannelSelector="G" />
            </filter>
          </svg>
        )}

        {/* Bong bóng kính 3D (giảm số lượng trên màn nhỏ để thoáng mắt) */}
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {BUBBLES.map((b, i) => (
            <div
              key={i}
              data-depth={b.d}
              className={`absolute ${i % 2 === 1 ? 'hidden sm:block' : ''} ${b.s > 100 ? 'z-0 opacity-60 sm:opacity-100' : 'z-20'}`}
              style={{ left: `${b.x}%`, top: `${b.y}%`, width: b.s, height: b.s }}
            >
              <div className="hero-bubble h-full w-full">
                <div className={`bubble animate-float h-full w-full ${b.blur && fine ? 'blurred' : ''}`} style={{ '--dur': `${b.dur}s`, '--delay': `${-i * 0.7}s` }} />
              </div>
            </div>
          ))}
        </div>

        <div className="container-x relative grid grid-cols-1 items-start gap-8 pb-12 pt-22 sm:gap-10 sm:pt-32 lg:min-h-[min(100svh,880px)] lg:grid-cols-12 lg:items-center lg:gap-6 lg:pb-16">
          {/* Nội dung */}
          <div className="relative z-30 lg:col-span-7">
            <div className="hero-fade glass mb-5 inline-flex max-w-full items-center gap-2 rounded-full py-1.5 pl-2.5 pr-3.5 text-xs font-semibold text-slate-700 sm:mb-7 sm:text-[13px]">
              <span className="relative flex size-2 shrink-0 sm:size-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cobalt/60" />
                <span className="relative inline-flex size-2 rounded-full bg-cobalt sm:size-2.5" />
              </span>
              <span className="truncate">{brand.area}</span>
            </div>

            <h1 className="text-display text-[clamp(2.35rem,10.5vw,5.2rem)] text-ink lg:text-[clamp(5rem,8.2vw,9.4rem)]">
              <span className="hero-line line-mask">
                <span className="line-inner">Chạm vào</span>
              </span>
              <span className="hero-line line-mask lg:whitespace-nowrap">
                <span className="line-inner">
                  sự <em className="font-serif font-medium italic text-cobalt">tinh khiết</em>.
                </span>
              </span>
              <span className="hero-line line-mask mt-2 sm:mt-3 lg:mt-5">
                <span className="line-inner font-serif text-[0.38em] font-medium italic tracking-normal text-slate-700 sm:text-[0.34em]">
                  — Chăm sóc từng sợi vải
                </span>
              </span>
            </h1>

            <p className="hero-fade mt-5 max-w-lg text-[15px] leading-relaxed text-slate-600 sm:mt-7 sm:text-lg">
              Chuyên giặt sấy chăn đông, chăn tuyết, đệm bông ép 3 mảnh, mành rèm, thảm trải và quần áo gia đình. Máy công nghiệp lồng lớn, sấy khô thơm lâu – thu gom và giao trả tận nhà.
            </p>

            <div className="hero-fade mt-7 grid grid-cols-1 gap-2.5 min-[400px]:flex min-[400px]:flex-wrap min-[400px]:items-center sm:mt-9 sm:gap-4">
              <MagneticButton size="lg" strength={0} className="w-full min-[400px]:w-auto" onClick={() => openBooking()}>
                Đặt lịch lấy đồ ngay <ArrowIcon />
              </MagneticButton>
              <MagneticButton size="lg" variant="ghost" strength={0} className="w-full min-[400px]:w-auto" onClick={() => scrollTo('#bang-gia')}>
                Xem bảng giá
              </MagneticButton>
            </div>

            <dl className="hero-fade mt-8 grid max-w-xl grid-cols-3 gap-3 border-t border-slate-200/90 pt-5 sm:mt-12 sm:gap-8 sm:pt-6">
              {liveStats.map((s) => (
                <div key={s.label}>
                  <dt className="sr-only">{s.label}</dt>
                  <dd className="text-display text-xl text-ink sm:text-4xl">
                    <span>{s.main}</span>
                    {s.suffix && <span className="text-cobalt">{s.suffix}</span>}
                  </dd>
                  <dd className="mt-0.5 text-[11px] leading-snug text-slate-600 sm:mt-1 sm:text-sm">{s.label}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Visual */}
          <div className="hero-visual-wrap relative z-10 mx-auto w-full max-w-md lg:col-span-5 lg:max-w-none">
            <div className="relative aspect-[5/4] w-full sm:aspect-[4/5] lg:max-h-[74vh]">
              <div className="hero-visual blob absolute inset-0 overflow-hidden bg-mist shadow-[0_28px_60px_-22px_rgba(37,99,235,0.24)]">
                <img
                  src={img(IMAGES.hero, 1100)}
                  alt="Chồng chăn len mềm mại vừa được giặt sấy thơm tho"
                  className="hero-visual-img absolute inset-0 h-full w-full object-cover"
                  style={fine && inView ? { filter: 'url(#fabric-wave)' } : undefined}
                  fetchpriority="high"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-cobalt/20 via-transparent to-transparent" />
                <WaveLayer color="#BFDBFE" opacity={0.6} dur="11s" className="bottom-0 h-16 sm:h-20" />
                <WaveLayer color="#2563EB" opacity={0.35} dur="7s" className="-bottom-2 h-12 sm:h-16" />
              </div>

              {/* Ảnh vải lanh tròn – chỉ hiện từ tablet để màn điện thoại gọn gàng */}
              <div className="hero-fade absolute -bottom-6 -left-4 hidden size-32 overflow-hidden rounded-full border-[6px] border-white shadow-lg sm:block lg:-left-14 lg:size-36">
                <img src={img(IMAGES.linen, 400)} alt="" className="h-full w-full object-cover" loading="lazy" />
              </div>

              {/* Badge chữ xoay – thu gọn vừa khung hình điện thoại */}
              <div className="hero-fade absolute right-1 top-1 origin-top-right scale-75 sm:-right-6 sm:-top-6 sm:scale-100">
                <CircleText />
              </div>

              {/* Thẻ kính Máy công nghiệp — Cô lập dữ liệu theo riêng thiết bị này */}
              <button
                type="button"
                onClick={deviceMachineCard.onClick}
                className="hero-fade group absolute inset-x-3 bottom-3 rounded-2xl border border-blue-200 bg-white/95 p-3.5 text-left shadow-[0_20px_44px_-16px_rgba(15,23,42,0.24)] backdrop-blur-xl transition hover:-translate-y-0.5 hover:border-cobalt/50 sm:inset-x-auto sm:bottom-10 sm:right-[-1.5rem] sm:w-68 sm:rounded-3xl sm:p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="eyebrow text-[10px] font-bold text-slate-600">{deviceMachineCard.eyebrow}</span>
                  <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-extrabold text-cobalt-2 ring-1 ring-blue-200/80">
                    {deviceMachineCard.badge}
                  </span>
                </div>
                <p className="mt-1.5 line-clamp-1 text-xs font-bold text-ink sm:mt-2 sm:text-sm">
                  {deviceMachineCard.title}
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 sm:mt-3">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cobalt to-sky-400 transition-all duration-500"
                    style={{ width: `${deviceMachineCard.progress}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-medium text-slate-600 sm:mt-2">
                  <span className="truncate">{deviceMachineCard.left}</span>
                  <span className="shrink-0 font-bold text-cobalt-2 group-hover:underline">
                    {deviceMachineCard.right}
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Chỉ báo cuộn */}
        <div className="hero-fade absolute bottom-6 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-2 text-ink/40 lg:flex">
          <span className="eyebrow text-[10px]">Cuộn</span>
          <span className="relative h-10 w-px overflow-hidden bg-ink/15">
            <span className="absolute inset-x-0 top-0 h-1/2 animate-[float-y_1.8s_ease-in-out_infinite] bg-cobalt" />
          </span>
        </div>
      </div>
    </section>
  );
}
