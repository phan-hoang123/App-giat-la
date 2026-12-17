import { motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { BRAND } from '../data/content';
import BookingForm from './BookingForm';
import { PhoneIcon } from './Brand';

const STEPS = [
  { t: 'Đặt lịch 30 giây', d: 'Qua form web, gọi điện hoặc Zalo' },
  { t: 'Thu gom tận nhà', d: 'Nhân viên tới nhận chăn đệm tận nơi' },
  { t: 'Nhận chăn thơm sạch', d: 'Đóng túi kín đáo, thanh toán khi nhận' },
];

export default function BookingSection() {
  const brand = useApp()?.brand || BRAND;
  return (
    <section
      id="dat-lich"
      className="scroll-mt-24 relative z-10 overflow-hidden rounded-t-[2.25rem] border-t border-blue-200/90 py-16 text-ink shadow-[0_-24px_60px_-28px_rgba(37,99,235,0.16)] sm:rounded-t-[3.5rem] sm:py-32"
      style={{
        background:
          'radial-gradient(50% 45% at 92% 4%, rgba(147,197,253,0.45), transparent 62%), radial-gradient(55% 50% at 4% 96%, rgba(191,219,254,0.6), transparent 62%), linear-gradient(165deg, #E2EEFF 0%, #EDF4FF 48%, #F6FAFF 100%)',
      }}
    >
      <div className="grain pointer-events-none absolute inset-0 opacity-30" />
      {/* bong bóng trang trí */}
      <div className="bubble animate-float pointer-events-none absolute right-[6%] top-24 hidden size-28 opacity-75 lg:block" style={{ '--dur': '8s' }} />
      <div className="bubble animate-float pointer-events-none absolute bottom-24 left-[4%] hidden size-16 opacity-65 lg:block" style={{ '--dur': '6s', '--delay': '-2s' }} />

      <div className="container-x relative grid gap-12 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-5">
          <span className="eyebrow text-cobalt">(06) — Đặt lịch</span>
          <motion.h2
            initial={{ opacity: 0, y: 50 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
            className="text-display mt-5 text-[clamp(2.6rem,6vw,5.4rem)] text-ink"
          >
            Lấy đồ <span className="font-serif font-medium italic text-cobalt">tận nơi</span>, trả đồ tận tay.
          </motion.h2>
          <p className="mt-5 max-w-md text-slate-600">
            {brand.hours}. Hỗ trợ thu gom tận hộ gia đình, trường học, nhà xe và các điểm đại lý.
          </p>

          <ol className="mt-10 space-y-3">
            {STEPS.map((s, i) => (
              <motion.li
                key={s.t}
                initial={{ opacity: 0, x: -30 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-center gap-4 rounded-2xl border border-blue-200/90 bg-white/95 p-4 shadow-sm"
              >
                <span className="text-display grid size-11 shrink-0 place-items-center rounded-full bg-cobalt text-sm text-white shadow-xs">
                  0{i + 1}
                </span>
                <div>
                  <p className="font-bold text-ink">{s.t}</p>
                  <p className="text-sm text-slate-600">{s.d}</p>
                </div>
              </motion.li>
            ))}
          </ol>

          <div className="mt-10 flex flex-wrap gap-3">
            <a
              href={`tel:${brand.hotlineRaw}`}
              className="flex items-center gap-3 rounded-full border border-blue-200 bg-white py-2 pl-2 pr-5 text-sm font-bold text-ink shadow-xs transition hover:border-cobalt hover:text-cobalt"
            >
              <span className="grid size-9 place-items-center rounded-full bg-blue-50 text-cobalt">
                <PhoneIcon />
              </span>
              {brand.hotline}
            </a>
            <a
              href={brand.zalo}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-full border border-blue-200 bg-white py-2 pl-2 pr-5 text-sm font-bold text-ink shadow-xs transition hover:border-cobalt hover:text-cobalt"
            >
              <span className="grid size-9 place-items-center rounded-full bg-[#0068FF] text-[11px] font-bold text-white">Zalo</span>
              Nhắn Zalo
            </a>
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 60 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-[2rem] border-2 border-blue-200/90 bg-white p-5 shadow-[0_24px_60px_-24px_rgba(37,99,235,0.2)] sm:p-8 lg:col-span-7 lg:p-10"
        >
          <BookingForm idPrefix="section" />
        </motion.div>
      </div>
    </section>
  );
}
