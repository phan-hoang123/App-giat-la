import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { BRAND, IMAGES, img } from '../data/content';
import BookingForm from './BookingForm';
import { Logo, PhoneIcon } from './Brand';

const rise = (d = 0) => ({
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.4, delay: 0.04 + d, ease: [0.16, 1, 0.3, 1] },
});

/**
 * Modal đặt lịch – tối ưu cho cả Mobile (hiển thị thẳng form lên đầu, không phải cuộn qua khối chữ lớn) và Desktop.
 */
export default function BookingModal({ open, preset, onClose }) {
  const brand = useApp()?.brand || BRAND;
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="booking-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="mesh-ink safe-bottom fixed inset-0 z-[110] overflow-y-auto text-ink"
          role="dialog"
          aria-modal="true"
          aria-label="Đặt lịch lấy đồ tận nơi"
          data-lenis-prevent
        >
          <div className="grain pointer-events-none fixed inset-0 opacity-30" />
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="container-x relative flex min-h-full flex-col py-4 sm:py-6"
          >
            {/* Thanh đầu cố định trên mobile để luôn dễ bấm Đóng */}
            <div className="sticky top-0 z-20 -mx-2 flex items-center justify-between rounded-full border border-blue-100 bg-white/90 px-3 py-2 shadow-sm backdrop-blur-md sm:static sm:mx-0 sm:border-none sm:bg-transparent sm:p-0 sm:shadow-none sm:backdrop-blur-none">
              <Logo />
              <button
                type="button"
                onClick={onClose}
                className="group flex items-center gap-2.5 rounded-full border border-slate-300 bg-white py-1.5 pl-4 pr-1.5 text-xs font-bold text-ink shadow-xs transition hover:border-cobalt sm:gap-3 sm:py-2 sm:pl-5 sm:pr-2 sm:text-sm"
              >
                Đóng
                <span className="grid size-8 place-items-center rounded-full bg-slate-100 text-ink transition-all duration-300 group-hover:rotate-90 group-hover:bg-cobalt group-hover:text-white sm:size-9">
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </span>
              </button>
            </div>

            <div className="grid flex-1 items-center gap-5 py-4 sm:gap-10 sm:py-10 lg:grid-cols-12 lg:gap-16">
              {/* Khối tiêu đề gọn trên Mobile, đầy đủ trên Desktop */}
              <div className="lg:col-span-5">
                <motion.span {...rise(0)} className="eyebrow block text-cobalt">
                  {brand.area}
                </motion.span>
                <motion.h2
                  {...rise(0.03)}
                  className="text-display mt-2 text-2xl text-ink sm:mt-5 sm:text-[clamp(2.4rem,5.5vw,5rem)]"
                >
                  Đặt lịch thu gom <span className="font-serif font-medium italic text-cobalt">tận nhà.</span>
                </motion.h2>
                <motion.p {...rise(0.06)} className="mt-1.5 max-w-md text-xs text-slate-600 sm:mt-5 sm:text-base">
                  Điền thông tin bên dưới, nhân viên {brand.name} sẽ tới nhận đồ đúng khung giờ bạn hẹn.
                </motion.p>
                <motion.div {...rise(0.1)} className="relative mt-10 hidden h-56 overflow-hidden rounded-[2rem] border border-blue-200 shadow-md lg:block">
                  <img src={img(IMAGES.bedroom, 900)} alt="Phòng ngủ với chăn ga trắng tinh" className="h-full w-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 to-transparent" />
                  <a href={`tel:${brand.hotlineRaw}`} className="glass absolute bottom-4 left-4 flex items-center gap-3 rounded-full py-2 pl-2 pr-5 text-sm font-bold text-ink">
                    <span className="grid size-9 place-items-center rounded-full bg-cobalt text-white">
                      <PhoneIcon />
                    </span>
                    {brand.hotline}
                  </a>
                </motion.div>
              </div>

              <motion.div {...rise(0.08)} className="rounded-3xl border-2 border-blue-200/90 bg-white p-4 shadow-[0_24px_60px_-24px_rgba(37,99,235,0.2)] sm:rounded-[2rem] sm:p-8 lg:col-span-7">
                <BookingForm preset={preset} idPrefix="modal" />
              </motion.div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
