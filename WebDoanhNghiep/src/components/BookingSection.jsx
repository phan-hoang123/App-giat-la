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
      className="relative z-10 overflow-hidden rounded-t-[2.25rem] py-16 text-white shadow-[0_-40px_80px_-30px_rgba(0,0,0,0.6)] sm:rounded-t-[3.5rem] sm:py-32"
      style={{
        background:
          'radial-gradient(50% 40% at 90% 0%, rgba(191,215,255,0.35), transparent 60%), radial-gradient(60% 50% at 0% 100%, rgba(37,99,235,0.45), transparent 60%), linear-gradient(165deg, #1D4ED8 0%, #13246B 40%, #0B132B 80%)',
      }}
    >
      <div className="grain pointer-events-none absolute inset-0 opacity-40" />
      {/* bong bóng trang trí */}
      <div className="bubble animate-float pointer-events-none absolute right-[6%] top-24 hidden size-28 opacity-70 lg:block" style={{ '--dur': '8s' }} />
      <div className="bubble animate-float pointer-events-none absolute bottom-24 left-[4%] hidden size-16 opacity-60 lg:block" style={{ '--dur': '6s', '--delay': '-2s' }} />

      <div className="container-x relative grid gap-12 lg:grid-cols-12 lg:gap-16">
        <div className="lg:col-span-5">
          <span className="eyebrow text-ice/80">(06) — Đặt lịch</span>
          <motion.h2
            initial={{ opacity: 0, y: 50 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
            className="text-display mt-5 text-[clamp(2.6rem,6vw,5.4rem)]"
          >
            Lấy đồ <span className="font-serif font-medium italic text-ice">tận nơi</span>, trả đồ tận tay.
          </motion.h2>
          <p className="mt-5 max-w-md text-white/65">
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
                className="glass-dark flex items-center gap-4 rounded-2xl p-4"
              >
                <span className="text-display grid size-11 shrink-0 place-items-center rounded-full bg-white text-sm text-ink">0{i + 1}</span>
                <div>
                  <p className="font-semibold">{s.t}</p>
                  <p className="text-sm text-white/55">{s.d}</p>
                </div>
              </motion.li>
            ))}
          </ol>

          <div className="mt-10 flex flex-wrap gap-3">
            <a href={`tel:${BRAND.hotlineRaw}`} className="flex items-center gap-3 rounded-full bg-white/10 py-2 pl-2 pr-5 text-sm font-semibold backdrop-blur transition hover:bg-white/20">
              <span className="grid size-9 place-items-center rounded-full bg-white text-cobalt">
                <PhoneIcon />
              </span>
              {BRAND.hotline}
            </a>
            <a
              href={BRAND.zalo}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 rounded-full bg-white/10 py-2 pl-2 pr-5 text-sm font-semibold backdrop-blur transition hover:bg-white/20"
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
          className="glass-dark rounded-[2rem] p-5 sm:p-8 lg:col-span-7 lg:p-10"
        >
          <BookingForm idPrefix="section" />
        </motion.div>
      </div>
    </section>
  );
}
