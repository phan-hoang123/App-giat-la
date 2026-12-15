import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useSpring, useTransform } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { PRICE_GROUPS, SCENTS, formatVND } from '../data/content';
import MagneticButton, { ArrowIcon } from './MagneticButton';

const FREE_SHIP = 100000;
const SHIP_FEE = 15000;

function AnimatedPrice({ value, className }) {
  const spring = useSpring(value, { stiffness: 90, damping: 20, mass: 0.6 });
  const text = useTransform(spring, (v) => formatVND(Math.max(0, v)));
  useEffect(() => spring.set(value), [value, spring]);
  return <motion.span className={className}>{text}</motion.span>;
}

function Stepper({ value, onChange, max }) {
  const btn =
    'grid size-10 sm:size-9 place-items-center rounded-full border border-white/20 bg-white/[0.04] text-white/90 transition hover:border-ice hover:bg-white/12 hover:text-white active:scale-92 disabled:opacity-30 disabled:hover:bg-transparent';
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className={btn}
        onClick={() => onChange(Math.max(0, value - 1))}
        disabled={value <= 0}
        aria-label="Giảm"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M5 12h14" />
        </svg>
      </button>
      <span className="relative h-6 w-8 overflow-hidden text-center">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={value}
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -20, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="text-display absolute inset-0 text-lg tabular-nums"
          >
            {value}
          </motion.span>
        </AnimatePresence>
      </span>
      <button
        type="button"
        className={btn}
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label="Tăng"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
    </div>
  );
}

