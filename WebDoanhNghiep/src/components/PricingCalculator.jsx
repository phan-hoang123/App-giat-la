import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useSpring, useTransform } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { PRICE_GROUPS, SCENTS, formatVND } from '../data/content';
import MagneticButton, { ArrowIcon } from './MagneticButton';

function AnimatedPrice({ value, className }) {
  const spring = useSpring(value, { stiffness: 90, damping: 20, mass: 0.6 });
  const text = useTransform(spring, (v) => formatVND(Math.max(0, v)));
  useEffect(() => spring.set(value), [value, spring]);
  return <motion.span className={className}>{text}</motion.span>;
}

function Stepper({ value, onChange, max }) {
  const btn =
    'grid size-10 sm:size-9 shrink-0 place-items-center rounded-full border border-slate-300 bg-slate-50 text-ink transition hover:border-cobalt hover:bg-cobalt hover:text-white active:scale-95 disabled:opacity-35 disabled:hover:border-slate-300 disabled:hover:bg-slate-50 disabled:hover:text-ink';
  return (
    <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
      <button
        type="button"
        className={btn}
        onClick={() => onChange(Math.max(0, value - 1))}
        disabled={value <= 0}
        aria-label="Giảm số lượng"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
          <path d="M5 12h14" />
        </svg>
      </button>
      <span className="relative flex h-9 w-9 items-center justify-center overflow-hidden text-center">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={value}
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -16, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className={`flex items-center justify-center font-display text-lg font-extrabold leading-none tabular-nums ${
              value > 0 ? 'text-cobalt' : 'text-ink'
            }`}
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
        aria-label="Tăng số lượng"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
    </div>
  );
}

