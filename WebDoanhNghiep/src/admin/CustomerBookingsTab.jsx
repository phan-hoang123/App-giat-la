import { useMemo, useState } from 'react';
import {
  MAX_MONEY_AMOUNT,
  formatDateTimeVN,
  normalizePhone,
  sanitizeTelHref,
  sanitizeZaloHref,
} from '../lib/laundryApi';

export default function CustomerBookingsTab({
  webBookings,
  customers,
  priceList,
  isAdmin,
  statusConfig,
  formatMoney,
  onConfirmWebBooking,
  onChangeOrderStatus,
  onCancelLocalBooking,
  onPrefillCreateOrder,
  onOpenPublicBookingPage,
}) {
  const [subView, setSubView] = useState('BOOKINGS'); // 'BOOKINGS' | 'CUSTOMERS'
  const [bookingFilter, setBookingFilter] = useState('ALL');
  const [bookingSearch, setBookingSearch] = useState('');

  const [customerSegment, setCustomerSegment] = useState('ALL'); // ALL | WEB | VIP | AGENT | RETAIL
  const [locationFilter, setLocationFilter] = useState('ALL');
  const [customerSearch, setCustomerSearch] = useState('');

  const [acceptModal, setAcceptModal] = useState(null);
  const [pickedItems, setPickedItems] = useState({});
  const [acceptForm, setAcceptForm] = useState({
    name: '',
    phone: '',
    address: '',
    customSummary: '',
    note: '',
    total: 0,
  });
  const [submittingAccept, setSubmittingAccept] = useState(false);
  const [acceptError, setAcceptError] = useState('');

  const [selectedCustomer, setSelectedCustomer] = useState(null);

  // --- KPI tổng hợp ---
  const stats = useMemo(() => {
    const pendingBookings = webBookings.filter((b) => b.status === 'WEB_BOOKING').length;
    const activeWebOrders = webBookings.filter(
      (b) => b.status === 'NEED_PICKUP' || b.status === 'PROCESSING'
    ).length;
    const webRevenue = webBookings
      .filter((b) => b.status !== 'CANCELLED')
      .reduce((s, b) => s + (Number(b.rawTotal) || 0), 0);
    const webCustomersCount = customers.filter((c) => c.isWebCustomer).length;
    const vipCount = customers.filter((c) => c.isVip).length;

    return {
      pendingBookings,
      activeWebOrders,
      totalWebBookings: webBookings.length,
      webRevenue,
      totalCustomers: customers.length,
      webCustomersCount,
      vipCount,
    };
  }, [webBookings, customers]);

  // --- Lọc danh sách lịch đặt Web ---
  const filteredBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    return webBookings.filter((b) => {
      if (bookingFilter !== 'ALL' && b.status !== bookingFilter) return false;
      if (!q) return true;
      return (
        String(b.code || '').toLowerCase().includes(q) ||
        String(b.name || '').toLowerCase().includes(q) ||
        String(b.phone || '').toLowerCase().includes(q) ||
        String(b.address || '').toLowerCase().includes(q) ||
        String(b.service || '').toLowerCase().includes(q) ||
        String(b.schedule || '').toLowerCase().includes(q)
      );
    });
  }, [webBookings, bookingFilter, bookingSearch]);

  // --- Danh sách khu vực duy nhất cho CRM ---
  const uniqueLocations = useMemo(() => {
    const locs = new Set();
    customers.forEach((c) => {
      if (c.address) {
        const parts = c.address.split(',');
        const area = parts[parts.length - 1].trim();
        if (area) locs.add(area);
      }
    });
    return Array.from(locs).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [customers]);

  // --- Lọc danh sách khách hàng CRM ---
  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return customers.filter((c) => {
      if (customerSegment === 'WEB' && !c.isWebCustomer) return false;
      if (customerSegment === 'VIP' && !c.isVip) return false;
      if (customerSegment === 'AGENT' && !c.isAgent) return false;
      if (customerSegment === 'RETAIL' && (c.isAgent || c.isWebCustomer)) return false;

      if (locationFilter !== 'ALL') {
        const hasLoc = (c.address || '').toLowerCase().includes(locationFilter.toLowerCase());
        if (!hasLoc) return false;
      }

      if (!q) return true;
      const initials = (c.name || '')
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w[0])
        .join('');
      return (
        (c.name || '').toLowerCase().includes(q) ||
        initials.includes(q.replace(/\s+/g, '')) ||
        (c.phone || '').includes(q) ||
        (c.address || '').toLowerCase().includes(q)
      );
    });
  }, [customers, customerSegment, locationFilter, customerSearch]);

  // --- Mở modal tiếp nhận & chốt đơn từ Lịch đặt Web ---
  const openAcceptBookingModal = (booking) => {
    setPickedItems({});
    setAcceptError('');
    setAcceptForm({
      name: booking.name || '',
      phone: booking.phone || '',
      address: booking.address || '',
      customSummary: booking.service || '',
      note: [booking.schedule ? `Hẹn lấy: ${booking.schedule}` : '', booking.note || '']
        .filter(Boolean)
        .join(' · '),
      total: booking.rawTotal > 0 ? booking.rawTotal : 60000,
    });
    setAcceptModal(booking);
  };

  const updatePickedQty = (itemObj, delta) => {
    setPickedItems((prev) => {
      const nextQty = Math.max(0, (prev[itemObj.name] || 0) + delta);
      const next = { ...prev, [itemObj.name]: nextQty };
      if (nextQty === 0) delete next[itemObj.name];

      // Tự động tính lại tổng tiền & tóm tắt món đồ theo bảng giá kho MySQL
      let computedTotal = 0;
      const parts = [];
      Object.entries(next).forEach(([itemName, qty]) => {
        if (qty > 0) {
          const found = priceList.find((p) => p.name === itemName);
          const unitPrice = found ? parseInt(found.price, 10) || 0 : 0;
          computedTotal += unitPrice * qty;
          parts.push(`${qty} ${itemName}`);
        }
      });

      setAcceptForm((f) => ({
        ...f,
        customSummary: parts.length > 0 ? parts.join(' + ') : acceptModal?.service || f.customSummary,
        total: parts.length > 0 ? computedTotal : f.total,
      }));
      return next;
    });
  };

  const submitAcceptBooking = async (e) => {
    e.preventDefault();
    if (!acceptModal || submittingAccept) return;

    const cleanName = acceptForm.name.trim();
    const cleanPhone = normalizePhone(acceptForm.phone);
    const parsedTotal = parseInt(acceptForm.total, 10) || 0;

    if (cleanName.length < 2 || cleanName.length > 80) {
      setAcceptError('Tên khách hàng phải từ 2 đến 80 ký tự!');
      return;
    }
    if (cleanPhone && !/^0\d{8,10}$/.test(cleanPhone)) {
      setAcceptError('Số điện thoại không đúng định dạng (bắt đầu bằng 0, 9–11 số)!');
      return;
    }
    if (parsedTotal < 1000 || parsedTotal > MAX_MONEY_AMOUNT) {
      setAcceptError(`Thành tiền phải nằm trong khoảng 1.000đ – ${formatMoney(MAX_MONEY_AMOUNT)}!`);
      return;
    }

    setAcceptError('');
    setSubmittingAccept(true);
    try {
      await onConfirmWebBooking(acceptModal, {
        name: cleanName,
        phone: cleanPhone,
        address: acceptForm.address.trim().slice(0, 220),
        serviceSummary: (acceptForm.customSummary.trim() || acceptModal.service).slice(0, 200),
        note: acceptForm.note.trim().slice(0, 300),
        totalAmount: parsedTotal,
      });
      setAcceptModal(null);
    } finally {
      setSubmittingAccept(false);
    }
  };

  const renderStatusPill = (statusKey, synced = true) => {
    const cfg = statusConfig[statusKey] || {
      label: statusKey,
      color: '#475569',
      bg: '#F1F5F9',
      border: '#CBD5E1',
      dot: '#64748B',
    };
    return (
      <div className="inline-flex flex-col items-center gap-1">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold whitespace-nowrap"
          style={{
            backgroundColor: cfg.bg,
            color: cfg.color,
            border: `1px solid ${cfg.border}`,
          }}
        >
          <span className="size-1.5 rounded-full" style={{ backgroundColor: cfg.dot }} />
          {cfg.label}
        </span>
        {!synced && (
          <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200">
            Lưu trình duyệt · Chờ vào Kho
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* 1. DẢI THẺ KPI QUẢN TRỊ KHÁCH HÀNG & ĐẶT LỊCH WEB (2 cột gọn trên điện thoại) */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4 sm:gap-4">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#1E40AF] p-3.5 text-white shadow-lg shadow-blue-600/20 sm:rounded-3xl sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-100 sm:text-xs">
              Lịch Web Mới
            </span>
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white/20 text-xs sm:size-8 sm:text-sm">
              🌐
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5 sm:mt-3 sm:gap-2">
            <span className="text-2xl font-extrabold sm:text-3xl">{stats.pendingBookings}</span>
            <span className="text-[11px] font-semibold text-blue-100 sm:text-xs">chờ lấy</span>
          </div>
          <p className="mt-1.5 text-[11px] text-blue-100/90 sm:mt-2 sm:text-xs">
            Trong kho: <strong>{stats.activeWebOrders}</strong> đơn Web
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm sm:rounded-3xl sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:text-xs">
              Khách Đặt Web
            </span>
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-indigo-50 text-xs text-indigo-600 sm:size-8 sm:text-sm">
              📅
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5 sm:mt-3 sm:gap-2">
            <span className="text-2xl font-extrabold text-slate-900 sm:text-3xl">{stats.webCustomersCount}</span>
            <span className="text-[11px] font-semibold text-slate-500 sm:text-xs">
              ({stats.totalWebBookings} lượt)
            </span>
          </div>
          <p className="mt-1.5 text-[11px] font-semibold text-indigo-600 sm:mt-2 sm:text-xs">
            Form đặt lịch Tươi Duynh
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm sm:rounded-3xl sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:text-xs">
              Hồ Sơ CRM
            </span>
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-emerald-50 text-xs text-emerald-600 sm:size-8 sm:text-sm">
              👥
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5 sm:mt-3 sm:gap-2">
            <span className="text-2xl font-extrabold text-slate-900 sm:text-3xl">{stats.totalCustomers}</span>
            <span className="text-[11px] font-semibold text-slate-500 sm:text-xs">khách</span>
          </div>
          <p className="mt-1.5 text-[11px] font-semibold text-emerald-600 sm:mt-2 sm:text-xs">
            👑 {stats.vipCount} khách VIP
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm sm:rounded-3xl sm:p-5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 sm:text-xs">
              Doanh Thu Web
            </span>
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-orange-50 text-xs text-orange-600 sm:size-8 sm:text-sm">
              💎
            </span>
          </div>
          <div className="mt-2 truncate text-lg font-extrabold text-[#FF5B37] sm:mt-3 sm:text-2xl">
            {formatMoney(stats.webRevenue)}
          </div>
          <p className="mt-1.5 text-[11px] font-semibold text-slate-500 sm:mt-2 sm:text-xs">
            Ước tính & chốt đơn Web
          </p>
        </div>
      </div>

      {/* 2. THANH CHUYỂN CHẾ ĐỘ: ĐIỀU PHỐI LỊCH ĐẶT WEB <-> HỒ SƠ KHÁCH HÀNG CRM */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200/80 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubView('BOOKINGS')}
            className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold transition ${
              subView === 'BOOKINGS'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            📅 Điều Phối Lịch Đặt Từ Web ({webBookings.length})
            {stats.pendingBookings > 0 && (
              <span className="rounded-full bg-[#FF5B37] px-2 py-0.5 text-[11px] font-extrabold text-white">
                {stats.pendingBookings} mới
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubView('CUSTOMERS')}
            className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold transition ${
              subView === 'CUSTOMERS'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            👥 Danh Bạ & Hồ Sơ Khách Hàng CRM ({customers.length})
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenPublicBookingPage}
          className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 transition hover:bg-blue-100"
        >
          🌐 Mở trang Đặt lịch khách hàng ↗
        </button>
      </div>

      {/* =====================================================================
          PHÂN HỆ A: ĐIỀU PHỐI LỊCH ĐẶT TỪ WEB DOANH NGHIỆP
         ===================================================================== */}
      {subView === 'BOOKINGS' && (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="🔍 Tìm mã WEB-..., tên khách, SĐT, quận, khung giờ..."
                value={bookingSearch}
                onChange={(e) => setBookingSearch(e.target.value)}
                className="w-full rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 sm:w-80"
              />

              {[
                { id: 'ALL', label: 'Tất cả lịch Web' },
                { id: 'WEB_BOOKING', label: '⏳ Chờ xác nhận / Lấy đồ' },
                { id: 'NEED_PICKUP', label: '🧺 Đã nhận vào kho' },
                { id: 'PROCESSING', label: '🫧 Đang giặt sấy' },
                { id: 'COMPLETED', label: '✅ Đã trả khách' },
                { id: 'CANCELLED', label: '✕ Đã hủy' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setBookingFilter(st.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    bookingFilter === st.id
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-3">Mã Lịch / Ngày Đặt</th>
                  <th className="py-3 px-3">Khách Hàng & Liên Hệ</th>
                  <th className="py-3 px-3">Khung Giờ & Địa Chỉ Lấy Đồ</th>
                  <th className="py-3 px-3">Dịch Vụ Đặt & Ghi Chú</th>
                  <th className="py-3 px-3 text-right">Ước Tính / Chốt</th>
                  <th className="py-3 px-3 text-center">Trạng Thái</th>
                  <th className="py-3 px-3 text-right">Điều Phối</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {filteredBookings.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-14 text-center text-slate-400">
                      <div className="text-3xl mb-2">📭</div>
                      <div className="font-bold text-slate-600">
                        Chưa có lịch đặt Web nào khớp bộ lọc hiện tại
                      </div>
                      <div className="mt-1 text-xs">
                        Khi khách điền form đặt lịch trên trang giới thiệu doanh nghiệp, thông tin sẽ tự động đổ về đây.
                      </div>
                    </td>
                  </tr>
                )}

                {filteredBookings.map((b) => (
                  <tr key={b.key} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-3 align-top whitespace-nowrap">
                      <div className="font-extrabold text-slate-900">#{b.code}</div>
                      <div className="mt-0.5 text-[11px] font-medium text-slate-500">
                        {formatDateTimeVN(b.rawCreatedAt)}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 align-top">
                      <div className="font-bold text-slate-900">{b.name}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-700">{b.phone || '---'}</span>
                        {sanitizeTelHref(b.phone) && (
                          <a
                            href={sanitizeTelHref(b.phone)}
                            className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100"
                            title="Gọi xác nhận"
                          >
                            📞 Gọi
                          </a>
                        )}
                        {sanitizeZaloHref(selectedCustomer.phone) && (
                          <a
                            href={sanitizeZaloHref(selectedCustomer.phone)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:underline"
                          >
                            · Mở Zalo ↗
                          </a>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 align-top max-w-[240px]">
                      {b.schedule && (
                        <div className="mb-1 inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">
                          ⏰ {b.schedule}
                        </div>
                      )}
                      <div className="text-xs font-medium text-slate-600 leading-relaxed">
                        📍 {b.address || '---'}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 align-top max-w-[280px]">
                      <div className="font-semibold text-slate-800">{b.service}</div>
                      {b.note && (
                        <div className="mt-1.5 rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700">
                          📝 {b.note}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-3 align-top text-right whitespace-nowrap">
                      <div className="font-extrabold text-[#FF5B37]">
                        {b.rawTotal > 0 ? formatMoney(b.rawTotal) : 'Cân tại nơi'}
                      </div>
                      {b.status === 'WEB_BOOKING' && b.rawTotal > 0 && (
                        <div className="text-[10px] font-semibold text-slate-400">Ước tính Web</div>
                      )}
                    </td>

                    <td className="py-3.5 px-3 align-top text-center">
                      {renderStatusPill(b.status, b.syncedToServer)}
                    </td>

                    <td className="py-3.5 px-3 align-top text-right whitespace-nowrap">
                      <div className="flex flex-col items-end gap-1.5">
                        {(b.status === 'WEB_BOOKING' || !b.syncedToServer) && (
                          <>
                            <button
                              type="button"
                              onClick={() => openAcceptBookingModal(b)}
                              className="rounded-full bg-[#2563EB] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm hover:bg-blue-700"
                            >
                              🧺 Tiếp nhận vào Kho
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                b.db_id
                                  ? onChangeOrderStatus(b.db_id, b.code, 'CANCELLED')
                                  : onCancelLocalBooking(b.localId, b.code)
                              }
                              className="rounded-full border border-rose-200 bg-white px-3 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50"
                            >
                              ✕ Hủy lịch
                            </button>
                          </>
                        )}

                        {b.syncedToServer && b.status === 'NEED_PICKUP' && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onChangeOrderStatus(b.db_id, b.code, 'PROCESSING')}
                              className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100" style={{ opacity: isAdmin ? 1 : 0.55 }}
                            >
                              🫧 Giặt sấy
                            </button>
                            <button
                              type="button"
                              onClick={() => onChangeOrderStatus(b.db_id, b.code, 'COMPLETED')}
                              style={{ opacity: isAdmin ? 1 : 0.55 }}
                              className="rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                            >
                              ✔ Trả hàng
                            </button>
                          </div>
                        )}

                        {b.syncedToServer && b.status === 'PROCESSING' && (
                          <button
                            type="button"
                            onClick={() => onChangeOrderStatus(b.db_id, b.code, 'COMPLETED')}
                            style={{ opacity: isAdmin ? 1 : 0.55 }}
                            className="rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            ✔ Trả hàng & Thu tiền
                          </button>
                        )}

                        {b.status === 'COMPLETED' && (
                          <span className="text-xs font-bold text-emerald-600">✓ Đã hoàn tất</span>
                        )}

                        {b.status === 'CANCELLED' && (
                          <span className="text-xs font-bold text-slate-400">Đã hủy</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          PHÂN HỆ B: DANH BẠ & HỒ SƠ KHÁCH HÀNG CRM 360°
         ===================================================================== */}
      {subView === 'CUSTOMERS' && (
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                placeholder="🔍 Tìm tên khách (hoặc viết tắt), SĐT, địa chỉ..."
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                className="w-full rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 sm:w-72"
              />

              {[
                { id: 'ALL', label: 'Tất cả khách' },
                { id: 'WEB', label: '🌐 Khách đặt Web' },
                { id: 'VIP', label: '👑 Khách VIP' },
                { id: 'AGENT', label: '🏢 Đại lý' },
                { id: 'RETAIL', label: '👤 Khách tại quầy' },
              ].map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => setCustomerSegment(seg.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    customerSegment === seg.id
                      ? 'border-[#FF5B37] bg-[#FF5B37] text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {seg.label}
                </button>
              ))}
            </div>

            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 outline-none"
            >
              <option value="ALL">📍 Tất cả khu vực ({uniqueLocations.length})</option>
              {uniqueLocations.map((loc) => (
                <option key={loc} value={loc}>
                  📍 {loc}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-3">Khách Hàng & Phân Hạng</th>
                  <th className="py-3 px-3">Số Điện Thoại</th>
                  <th className="py-3 px-3">Địa Chỉ Giao Nhận</th>
                  <th className="py-3 px-3 text-center">Lịch Đặt Web</th>
                  <th className="py-3 px-3 text-center">Tổng Đơn</th>
                  <th className="py-3 px-3 text-right">Tổng Chi Tiêu</th>
                  <th className="py-3 px-3 text-right">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {filteredCustomers.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      Không tìm thấy khách hàng nào khớp bộ lọc.
                    </td>
                  </tr>
                )}

                {filteredCustomers.map((cus) => (
                  <tr key={cus.key} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`grid size-10 shrink-0 place-items-center rounded-2xl text-sm font-extrabold ${
                            cus.isAgent
                              ? 'bg-amber-100 text-amber-700'
                              : cus.isWebCustomer
                                ? 'bg-blue-100 text-blue-700'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {(cus.name || 'K').charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-extrabold text-slate-900">{cus.name}</div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {cus.isWebCustomer && (
                              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-extrabold text-blue-700 border border-blue-200">
                                🌐 Khách Web
                              </span>
                            )}
                            {cus.isVip && (
                              <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-600 border border-rose-200">
                                👑 VIP
                              </span>
                            )}
                            {cus.isAgent && (
                              <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-700 border border-amber-200">
                                🏢 Đại lý
                              </span>
                            )}
                            {!cus.isWebCustomer && !cus.isVip && !cus.isAgent && (
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                                Khách lẻ
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {cus.phone ? (
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-700">{cus.phone}</span>
                          {sanitizeTelHref(cus.phone) && (
                            <a
                              href={sanitizeTelHref(cus.phone)}
                              className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100"
                            >
                              📞
                            </a>
                          )}
                          {sanitizeZaloHref(cus.phone) && (
                            <a
                              href={sanitizeZaloHref(cus.phone)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700 hover:bg-blue-100"
                            >
                              Zalo
                            </a>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs italic text-slate-400">Chưa lưu SĐT</span>
                      )}
                    </td>

                    <td className="py-3.5 px-3 max-w-[240px]">
                      <div className="truncate text-xs font-medium text-slate-600">
                        {cus.address || '---'}
                      </div>
                      {cus.addresses?.length > 1 && (
                        <div className="mt-0.5 text-[10px] font-bold text-blue-600">
                          +{cus.addresses.length - 1} địa chỉ khác đã lưu
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-3 text-center whitespace-nowrap">
                      {cus.webBookingsCount > 0 ? (
                        <div className="inline-flex items-center gap-1.5">
                          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-extrabold text-blue-700">
                            {cus.webBookingsCount} lần
                          </span>
                          {cus.pendingWebBookings > 0 && (
                            <span className="rounded-full bg-[#FF5B37] px-2 py-0.5 text-[10px] font-extrabold text-white">
                              {cus.pendingWebBookings} chờ lấy
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">0</span>
                      )}
                    </td>

                    <td className="py-3.5 px-3 text-center font-extrabold text-slate-800">
                      {cus.totalOrders} đơn
                    </td>

                    <td className="py-3.5 px-3 text-right font-extrabold text-emerald-600 whitespace-nowrap">
                      {formatMoney(cus.totalSpent)}
                    </td>

                    <td className="py-3.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedCustomer(cus)}
                          className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          Hồ sơ 360°
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrefillCreateOrder(cus)}
                          className="rounded-full bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                        >
                          + Tạo đơn
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: TIẾP NHẬN LỊCH ĐẶT WEB & CHỐT MÓN ĐỒ VÀO KHO GIẶT
         ===================================================================== */}
      {acceptModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setAcceptModal(null)}
        >
          <div
            className="safe-bottom max-h-[92svh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <span className="inline-block rounded-full bg-blue-50 px-3 py-1 text-[11px] font-extrabold text-blue-700">
                  🌐 LỊCH ĐẶT TỪ WEB #{acceptModal.code}
                </span>
                <h3 className="mt-2 text-xl font-extrabold text-slate-900">
                  Tiếp Nhận Đồ & Đưa Vào Kho Giặt Chăn
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Kiểm tra thông tin khách, chọn số lượng chăn/đồ thực tế nhận về để đồng bộ sang Kho & App Mobile.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAcceptModal(null)}
                className="grid size-9 place-items-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            <form onSubmit={submitAcceptBooking} className="mt-5 space-y-4">
              {acceptError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-600">
                  ⚠️ {acceptError}
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Tên khách hàng (*)
                  </label>
                  <input
                    type="text"
                    required
                    value={acceptForm.name}
                    onChange={(e) => setAcceptForm({ ...acceptForm, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Số điện thoại
                  </label>
                  <input
                    type="text"
                    value={acceptForm.phone}
                    onChange={(e) => setAcceptForm({ ...acceptForm, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Địa chỉ lấy & giao đồ (tự động lưu vào Sổ địa chỉ MySQL)
                </label>
                <input
                  type="text"
                  value={acceptForm.address}
                  onChange={(e) => setAcceptForm({ ...acceptForm, address: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-blue-500"
                />
              </div>

              {/* Chọn nhanh sản phẩm thực tế từ bảng giá Kho MySQL */}
              {priceList.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600">
                      Chọn nhanh món đồ thực tế nhận tại nhà khách (tự cộng giá Kho):
                    </span>
                    {Object.keys(pickedItems).length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPickedItems({});
                          setAcceptForm((f) => ({
                            ...f,
                            customSummary: acceptModal.service,
                            total: acceptModal.rawTotal || 60000,
                          }));
                        }}
                        className="text-xs font-bold text-rose-600 hover:underline"
                      >
                        Đặt lại theo Web
                      </button>
                    )}
                  </div>
                  <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
                    {priceList.map((p) => {
                      const q = pickedItems[p.name] || 0;
                      return (
                        <div
                          key={p.id || p.name}
                          className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs transition ${
                            q > 0
                              ? 'border-blue-400 bg-blue-50/80'
                              : 'border-slate-200/80 bg-white'
                          }`}
                        >
                          <div className="pr-2">
                            <div className="font-bold text-slate-800">{p.name}</div>
                            <div className="font-extrabold text-[#FF5B37]">
                              {formatMoney(p.price)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => updatePickedQty(p, -1)}
                              className="grid size-7 place-items-center rounded-lg border border-slate-200 bg-white font-bold text-slate-700 hover:bg-slate-100"
                            >
                              -
                            </button>
                            <span className="w-5 text-center font-extrabold text-slate-900">
                              {q}
                            </span>
                            <button
                              type="button"
                              onClick={() => updatePickedQty(p, 1)}
                              className="grid size-7 place-items-center rounded-lg bg-blue-600 font-bold text-white hover:bg-blue-700"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-[1.6fr_1fr]">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Chi tiết dịch vụ / Món đồ lưu Kho (*)
                  </label>
                  <input
                    type="text"
                    required
                    value={acceptForm.customSummary}
                    onChange={(e) =>
                      setAcceptForm({ ...acceptForm, customSummary: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Thành tiền chốt (VNĐ) (*)
                  </label>
                  <input
                    type="number"
                    min={1000}
                    required
                    value={acceptForm.total}
                    onChange={(e) => setAcceptForm({ ...acceptForm, total: e.target.value })}
                    max={MAX_MONEY_AMOUNT}
                    className="w-full rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-sm font-extrabold text-[#FF5B37] outline-none focus:border-[#FF5B37]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Ghi chú khung giờ hẹn & yêu cầu giặt
                </label>
                <input
                  type="text"
                  value={acceptForm.note}
                  onChange={(e) => setAcceptForm({ ...acceptForm, note: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setAcceptModal(null)}
                  className="rounded-full border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={submittingAccept}
                  className="rounded-full bg-[#2563EB] px-6 py-2.5 text-xs font-extrabold text-white shadow-md shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-60"
                >
                  {submittingAccept
                    ? 'Đang đồng bộ MySQL...'
                    : '🧺 Xác Nhận Đã Lấy Đồ → Đưa Vào Kho Giặt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: HỒ SƠ CHI TIẾT KHÁCH HÀNG CRM 360°
         ===================================================================== */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setSelectedCustomer(null)}
        >
          <div
            className="safe-bottom max-h-[92svh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl sm:rounded-3xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3.5">
                <div className="grid size-14 place-items-center rounded-2xl bg-blue-100 text-xl font-extrabold text-blue-700">
                  {(selectedCustomer.name || 'K').charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xl font-extrabold text-slate-900">
                      {selectedCustomer.name}
                    </h3>
                    {selectedCustomer.isWebCustomer && (
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-extrabold text-blue-700">
                        🌐 Khách Web
                      </span>
                    )}
                    {selectedCustomer.isVip && (
                      <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-600">
                        👑 VIP
                      </span>
                    )}
                    {selectedCustomer.isAgent && (
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-700">
                        🏢 Đại lý
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs font-semibold text-slate-500">
                    <span>📞 {selectedCustomer.phone || 'Chưa có SĐT'}</span>
                    {selectedCustomer.phone && (
                      <a
                        href={`https://zalo.me/${String(selectedCustomer.phone || '').replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline"
                      >
                        · Mở Zalo ↗
                      </a>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="grid size-9 place-items-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-3">
              <div className="rounded-2xl bg-slate-50 p-3.5 text-center">
                <div className="text-[11px] font-bold uppercase text-slate-400">Tổng Số Đơn</div>
                <div className="mt-1 text-xl font-extrabold text-slate-900">
                  {selectedCustomer.totalOrders}
                </div>
              </div>
              <div className="rounded-2xl bg-blue-50/70 p-3.5 text-center">
                <div className="text-[11px] font-bold uppercase text-blue-500">Đặt Qua Web</div>
                <div className="mt-1 text-xl font-extrabold text-blue-700">
                  {selectedCustomer.webBookingsCount} lần
                </div>
              </div>
              <div className="rounded-2xl bg-emerald-50/70 p-3.5 text-center">
                <div className="text-[11px] font-bold uppercase text-emerald-600">
                  Tổng Chi Tiêu
                </div>
                <div className="mt-1 text-xl font-extrabold text-emerald-700">
                  {formatMoney(selectedCustomer.totalSpent)}
                </div>
              </div>
            </div>

            {selectedCustomer.addresses?.length > 0 && (
              <div className="mt-5">
                <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-400">
                  📍 Sổ Địa Chỉ Giao Nhận ({selectedCustomer.addresses.length})
                </div>
                <div className="space-y-1.5">
                  {selectedCustomer.addresses.map((addr, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-slate-200/70 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700"
                    >
                      {addr}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5">
              <div className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-400">
                🧾 Lịch Sử Đặt Lịch Web & Đơn Giặt Chăn ({selectedCustomer.history.length})
              </div>
              <div className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
                {selectedCustomer.history.map((h) => (
                  <div
                    key={h.recordId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-extrabold text-slate-900">#{h.code}</span>
                        {h.meta.isWeb && (
                          <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                            Đặt từ Web
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400">
                          {formatDateTimeVN(h.rawCreatedAt)}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-semibold text-slate-700">
                        {h.meta.service}
                      </div>
                      {h.meta.schedule && (
                        <div className="mt-0.5 text-[11px] font-semibold text-indigo-600">
                          ⏰ Hẹn lấy: {h.meta.schedule}
                        </div>
                      )}
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-extrabold text-[#FF5B37]">
                        {h.rawTotal > 0 ? formatMoney(h.rawTotal) : 'Cân tại nơi'}
                      </div>
                      <div className="mt-1">{renderStatusPill(h.status, h.syncedToServer)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="rounded-full border border-slate-200 px-5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  const cus = selectedCustomer;
                  setSelectedCustomer(null);
                  onPrefillCreateOrder(cus);
                }}
                className="rounded-full bg-slate-900 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-slate-800"
              >
                ✍️ Tạo Đơn Giặt Mới Cho Khách Này
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
