import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { BRAND, formatVND } from '../data/content';
import { formatDateTimeVN, parseOrderMeta, trackCustomerOrders } from '../lib/laundryApi';

const STEPS = [
  { key: 'WEB_BOOKING', label: 'Đã đặt lịch' },
  { key: 'NEED_PICKUP', label: 'Đã nhận vào kho' },
  { key: 'PROCESSING', label: 'Đang giặt sấy' },
  { key: 'COMPLETED', label: 'Đã giao trả' },
];

function statusStepIndex(status) {
  switch ((status || '').toUpperCase()) {
    case 'WEB_BOOKING':
      return 0;
    case 'NEED_PICKUP':
      return 1;
    case 'PROCESSING':
      return 2;
    case 'COMPLETED':
      return 3;
    default:
      return -1;
  }
}

export default function OrderTrackerModal({ open, initialQuery = '', onClose }) {
  const brand = useApp()?.brand || BRAND;
  const [query, setQuery] = useState(initialQuery || '');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (open && initialQuery) {
      setQuery(initialQuery);
      runSearch(initialQuery);
    } else if (open && !initialQuery) {
      setErr('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialQuery]);

  const runSearch = async (rawQ) => {
    const q = String(rawQ ?? query).trim();
    if (q.length < 5) {
      setErr('Vui lòng nhập đầy đủ Số điện thoại (10 số) hoặc Mã lịch hẹn (VD: TD-xxxx, DHxxxxxx)');
      return;
    }
    setErr('');
    setLoading(true);
    try {
      const list = await trackCustomerOrders(q);
      setResults(list);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không thể kết nối máy chủ tra cứu lúc này.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearch(query);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/80 p-0 backdrop-blur-md sm:items-center sm:p-4"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          data-lenis-prevent
        >
          <motion.div
            initial={{ opacity: 0, y: 36 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="mesh-ink safe-bottom relative max-h-[90svh] w-full max-w-xl overflow-y-auto rounded-t-[1.75rem] border border-white/15 p-5 text-white shadow-2xl sm:rounded-[2rem] sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="eyebrow text-ice/70">{brand.name} · Theo dõi đơn giặt</span>
                <h3 className="text-display mt-2 text-2xl sm:text-3xl">
                  Tra cứu <span className="font-serif italic font-medium text-ice">tiến độ đơn</span>
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng"
                className="grid size-10 shrink-0 place-items-center rounded-full border border-white/15 bg-white/10 text-white/80 transition hover:bg-white/20"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 flex gap-2 sm:mt-6 sm:gap-3">
              <input
                type="text"
                maxLength={25}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Nhập đủ 10 số SĐT hoặc mã đơn (TD-..., DH...)"
                className="field min-w-0 flex-1"
                autoFocus
              />
              <button
                type="submit"
                disabled={loading}
                className="shrink-0 rounded-2xl bg-cobalt px-4 py-3.5 text-sm font-bold text-white transition hover:bg-cobalt-2 active:scale-95 disabled:opacity-60 sm:px-6"
              >
                {loading ? 'Tìm...' : 'Tra cứu'}
              </button>
            </form>
            <p className="mt-2 text-[11px] text-white/45">
              🔒 Để bảo vệ quyền riêng tư, họ tên và địa chỉ chi tiết của khách hàng được tự động ẩn một phần.
            </p>

            {err && <p className="mt-2.5 text-xs font-medium text-[#FCA5A5]">{err}</p>}

            <div className="mt-6 space-y-4">
              {results && results.length === 0 && (
                <div className="glass-dark rounded-2xl p-6 text-center text-sm text-white/65">
                  Không tìm thấy lịch hẹn hoặc đơn giặt nào khớp với <strong className="text-white">“{query}”</strong>.
                </div>
              )}

              {results &&
                results.map((item, idx) => {
                  const meta = parseOrderMeta(item.items, item.order_code, item.status);
                  const stepIdx = statusStepIndex(item.status);
                  const isCancelled = (item.status || '').toUpperCase() === 'CANCELLED';

                  return (
                    <div
                      key={item.id || item.order_code || idx}
                      className="glass-dark rounded-3xl p-5 text-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                        <div>
                          <span className="text-xs text-white/50">Mã đơn / Lịch hẹn</span>
                          <div className="text-display text-lg tracking-wide text-ice">
                            #{item.order_code}
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-xs text-white/50">Ước tính / Thành tiền</span>
                          <div className="font-bold text-white">
                            {Number(item.total_amount) > 0
                              ? formatVND(item.total_amount)
                              : 'Xác nhận khi cân đồ'}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 space-y-1.5 text-xs text-white/75">
                        <div>
                          <span className="text-white/45">Khách hàng:</span>{' '}
                          <strong className="text-white">{item.customer_name}</strong> ·{' '}
                          {item.customer_phone}
                        </div>
                        <div>
                          <span className="text-white/45">Dịch vụ:</span>{' '}
                          <strong className="text-white">{meta.service}</strong>
                        </div>
                        {meta.schedule && (
                          <div>
                            <span className="text-white/45">Khung giờ hẹn:</span>{' '}
                            <span className="font-semibold text-ice">{meta.schedule}</span>
                          </div>
                        )}
                        <div>
                          <span className="text-white/45">Địa chỉ:</span> {item.address || '---'}
                        </div>
                        <div>
                          <span className="text-white/45">Thời gian tạo:</span>{' '}
                          {formatDateTimeVN(item.created_at)}
                        </div>
                      </div>

                      {isCancelled ? (
                        <div className="mt-4 rounded-xl border border-rose-400/30 bg-rose-500/15 px-3.5 py-2 text-center text-xs font-semibold text-rose-200">
                          Lịch hẹn này đã được hủy
                        </div>
                      ) : (
                        <div className="mt-5 grid grid-cols-4 gap-2">
                          {STEPS.map((st, sIdx) => {
                            const active = sIdx <= stepIdx;
                            const current = sIdx === stepIdx;
                            return (
                              <div key={st.key} className="text-center">
                                <div
                                  className={`mx-auto h-1.5 w-full rounded-full transition ${
                                    active ? 'bg-ice' : 'bg-white/15'
                                  }`}
                                />
                                <div
                                  className={`mt-2 text-[11px] leading-tight ${
                                    current
                                      ? 'font-bold text-ice'
                                      : active
                                        ? 'font-medium text-white/85'
                                        : 'text-white/35'
                                  }`}
                                >
                                  {st.label}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
