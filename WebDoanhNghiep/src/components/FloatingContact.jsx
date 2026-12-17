import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { BRAND } from '../data/content';
import { PhoneIcon } from './Brand';

/**
 * Liên hệ & Đặt lịch nhanh:
 * - Mobile (< 640px): Thanh dock kính nổi gọn dưới đáy (Gọi · Zalo · Đặt lịch) dễ bấm bằng 1 ngón cái, không đè nội dung góc phải.
 * - Desktop (>= 640px): Cụm nút tròn Zalo + Hotline ở góc dưới bên phải.
 */
export default function FloatingContact() {
  const { brand: ctxBrand, openBooking } = useApp() || {};
  const brand = ctxBrand || BRAND;
  const [show, setShow] = useState(false);

  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > window.innerHeight * 0.55);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <AnimatePresence>
      {show && (
        <>
          {/* MOBILE BOTTOM QUICK-ACTION DOCK */}
          <motion.div
            key="mobile-dock"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            style={{ bottom: 'max(0.65rem, env(safe-area-inset-bottom))' }}
            className="fixed inset-x-3 z-[60] sm:hidden"
          >
            <div className="flex items-center gap-1.5 rounded-full border border-blue-200 bg-white/95 p-1.5 text-ink shadow-[0_18px_40px_-10px_rgba(15,23,42,0.22)] backdrop-blur-xl">
              <a
                href={`tel:${brand.hotlineRaw}`}
                aria-label={`Gọi ${brand.hotline}`}
                className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-ink active:bg-slate-100"
              >
                <PhoneIcon className="size-3.5 text-cobalt" />
                Gọi điện
              </a>
              <a
                href={brand.zalo}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 flex-1 items-center justify-center rounded-full bg-[#0068FF] px-3 text-xs font-bold text-white active:opacity-90"
              >
                Chat Zalo
              </a>
              <button
                type="button"
                onClick={() => openBooking?.()}
                className="flex h-11 flex-[1.35] items-center justify-center rounded-full bg-cobalt px-3.5 text-xs font-extrabold text-white shadow-[0_8px_20px_-6px_rgba(37,99,235,0.8)] active:scale-95"
              >
                Đặt lịch ngay
              </button>
            </div>
          </motion.div>

          {/* DESKTOP FLOATING BUTTONS */}
          <motion.div
            key="desktop-float"
            initial={{ opacity: 0, y: 30, scale: 0.85 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.85 }}
            transition={{ type: 'spring', stiffness: 260, damping: 22 }}
            className="fixed bottom-6 right-6 z-[60] hidden flex-col gap-3 sm:flex"
          >
            <a
              href={brand.zalo}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Chat Zalo"
              className="grid size-14 place-items-center rounded-full bg-[#0068FF] text-[11px] font-bold text-white shadow-[0_12px_30px_-8px_rgba(0,104,255,0.7)] transition hover:scale-110"
            >
              Zalo
            </a>
            <a
              href={`tel:${brand.hotlineRaw}`}
              aria-label={`Gọi hotline ${brand.hotline}`}
              className="relative grid size-14 place-items-center rounded-full bg-cobalt text-white shadow-[0_12px_30px_-8px_rgba(37,99,235,0.8)] transition hover:scale-110"
            >
              <span className="absolute inset-0 animate-ping rounded-full bg-cobalt/40" />
              <PhoneIcon className="relative size-5" />
            </a>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
