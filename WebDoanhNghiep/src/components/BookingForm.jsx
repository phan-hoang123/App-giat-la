import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useApp } from '../context/AppContext';
import { BRAND, DISTRICTS, SERVICES, TIME_SLOTS, formatVND } from '../data/content';
import { burst } from '../lib/burst';
import { submitWebBooking } from '../lib/laundryApi';
import MagneticButton, { ArrowIcon } from './MagneticButton';

const pad = (n) => String(n).padStart(2, '0');
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const PHONE_RE = /^(0|\+84)(3|5|7|8|9)\d{8}$/;

function Label({ children, htmlFor }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block text-[13px] font-semibold text-slate-700">
      {children}
    </label>
  );
}
function Err({ msg }) {
  return (
    <AnimatePresence>
      {msg && (
        <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-1.5 text-xs font-medium text-rose-600" role="alert">
          {msg}
        </motion.p>
      )}
    </AnimatePresence>
  );
}

/**
 * Form đặt lịch lấy đồ tận nơi (dùng chung cho section & modal).
 */
export default function BookingForm({ preset, idPrefix = 'bk' }) {
  const { openTracker, brand: ctxBrand, servicesCatalog } = useApp() || {};
  const brand = ctxBrand || BRAND;
  const serviceOptions = servicesCatalog?.length ? servicesCatalog : SERVICES;
  const today = useMemo(() => new Date(), []);
  const [form, setForm] = useState(() => ({
    name: '',
    phone: '',
    services: preset?.services?.length ? preset.services : [],
    date: toISO(today.getHours() >= 17 ? new Date(today.getTime() + 86400000) : today),
    slot: '',
    district: '',
    address: '',
    note: preset?.note || '',
    website_url: '', // Honeypot ẩn chống bot spam tự động
  }));
  const [errors, setErrors] = useState({});
  const [submitErr, setSubmitErr] = useState('');
  const [status, setStatus] = useState('idle'); // idle | loading | done
  const [code, setCode] = useState('');
  const btnRef = useRef(null);

  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const toggleService = (id) => set('services', form.services.includes(id) ? form.services.filter((s) => s !== id) : [...form.services, id]);

  const isToday = form.date === toISO(today);
  const slotDisabled = (s) => isToday && parseInt(s, 10) <= today.getHours() + 1;

  const validate = () => {
    const e = {};
    if (form.name.trim().length < 2) e.name = 'Vui lòng nhập họ tên';
    if (!PHONE_RE.test(form.phone.replace(/[\s.]/g, ''))) e.phone = 'Số điện thoại chưa đúng định dạng';
    if (!form.services.length && !preset?.itemsSummary) e.services = 'Chọn ít nhất 1 dịch vụ';
    if (!form.date) e.date = 'Chọn ngày lấy đồ';
    if (!form.slot) e.slot = 'Chọn khung giờ';
    if (!form.district) e.district = 'Chọn khu vực';
    if (form.address.trim().length < 2) e.address = 'Vui lòng nhập địa chỉ hoặc tên xóm/nhà';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setSubmitErr('');
    if (status === 'loading' || !validate()) return;
    setStatus('loading');

    const selectedServiceTitles = preset?.itemsSummary
      ? [preset.itemsSummary]
      : serviceOptions
          .filter((s) => form.services.includes(s.id))
          .map((s) => s.title);

    try {
      const saved = await submitWebBooking({
        ...form,
        serviceTitles: selectedServiceTitles,
        estimate: preset?.estimate || 0,
      });

      setCode(saved.code);
      const r = btnRef.current?.getBoundingClientRect();
      burst(r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : undefined);
      setStatus('done');
    } catch (err) {
      setSubmitErr(err instanceof Error ? err.message : 'Không thể gửi lịch hẹn lúc này, vui lòng thử lại!');
      setStatus('idle');
    }
  };

  const reset = () => {
    setForm((f) => ({ ...f, slot: '', note: '' }));
    setStatus('idle');
  };

  const fmtDate = (iso) => {
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {status !== 'done' ? (
        <motion.form
          key="form"
          onSubmit={submit}
          noValidate
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, filter: 'blur(8px)' }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="grid gap-5"
        >
          {preset?.estimate > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/90 px-4 py-3 text-sm">
              <div>
                <span className="block text-xs font-medium text-slate-600">Món đã chọn từ bảng giá</span>
                <span className="font-bold text-ink">{preset.itemsSummary || 'Gói ước tính'}</span>
              </div>
              <span className="text-display text-lg text-cobalt">{formatVND(preset.estimate)}</span>
            </div>
          )}

          {/* Trường Honeypot ẩn chống bot spam tự động */}
          <div className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0" aria-hidden="true">
            <label htmlFor={`${idPrefix}-website-url`}>Website</label>
            <input
              id={`${idPrefix}-website-url`}
              type="text"
              name="website_url"
              tabIndex={-1}
              autoComplete="off"
              value={form.website_url}
              onChange={(e) => set('website_url', e.target.value)}
            />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <Label htmlFor={`${idPrefix}-name`}>Họ và tên</Label>
              <input id={`${idPrefix}-name`} className="field" placeholder="Nguyễn Thu Hà" maxLength={80} value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" />
              <Err msg={errors.name} />
            </div>
            <div>
              <Label htmlFor={`${idPrefix}-phone`}>Số điện thoại / Zalo</Label>
              <input
                id={`${idPrefix}-phone`}
                className="field"
                placeholder="09xx xxx xxx"
                inputMode="tel"
                maxLength={15}
                value={form.phone}
                onChange={(e) => set('phone', e.target.value)}
                autoComplete="tel"
              />
              <Err msg={errors.phone} />
            </div>
          </div>

          <div>
            <span className="mb-2 block text-[13px] font-semibold text-slate-700">Dịch vụ cần dùng</span>
            <div className="grid gap-2 sm:flex sm:flex-wrap">
              {serviceOptions.map((s) => {
                const on = form.services.includes(s.id);
                return (
                  <motion.button
                    key={s.id}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => toggleService(s.id)}
                    aria-pressed={on}
                    className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left text-[13px] font-semibold transition-colors sm:rounded-full sm:px-4 ${
                      on
                        ? 'border-cobalt bg-cobalt text-white shadow-sm'
                        : 'border-slate-300 bg-slate-50/85 text-slate-700 hover:border-cobalt/50 hover:bg-blue-50/50 hover:text-cobalt'
                    }`}
                  >
                    <span className={`grid size-4 shrink-0 place-items-center rounded-full border ${on ? 'border-white bg-white text-cobalt' : 'border-slate-400 bg-white'}`}>
                      {on && (
                        <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="3.5">
                          <path d="m5 12 5 5 9-10" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </span>
                    {s.title}
                  </motion.button>
                );
              })}
            </div>
            <Err msg={errors.services} />
          </div>

          <div className="grid gap-5 sm:grid-cols-[1fr_1.4fr]">
            <div>
              <Label htmlFor={`${idPrefix}-date`}>Ngày lấy đồ</Label>
              <input
                id={`${idPrefix}-date`}
                type="date"
                className="field"
                min={toISO(today)}
                value={form.date}
                onChange={(e) => {
                  set('date', e.target.value);
                  set('slot', '');
                }}
              />
              <Err msg={errors.date} />
            </div>
            <div>
              <span className="mb-2 block text-[13px] font-semibold text-slate-700">Khung giờ</span>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                {TIME_SLOTS.map((s) => {
                  const dis = slotDisabled(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      disabled={dis}
                      onClick={() => set('slot', s)}
                      className={`min-h-10 rounded-xl border px-3 py-2.5 text-xs font-semibold tabular-nums transition ${
                        form.slot === s
                          ? 'border-cobalt bg-cobalt text-white shadow-sm'
                          : 'border-slate-300 bg-slate-50/85 text-slate-700 hover:border-cobalt/50 hover:text-cobalt'
                      } disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:border-slate-300 disabled:hover:text-slate-700`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
              <Err msg={errors.slot} />
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-[1fr_1.6fr]">
            <div>
              <Label htmlFor={`${idPrefix}-district`}>Khu vực / Thôn xóm</Label>
              <select id={`${idPrefix}-district`} className="field appearance-none" value={form.district} onChange={(e) => set('district', e.target.value)}>
                <option value="">Chọn khu vực…</option>
                {DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <Err msg={errors.district} />
            </div>
            <div>
              <Label htmlFor={`${idPrefix}-address`}>Địa chỉ / Chi tiết nhận đồ</Label>
              <input
                id={`${idPrefix}-address`}
                className="field"
                placeholder="VD: Gần cổng làng, số nhà, tên hộ…"
                maxLength={220}
                value={form.address}
                onChange={(e) => set('address', e.target.value)}
                autoComplete="street-address"
              />
              <Err msg={errors.address} />
            </div>
          </div>

          <div>
            <Label htmlFor={`${idPrefix}-note`}>Ghi chú (không bắt buộc)</Label>
            <textarea
              id={`${idPrefix}-note`}
              rows={2}
              maxLength={300}
              className="field resize-none"
              placeholder="VD: Có 2 chăn to + 1 đệm 5 phân, lấy ngay hoặc cất cuối vụ lấy…"
              value={form.note}
              onChange={(e) => set('note', e.target.value)}
            />
          </div>

          {submitErr && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700" role="alert">
              {submitErr}
            </p>
          )}

          <div className="flex flex-col items-stretch gap-4 pt-1 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Hoặc gọi / Zalo{' '}
              <a href={`tel:${brand.hotlineRaw}`} className="font-bold text-cobalt underline-offset-4 hover:underline">
                {brand.hotline}
              </a>
            </p>
            <MagneticButton ref={btnRef} type="submit" size="lg" variant="primary" strength={0.25} disabled={status === 'loading'}>
              {status === 'loading' ? (
                <>
                  <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> Đang gửi…
                </>
              ) : (
                <>
                  Xác nhận đặt lịch <ArrowIcon />
                </>
              )}
            </MagneticButton>
          </div>
        </motion.form>
      ) : (
        <motion.div
          key="done"
          initial={{ opacity: 0, scale: 0.92, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col items-center py-6 text-center text-ink"
          role="status"
        >
          <motion.div
            initial={{ scale: 0, rotate: -40 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 14, delay: 0.1 }}
            className="bubble relative grid size-24 place-items-center"
          >
            <svg viewBox="0 0 24 24" className="size-10 text-cobalt" fill="none" stroke="currentColor" strokeWidth="2.6">
              <motion.path
                d="m5 12 5 5 9-10"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.6, delay: 0.35 }}
              />
            </svg>
          </motion.div>
          <h3 className="text-display mt-7 text-3xl text-ink sm:text-4xl">Đặt lịch thành công!</h3>
          <p className="mt-3 max-w-sm text-slate-600">
            Cảm ơn {form.name.split(' ').slice(-1)[0]}. Tiệm {brand.name} sẽ liên hệ xác nhận lịch thu gom sớm nhất.
          </p>
          <div className="mt-7 w-full max-w-sm rounded-3xl border border-blue-200 bg-blue-50/70 p-5 text-left text-sm text-ink">
            <div className="flex justify-between border-b border-blue-200/70 pb-3">
              <span className="text-slate-500">Mã lịch hẹn</span>
              <span className="text-display tracking-wider text-cobalt">{code}</span>
            </div>
            <div className="flex justify-between py-3">
              <span className="text-slate-500">Thời gian lấy</span>
              <span className="font-semibold text-ink">
                {form.slot} · {fmtDate(form.date)}
              </span>
            </div>
            <div className="flex justify-between gap-6 border-t border-blue-200/70 pt-3">
              <span className="shrink-0 text-slate-500">Địa chỉ</span>
              <span className="text-right font-semibold text-ink">
                {form.address}, {form.district}
              </span>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
            {openTracker && (
              <button
                type="button"
                onClick={() => openTracker(code)}
                className="rounded-full border border-cobalt/35 bg-blue-50 px-5 py-2 text-xs font-bold text-cobalt transition hover:bg-cobalt hover:text-white"
              >
                Tra cứu tiến độ đơn #{code}
              </button>
            )}
            <button type="button" onClick={reset} className="text-sm font-semibold text-slate-600 underline-offset-4 hover:text-cobalt hover:underline">
              Đặt thêm một lịch khác
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