export default function PricingCalculator() {
  const { openBooking, priceGroups: syncedGroups, brand } = useApp();
  const groups = syncedGroups?.length ? syncedGroups : PRICE_GROUPS;

  const [group, setGroup] = useState(() => groups[0]?.id || 'blankets');
  const [qty, setQty] = useState({});
  const [initializedSample, setInitializedSample] = useState(false);
  const [express, setExpress] = useState(false);
  const [scent, setScent] = useState(SCENTS[0].id);

  const allItems = useMemo(
    () =>
      groups.flatMap((g) =>
        g.items.map((it) => ({ ...it, group: g.id, serviceId: g.serviceId }))
      ),
    [groups]
  );

  // Chọn sẵn 2 Chăn to làm mẫu ước tính ban đầu dựa theo danh mục thật từ MySQL
  useEffect(() => {
    if (!initializedSample && allItems.length > 0) {
      const chanTo =
        allItems.find((it) => it.name.toLowerCase().includes('chăn to')) || allItems[0];
      if (chanTo) {
        setQty({ [chanTo.id]: 2 });
      }
      setInitializedSample(true);
    }
  }, [allItems, initializedSample]);

  useEffect(() => {
    if (!groups.some((g) => g.id === group) && groups[0]) {
      setGroup(groups[0].id);
    }
  }, [groups, group]);

  const set = (id, v) => setQty((q) => ({ ...q, [id]: v }));
  const current = groups.find((g) => g.id === group) || groups[0];

  const calc = useMemo(() => {
    const lines = allItems
      .filter((it) => (qty[it.id] || 0) > 0)
      .map((it) => {
        const q = qty[it.id];
        return { ...it, q, amount: q * it.price };
      });
    const subtotal = lines.reduce((s, l) => s + l.amount, 0);
    const expressFee = express ? Math.round(subtotal * 0.2) : 0;
    const ship = subtotal === 0 || subtotal >= FREE_SHIP ? 0 : SHIP_FEE;
    return { lines, subtotal, expressFee, ship, total: subtotal + expressFee + ship };
  }, [allItems, qty, express]);

  const book = () => {
    const services = [...new Set(calc.lines.map((l) => l.serviceId).filter(Boolean))];
    // Chuỗi món đồ khớp chuẩn định dạng Kho Chăn ("2 Chăn to + 1 Đệm 3 mảnh (5 phân)")
    const exactItemsForWarehouse = calc.lines
      .map((l) => `${l.q} ${l.dbName || l.name}`)
      .join(' + ');
    const scentLabel = SCENTS.find((s) => s.id === scent)?.label || '';
    const noteParts = [];
    if (express) noteParts.push('Lấy ngay trong ngày');
    if (scentLabel) noteParts.push(scentLabel);

    openBooking({
      services,
      itemsSummary: exactItemsForWarehouse,
      estimate: calc.total,
      note: noteParts.join(', '),
    });
  };

  return (
    <section
      id="bang-gia"
      className="mesh-ink relative z-10 overflow-clip rounded-t-[2.25rem] py-16 text-white shadow-[0_-40px_80px_-30px_rgba(0,0,0,0.6)] sm:rounded-t-[3.5rem] sm:py-32"
    >
      <div className="grain pointer-events-none absolute inset-0 opacity-50" />
      <div className="container-x relative">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <span className="eyebrow text-ice/70">
              (04) — Bảng giá niêm yết {brand?.name || 'TƯƠI DUYNH'}
            </span>
            <motion.h2
              initial={{ opacity: 0, y: 50 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
              className="text-display mt-5 text-[clamp(2.6rem,7vw,6.5rem)]"
            >
              Minh bạch <span className="font-serif font-medium italic text-ice">từng món.</span>
            </motion.h2>
          </div>
          <p className="max-w-sm text-white/60">
            Đồng bộ trực tiếp với bảng giá tại tiệm {brand?.name || 'Tươi Duynh'}. Chọn loại chăn, đệm hoặc rèm để tính nhẩm chi phí – miễn phí thu gom tận nhà cho đơn từ {formatVND(FREE_SHIP)}.
          </p>
        </div>

        <div className="mt-14 grid gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Cột chọn món */}
          <div className="lg:col-span-7">
            <div
              className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-2 sm:mx-0 sm:px-0"
              role="tablist"
              aria-label="Nhóm dịch vụ"
            >
              {groups.map((g) => {
                const count = g.items.reduce(
                  (s, it) => s + ((qty[it.id] || 0) > 0 ? 1 : 0),
                  0
                );
                return (
                  <button
                    key={g.id}
                    type="button"
                    role="tab"
                    aria-selected={current?.id === g.id}
                    onClick={() => setGroup(g.id)}
                    className={`relative shrink-0 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors ${
                      current?.id === g.id ? 'text-ink' : 'text-white/65 hover:text-white'
                    }`}
                  >
                    {current?.id === g.id && (
                      <motion.span
                        layoutId="price-tab"
                        className="absolute inset-0 rounded-full bg-white"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      />
                    )}
                    <span className="relative flex items-center gap-2">
                      {g.label}
                      {count > 0 && (
                        <span className="grid size-5 place-items-center rounded-full bg-cobalt text-[10px] text-white">
                          {count}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="glass-dark mt-5 overflow-hidden rounded-[2rem]">
              <AnimatePresence mode="wait" initial={false}>
                <motion.ul
                  key={current?.id}
                  initial={{ opacity: 0, x: 30 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -30 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className="divide-y divide-white/10"
                >
                  {(current?.items || []).map((it) => {
                    const v = qty[it.id] || 0;
                    return (
                      <li key={it.id} className="flex flex-col gap-3 p-4 sm:gap-4 sm:p-6">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[15px] font-semibold sm:text-[17px]">{it.name}</p>
                            <p className="mt-0.5 text-xs text-white/55 sm:mt-1 sm:text-sm">
                              <span className="font-semibold text-ice">
                                {formatVND(it.price)}
                              </span>{' '}
                              / {it.unit}
                            </p>
                          </div>
                          {it.kind === 'range' ? (
                            <div className="text-display text-2xl tabular-nums">
                              {v}
                              <span className="ml-1 text-sm font-medium text-white/50">
                                {it.unit}
                              </span>
                            </div>
                          ) : (
                            <Stepper
                              value={v}
                              max={it.max || 20}
                              onChange={(n) => set(it.id, n)}
                            />
                          )}
                        </div>
                        {it.kind === 'range' && (
                          <input
                            type="range"
                            min={0}
                            max={it.max || 40}
                            step={it.step || 1}
                            value={v}
                            onChange={(e) => set(it.id, Number(e.target.value))}
                            className="range w-full"
                            style={{ '--p': `${(v / (it.max || 40)) * 100}%` }}
                            aria-label={it.name}
                          />
                        )}
                      </li>
                    );
                  })}
                </motion.ul>
              </AnimatePresence>
            </div>

            {/* Thanh tóm tắt trực tiếp trên Mobile giúp khách thấy ngay tổng tiền khi bấm + / - */}
            {calc.total > 0 && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-ice/30 bg-cobalt/20 px-4 py-3 lg:hidden">
                <div>
                  <span className="block text-[11px] text-ice/80">
                    Đã chọn {calc.lines.length} loại · Tạm tính
                  </span>
                  <span className="text-display text-xl tabular-nums text-white">
                    {formatVND(calc.total)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={book}
                  className="rounded-full bg-white px-4 py-2.5 text-xs font-extrabold text-ink shadow-md active:scale-95"
                >
                  Đặt lịch gói này →
                </button>
              </div>
            )}

            <div className="mt-5 grid gap-3.5 sm:grid-cols-2 sm:gap-4">
              <button
                type="button"
                onClick={() => setExpress((e) => !e)}
                aria-pressed={express}
                className={`flex items-center justify-between gap-4 rounded-3xl border p-5 text-left transition-colors ${
                  express
                    ? 'border-cobalt bg-cobalt/15'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/25'
                }`}
              >
                <span>
                  <span className="block font-semibold">Cần giặt lấy ngay</span>
                  <span className="text-sm text-white/50">Ưu tiên máy sấy trả gấp (+20%)</span>
                </span>
                <span
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                    express ? 'bg-cobalt' : 'bg-white/15'
                  }`}
                >
                  <motion.span
                    layout
                    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                    className={`absolute top-1 size-5 rounded-full bg-white ${
                      express ? 'right-1' : 'left-1'
                    }`}
                  />
                </span>
              </button>
              <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-5">
                <span className="block font-semibold">Tuỳ chọn nước xả vải</span>
                <div className="mt-3 flex flex-wrap gap-2">
                  {SCENTS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setScent(s.id)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        scent === s.id
                          ? 'bg-ice text-ink'
                          : 'bg-white/5 text-white/65 hover:bg-white/10'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Cột tổng kết */}
          <div className="lg:col-span-5">
            <div className="sticky top-28 overflow-hidden rounded-[2rem] bg-cream p-6 text-ink shadow-[0_40px_100px_-40px_rgba(37,99,235,0.7)] sm:p-8">
              <div className="pointer-events-none absolute -right-20 -top-20 size-60 rounded-full bg-ice/70 blur-3xl" />
              <div className="relative">
                <div className="flex items-center justify-between">
                  <span className="eyebrow text-ink/50">Ước tính đơn giặt</span>
                  <span className="rounded-full bg-ink/5 px-3 py-1 text-xs font-semibold text-ink/60">
                    {calc.lines.length} mặt hàng
                  </span>
                </div>

                <ul className="mt-6 min-h-[120px] space-y-3">
                  <AnimatePresence initial={false}>
                    {calc.lines.length === 0 && (
                      <motion.li
                        key="empty"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="py-6 text-center text-sm text-ink/45"
                      >
                        Chưa chọn món nào – hãy bấm + ở danh sách bên trái nhé.
                      </motion.li>
                    )}
                    {calc.lines.map((l) => (
                      <motion.li
                        key={l.id}
                        layout
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.3 }}
                        className="flex items-baseline justify-between gap-3 overflow-hidden text-[15px]"
                      >
                        <span className="text-ink/75">
                          {l.name}{' '}
                          <span className="text-ink/45">
                            × {l.q} {l.unit}
                          </span>
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums">
                          {formatVND(l.amount)}
                        </span>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>

                <div className="mt-6 space-y-2 border-t border-dashed border-ink/15 pt-5 text-sm">
                  <div className="flex justify-between text-ink/60">
                    <span>Tạm tính</span>
                    <span className="tabular-nums">{formatVND(calc.subtotal)}</span>
                  </div>
                  {express && (
                    <div className="flex justify-between text-ink/60">
                      <span>Ưu tiên lấy ngay (+20%)</span>
                      <span className="tabular-nums">{formatVND(calc.expressFee)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-ink/60">
                    <span>Thu gom & giao trả tận nhà</span>
                    <span
                      className={
                        calc.ship === 0 && calc.subtotal > 0
                          ? 'font-semibold text-cobalt'
                          : 'tabular-nums'
                      }
                    >
                      {calc.ship === 0 && calc.subtotal > 0
                        ? 'Miễn phí'
                        : formatVND(calc.ship)}
                    </span>
                  </div>
                  {calc.subtotal > 0 && calc.subtotal < FREE_SHIP && (
                    <p className="text-xs text-ink/45">
                      Thêm {formatVND(FREE_SHIP - calc.subtotal)} để được miễn phí giao nhận tận nhà.
                    </p>
                  )}
                </div>

                <div className="mt-6 flex items-end justify-between gap-4">
                  <span className="text-sm font-medium text-ink/60">Tổng ước tính</span>
                  <AnimatedPrice
                    value={calc.total}
                    className="text-display text-4xl tabular-nums text-ink sm:text-5xl"
                  />
                </div>

                <MagneticButton
                  size="lg"
                  className="mt-7 w-full"
                  onClick={book}
                  disabled={calc.total === 0}
                  strength={0.15}
                >
                  Đặt lịch giặt các món này <ArrowIcon />
                </MagneticButton>
                <p className="mt-3 text-center text-xs text-ink/45">
                  Thanh toán tiền mặt hoặc quét VietQR khi nhận lại chăn sạch.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
