import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { BRAND, NAV_LINKS } from '../data/content';
import { Logo, PhoneIcon } from './Brand';

export default function Navbar() {
  const { ready, lenis, navigating, brand: ctxBrand, scrollTo, openBooking, openTracker } = useApp();
  const brand = ctxBrand || BRAND;
  const [compact, setCompact] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [menu, setMenu] = useState(false);
  const hoverTimer = useRef(null);
  const clickCooldown = useRef(0);

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      if (Date.now() < clickCooldown.current) {
        last = window.scrollY;
        return;
      }
      const y = window.scrollY;
      if (y < 90) {
        setCompact(false);
      } else if (y > last + 10) {
        setCompact(true);
      } else if (y < last - 28) {
        setCompact(false);
      }
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!lenis) return;
    if (menu) lenis.stop();
    else if (ready) lenis.start();
  }, [menu, lenis, ready]);

  const handleMouseEnter = () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    if (Date.now() < clickCooldown.current) return;
    setHovered(true);
  };

  const handleMouseLeave = () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setHovered(false), 180);
  };

  const go = (href) => (e) => {
    e.preventDefault();
    const wasMobileMenu = menu;
    setMenu(false);
    setHovered(false);
    clickCooldown.current = Date.now() + 750;
    if (href !== '#top') setCompact(true);
    else setCompact(false);
    setTimeout(() => scrollTo(href), wasMobileMenu ? 260 : 0);
  };

  const showFullLinks = !compact || (hovered && !navigating);

  return (
    <>
      <motion.header
        data-navbar
        initial={{ y: -120, opacity: 0 }}
        animate={ready ? { y: 0, opacity: 1 } : {}}
        transition={{ duration: 0.9, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none fixed inset-x-0 top-2.5 z-50 flex justify-center px-3 sm:top-5"
      >
        <nav
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          aria-label="Điều hướng chính"
          className={`pointer-events-auto glass flex w-full items-center justify-between rounded-full transition-[padding,gap,box-shadow] duration-300 ease-out sm:w-auto sm:justify-start ${
            showFullLinks
              ? 'gap-2 py-1.5 pl-3.5 pr-1.5 sm:gap-4 sm:py-2 sm:pl-5 sm:pr-2 lg:gap-7'
              : 'gap-2 py-1.5 pl-3.5 pr-1.5'
          }`}
        >
          <a href="#top" onClick={go('#top')} aria-label="Về đầu trang" className="shrink-0">
            <Logo />
          </a>

          {/* Menu trung tâm trên Desktop */}
          <div
            className={`hidden lg:grid transition-[grid-template-columns,opacity] duration-300 ease-out ${
              showFullLinks
                ? 'grid-cols-[1fr] opacity-100'
                : 'grid-cols-[0fr] opacity-0 pointer-events-none'
            }`}
          >
            <ul className="flex items-center gap-0.5 overflow-hidden whitespace-nowrap">
              {NAV_LINKS.map((l) => (
                <li key={l.href}>
                  <a
                    href={l.href}
                    onClick={go(l.href)}
                    className="block rounded-full px-3.5 py-2 text-sm font-semibold text-slate-700 transition-colors duration-200 hover:bg-blue-50 hover:text-cobalt"
                  >
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setHovered(false);
                openTracker('');
              }}
              className="hidden items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-bold text-slate-700 transition-colors duration-200 hover:bg-blue-50 hover:text-cobalt min-[390px]:inline-flex sm:px-3 sm:py-2"
            >
              Tra cứu
            </button>
            <a
              href={`tel:${brand.hotlineRaw}`}
              className={`hidden items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-ink/80 transition-colors hover:text-cobalt xl:flex ${
                !showFullLinks ? 'xl:hidden' : ''
              }`}
            >
              <PhoneIcon /> {brand.hotline}
            </a>
            <button
              type="button"
              onClick={() => {
                setHovered(false);
                openBooking();
              }}
              className="inline-flex h-9 items-center justify-center rounded-full bg-cobalt px-3.5 text-xs font-semibold text-white shadow-[0_10px_24px_-10px_rgba(37,99,235,0.65)] transition-colors duration-200 hover:bg-ink active:scale-95 sm:h-10 sm:px-5 sm:text-[13px]"
            >
              Đặt lịch
            </button>
            <button
              type="button"
              onClick={() => setMenu((m) => !m)}
              aria-label={menu ? 'Đóng menu' : 'Mở menu'}
              aria-expanded={menu}
              className="relative grid size-9 place-items-center rounded-full bg-ink text-white sm:size-10 lg:hidden"
            >
              <span
                className={`absolute h-[1.5px] w-4 bg-current transition-transform duration-300 ${
                  menu ? 'rotate-45' : '-translate-y-[3px]'
                }`}
              />
              <span
                className={`absolute h-[1.5px] w-4 bg-current transition-transform duration-300 ${
                  menu ? '-rotate-45' : 'translate-y-[3px]'
                }`}
              />
            </button>
          </div>
        </nav>
      </motion.header>

      {/* Mobile menu – vừa vặn mọi màn hình điện thoại, hỗ trợ cuộn dọc nếu màn thấp */}
      <AnimatePresence>
        {menu && (
          <motion.div
            key="mobile-menu"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="mesh-ink safe-bottom fixed inset-0 z-40 flex flex-col justify-between overflow-y-auto px-5 pb-8 pt-22 text-ink lg:hidden"
            data-lenis-prevent
          >
            <ul className="space-y-1">
              {NAV_LINKS.map((l, i) => (
                <li key={l.href}>
                  <motion.a
                    href={l.href}
                    onClick={go(l.href)}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.28, delay: 0.03 + i * 0.035 }}
                    className="text-display flex items-baseline gap-3 rounded-2xl px-2 py-2.5 text-[clamp(1.75rem,8.5vw,2.5rem)] leading-[1.15] text-ink active:bg-blue-100/70"
                  >
                    <span className="text-xs font-extrabold tracking-widest text-cobalt">
                      0{i + 1}
                    </span>
                    {l.label}
                  </motion.a>
                </li>
              ))}
            </ul>

            <div className="mt-6 space-y-2.5 border-t border-blue-200/90 pt-5">
              <button
                type="button"
                onClick={() => {
                  setMenu(false);
                  setTimeout(() => openBooking(), 160);
                }}
                className="h-13 w-full rounded-full bg-cobalt text-[15px] font-bold text-white shadow-md shadow-cobalt/25 active:scale-[0.99]"
              >
                Đặt lịch thu gom tận nhà
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenu(false);
                  setTimeout(() => openTracker(''), 160);
                }}
                className="h-12 w-full rounded-full border border-slate-300 bg-white text-sm font-bold text-ink shadow-xs active:bg-blue-50"
              >
                Tra cứu tiến độ đơn giặt
              </button>
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <a
                  href={`tel:${brand.hotlineRaw}`}
                  className="flex h-11 items-center justify-center gap-2 rounded-full border border-blue-200 bg-white text-xs font-bold text-cobalt-2 shadow-xs"
                >
                  <PhoneIcon className="size-3.5" /> {brand.hotline}
                </a>
                <a
                  href={brand.zalo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-11 items-center justify-center rounded-full bg-[#0068FF] text-xs font-bold text-white shadow-xs"
                >
                  Nhắn Zalo ngay
                </a>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