export default function PricingCalculator() {
  const { openBooking, priceGroups: syncedGroups, brand, setCalcSelection } = useApp();
  const groups = syncedGroups?.length ? syncedGroups : PRICE_GROUPS;

  const [group, setGroup] = useState(() => groups[0]?.id || 'blankets');
  const [qty, setQty] = useState({});
  const [express, setExpress] = useState(false);
  const [scent, setScent] = useState(SCENTS[0].id);

  const allItems = useMemo(
    () =>
      groups.flatMap((g) =>
        g.items.map((it) => ({ ...it, group: g.id, serviceId: g.serviceId }))
      ),
    [groups]
  );

  useEffect(() => {
    if (!groups.some((g) => g.id === group) && groups[0]) {
      setGroup(groups[0].id);
    }
  }, [groups, group]);

  const set = (id, v) => setQty((q) => ({ ...q, [id]: Math.max(0, v) }));
  const resetAll = () => setQty({});
  const current = groups.find((g) => g.id === group) || groups[0];

  // Tính chuẩn 100% theo đơn giá niêm yết từ CSDL MySQL (không tự cộng phí ẩn hay chọn sẵn số lượng)
  const calc = useMemo(() => {
    const lines = allItems
      .filter((it) => (qty[it.id] || 0) > 0)
      .map((it) => {
        const q = qty[it.id];
        return { ...it, q, amount: q * it.price };
      });
    const subtotal = lines.reduce((s, l) => s + l.amount, 0);
    return { lines, subtotal, total: subtotal };
  }, [allItems, qty]);

  // Đồng bộ lựa chọn hiện tại trên thiết bị này lên thẻ Hero
  useEffect(() => {
    setCalcSelection?.({ lines: calc.lines, total: calc.total });
  }, [calc.lines, calc.total, setCalcSelection]);

  const book = () => {
    const services = [...new Set(calc.lines.map((l) => l.serviceId).filter(Boolean))];
    const exactItemsForWarehouse = calc.lines
      .map((l) => `${l.q} ${l.dbName || l.name}`)
      .join(' + ');
    const scentLabel = SCENTS.find((s) => s.id === scent)?.label || '';
    const noteParts = [];
    if (express) noteParts.push('Ưu tiên lấy sớm trong ngày');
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
      className="mesh-ink scroll-mt-24 relative z-10 overflow-clip rounded-t-[2.25rem] border-t border-blue-100/90 py-16 text-ink shadow-[0_-24px_60px_-28px_rgba(37,99,235,0.14)] sm:rounded-t-[3.5rem] sm:py-28"
    >
      <div className="grain pointer-events-none absolute inset-0 opacity-40" />
      <div className="container-x relative">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <span className="eyebrow text-cobalt">
              (04) — Bảng giá niêm yết {brand?.name || 'TƯƠI DUYNH'}
            </span>
            <motion.h2
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
              className="text-display mt-4 text-[clamp(2.4rem,6.6vw,6rem)] text-ink"
            >
              Minh bạch <span className="font-serif font-medium italic text-cobalt">từng món.</span>
            </motion.h2>
          </div>
          <p className="max-w-md text-[15px] leading-relaxed text-slate-600">
            Đồng bộ trực tiếp với bảng giá tại tiệm {brand?.name || 'Tươi Duynh'}. Chọn đúng loại chăn, đệm, rèm hoặc số kg quần áo để tính đúng đơn giá thực tế, không cộng phí ẩn.
          </p>
        </div>

        <div className="mt-10 grid gap-6 sm:mt-14 lg:grid-cols-12 lg:gap-8">
          {/* Cột chọn món */}
          <div className="lg:col-span-7">
            {/* Danh mục sản phẩm căn thẳng hàng, hiển thị đủ 4 nhóm trên cả điện thoại lẫn máy tính */}
            <div
              className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap sm:gap-2.5"
              role="tablist"
              aria-label="Nhóm dịch vụ"
            >
              {groups.map((g) => {
                const isActive = current?.id === g.id;
                const count = g.items.reduce(
                  (s, it) => s + ((qty[it.id] || 0) > 0 ? 1 : 0),
                  0
                );
                return (
                  <button
                    key={g.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setGroup(g.id)}
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-[13px] font-bold transition sm:rounded-full sm:px-5 sm:text-sm ${
                      isActive
                        ? 'border-cobalt bg-cobalt text-white shadow-md shadow-cobalt/20'
                        : 'border-slate-300/90 bg-white text-slate-700 hover:border-cobalt/50 hover:text-cobalt'
                    }`}
                  >
                    <span className="truncate sm:hidden">{g.shortLabel || g.label}</span>
                    <span className="hidden sm:inline">{g.label}</span>
                    {count > 0 && (
                      <span
                        className={`grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-extrabold ${
                          isActive ? 'bg-white text-cobalt' : 'bg-cobalt text-white'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 overflow-hidden rounded-[1.75rem] border border-blue-200/95 bg-white shadow-[0_18px_48px_-22px_rgba(15,23,42,0.12)] sm:mt-5 sm:rounded-[2rem]">
              <AnimatePresence mode="wait" initial={false}>
                <motion.ul
                  key={current?.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                  className="divide-y divide-slate-100"
                >
                  {(current?.items || []).map((it) => {
                    const v = qty[it.id] || 0;
                    return (
                      <li
                        key={it.id}
                        className={`flex flex-col gap-3 px-4 py-4 transition-colors sm:px-6 sm:py-5 ${
                          v > 0 ? 'bg-blue-50/50' : 'bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="text-[15px] font-semibold leading-snug text-ink sm:text-[17px]">
                              {it.name}
                            </p>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500 sm:mt-1 sm:text-sm">
                              <span className="font-bold text-cobalt">
                                {formatVND(it.price)}
                              </span>
                              <span>/ {it.unit}</span>
                              {v > 0 && (
                                <span className="font-semibold text-emerald-700">
                                  · Tạm tính {formatVND(v * it.price)}
                                </span>
                              )}
                            </p>
                          </div>

                          <Stepper
                            value={v}
                            max={it.max || 20}
                            onChange={(n) => set(it.id, n)}
                          />
                        </div>

                        {it.isKg && (
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <span className="text-xs font-medium text-slate-500">Chọn nhanh:</span>
                            {[3, 5, 10, 15].map((presetKg) => (
                              <button
                                key={presetKg}
                                type="button"
                                onClick={() => set(it.id, v === presetKg ? 0 : presetKg)}
                                className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                                  v === presetKg
                                    ? 'border-cobalt bg-cobalt text-white'
                                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-cobalt/40 hover:text-cobalt'
                                }`}
                              >
                                {presetKg} kg
                              </button>
                            ))}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </motion.ul>
              </AnimatePresence>
            </div>

            {/* Thanh tóm tắt trực tiếp trên Mobile khớp 100% đơn giá niêm yết */}
            {calc.total > 0 && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/90 px-4 py-3.5 shadow-sm lg:hidden">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-slate-600">
                      Đã chọn {calc.lines.length} loại · Tạm tính
                    </span>
                    <button
                      type="button"
                      onClick={resetAll}
                      className="text-[11px] font-bold text-rose-600 underline"
                    >
                      Xóa chọn
                    </button>
                  </div>
                  <span className="text-display text-xl tabular-nums text-cobalt">
                    {formatVND(calc.total)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={book}
                  className="shrink-0 rounded-full bg-cobalt px-4 py-2.5 text-xs font-extrabold text-white shadow-md shadow-cobalt/20 active:scale-95"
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
                className={`flex items-center justify-between gap-4 rounded-3xl border p-5 text-left transition ${
                  express
                    ? 'border-cobalt bg-blue-50/80 shadow-sm'
                    : 'border-slate-200/95 bg-white hover:border-cobalt/40'
                }`}
              >
                <span>
                  <span className="block font-semibold text-ink">Cần giặt lấy ngay</span>
                  <span className="text-xs leading-snug text-slate-500 sm:text-sm">
                    Ghi chú ưu tiên xử lý sớm trong ngày (không phụ thu)
                  </span>
                </span>
                <span
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                    express ? 'bg-cobalt' : 'bg-slate-300'
                  }`}
                >
                  <motion.span
                    layout
                    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                    className={`absolute top-1 size-5 rounded-full bg-white shadow ${
                      express ? 'right-1' : 'left-1'
                    }`}
                  />
                </span>
              </button>

              <div className="rounded-3xl border border-slate-200/95 bg-white p-5">
                <span className="block font-semibold text-ink">Tuỳ chọn nước xả vải</span>
                <div className="mt-3 flex flex-wrap gap-2">
                  {SCENTS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setScent(s.id)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                        scent === s.id
                          ? 'border-cobalt bg-cobalt text-white shadow-sm'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-cobalt/40 hover:text-cobalt'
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
            <div className="sticky top-28 overflow-hidden rounded-[2rem] border-2 border-blue-200/95 bg-gradient-to-b from-white via-white to-[#F2F7FF] p-6 text-ink shadow-[0_24px_60px_-24px_rgba(37,99,235,0.2)] sm:p-8">
              <div className="pointer-events-none absolute -right-20 -top-20 size-60 rounded-full bg-blue-100/80 blur-3xl" />
              <div className="relative">
                <div className="flex items-center justify-between gap-2">
                  <span className="eyebrow text-slate-500">Ước tính đơn giặt</span>
                  <div className="flex items-center gap-2">
                    {calc.lines.length > 0 && (
                      <button
                        type="button"
                        onClick={resetAll}
                        className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-100"
                      >
                        Xóa chọn
                      </button>
                    )}
                    <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-cobalt">
                      {calc.lines.length} mặt hàng
                    </span>
                  </div>
                </div>

                <ul className="mt-6 min-h-[120px] space-y-3">
                  <AnimatePresence initial={false}>
                    {calc.lines.length === 0 && (
                      <motion.li
                        key="empty"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center text-sm text-slate-500"
                      >
                        Chưa chọn món nào — bấm nút <strong className="text-ink">+</strong> ở danh sách bên trái để tính đúng chi phí từng món.
                      </motion.li>
                    )}
                    {calc.lines.map((l) => (
                      <motion.li
                        key={l.id}
                        layout
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.25 }}
                        className="flex items-baseline justify-between gap-3 overflow-hidden text-[15px]"
                      >
                        <span className="text-slate-700">
                          {l.name}{' '}
                          <span className="text-slate-500">
                            × {l.q} {l.unit}
                          </span>
                        </span>
                        <span className="shrink-0 font-bold tabular-nums text-ink">
                          {formatVND(l.amount)}
                        </span>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>

                <div className="mt-6 space-y-2 border-t border-dashed border-slate-200 pt-5 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Thành tiền theo giá niêm yết</span>
                    <span className="font-semibold tabular-nums text-ink">{formatVND(calc.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Chế độ giặt</span>
                    <span className="font-semibold text-cobalt">
                      {express ? 'Ưu tiên lấy sớm trong ngày' : 'Giặt riêng tiêu chuẩn'}
                    </span>
                  </div>
                </div>

                <div className="mt-6 flex items-end justify-between gap-4">
                  <span className="text-sm font-semibold text-slate-600">Tổng tạm tính</span>
                  <AnimatedPrice
                    value={calc.total}
                    className="text-display text-4xl tabular-nums text-cobalt sm:text-5xl"
                  />
                </div>

                <MagneticButton
                  size="lg"
                  className="mt-7 w-full"
                  onClick={() => (calc.total > 0 ? book() : openBooking())}
                  strength={0.15}
                >
                  {calc.total > 0 ? 'Đặt lịch giặt các món này' : 'Đặt lịch nhanh (kiểm đồ tại nhà)'}{' '}
                  <ArrowIcon />
                </MagneticButton>
                <p className="mt-3 text-center text-xs text-slate-500">
                  Thanh toán tiền mặt hoặc quét VietQR sau khi kiểm tra đồ sạch.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
