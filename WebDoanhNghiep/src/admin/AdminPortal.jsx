import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MAX_MONEY_AMOUNT,
  aggregateCustomersCRM,
  clearLocalWebBookings,
  generateSecureCode,
  getLocalWebBookings,
  getSyncedBrandConfig,
  mergeWebBookings,
  normalizePhone,
  parseOrderMeta,
  resolveApiBase,
  saveLocalWebBookings,
  saveSyncedBrandConfig,
  saveSyncedPriceList,
  subscribeBookingSync,
} from '../lib/laundryApi';
import CustomerBookingsTab from './CustomerBookingsTab';

const ORDER_PAGE_SIZE = 10;
const EXPENSE_PAGE_SIZE = 8;
const IDLE_SESSION_TIMEOUT_MS = 30 * 60 * 1000; // Tự khóa phiên quản trị sau 30 phút treo máy

function readPortalSessionToken() {
  const sessionTok = sessionStorage.getItem('auth_token');
  if (sessionTok) return sessionTok;
  const legacyTok = localStorage.getItem('auth_token');
  if (legacyTok) {
    sessionStorage.setItem('auth_token', legacyTok);
    localStorage.removeItem('auth_token');
    return legacyTok;
  }
  return '';
}

function readPortalSessionUser() {
  try {
    const sessionRaw = sessionStorage.getItem('auth_user');
    if (sessionRaw) return JSON.parse(sessionRaw);
    const legacyRaw = localStorage.getItem('auth_user');
    if (legacyRaw) {
      sessionStorage.setItem('auth_user', legacyRaw);
      localStorage.removeItem('auth_user');
      return JSON.parse(legacyRaw);
    }
  } catch {
    // Bỏ qua dữ liệu JSON lỗi
  }
  return null;
}

const STATUS_CONFIG = {
  WEB_BOOKING: {
    label: 'Lịch hẹn Web',
    color: '#1D4ED8',
    bg: '#DBEAFE',
    border: '#93C5FD',
    dot: '#2563EB',
  },
  NEED_PICKUP: {
    label: 'Đang giặt',
    color: '#C2410C',
    bg: '#FFF7ED',
    border: '#FED7AA',
    dot: '#F97316',
  },
  PROCESSING: {
    label: 'Đang giặt sấy',
    color: '#6D28D9',
    bg: '#F5F3FF',
    border: '#DDD6FE',
    dot: '#7C3AED',
  },
  COMPLETED: {
    label: 'Đã trả khách',
    color: '#047857',
    bg: '#ECFDF5',
    border: '#A7F3D0',
    dot: '#10B981',
  },
  CANCELLED: {
    label: 'Đã hủy',
    color: '#64748B',
    bg: '#F1F5F9',
    border: '#CBD5E1',
    dot: '#94A3B8',
  },
};

const generateCode = (prefix) => generateSecureCode(prefix, 6);

const formatDate = (dateString) => {
  if (!dateString) return '---';
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return '---';
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

const formatMoney = (amount) =>
  new Intl.NumberFormat('vi-VN').format(Math.round(Number(amount) || 0)) + 'đ';

const mapOrderRow = (o) => ({
  db_id: o.id,
  id: o.order_code,
  name: o.customer_name,
  phone: o.customer_phone || '',
  address: o.address || '',
  items: o.items || '',
  total: formatMoney(o.total_amount),
  rawTotal: Number(o.total_amount) || 0,
  status: o.status || 'NEED_PICKUP',
  date: formatDate(o.created_at),
  rawCreatedAt: o.created_at,
});

const mapTxRow = (t) => ({
  db_id: t.id,
  id: t.trans_code,
  type: t.type,
  amount: Number(t.amount) || 0,
  desc: t.description,
  date: formatDate(t.created_at),
  rawCreatedAt: t.created_at,
});

export default function AdminPortal({ onBackToSite, onOpenBookingOnSite }) {
  const [apiBase, setApiBase] = useState('');
  const [backendMode, setBackendMode] = useState('CLOUD');

  const [authToken, setAuthToken] = useState(readPortalSessionToken);
  const [authUser, setAuthUser] = useState(readPortalSessionUser);

  const [loginForm, setLoginForm] = useState({ phone: '', password: '' });
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [authVerified, setAuthVerified] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const [activeTab, setActiveTab] = useState('DASHBOARD');

  // Dữ liệu từ MySQL + Lịch đặt Web trên trình duyệt
  const [orders, setOrders] = useState([]);
  const [localBookings, setLocalBookings] = useState(() => getLocalWebBookings());
  const [transactions, setTransactions] = useState([]);
  const [priceList, setPriceList] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [inventory, setInventory] = useState([]);

  // Modal chỉnh sửa bảng giá & thông tin thương hiệu Web cho Admin
  const [priceModalOpen, setPriceModalOpen] = useState(false);
  const [editablePrices, setEditablePrices] = useState([]);
  const [newPriceRow, setNewPriceRow] = useState({ name: '', price: '' });

  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const [brandForm, setBrandForm] = useState(() => getSyncedBrandConfig());

  // Phân trang Server
  const [orderPage, setOrderPage] = useState(1);
  const [pagedOrders, setPagedOrders] = useState({
    content: [],
    page: 1,
    totalPages: 1,
    totalItems: 0,
  });

  const [expensePage, setExpensePage] = useState(1);
  const [pagedExpenses, setPagedExpenses] = useState({
    content: [],
    page: 1,
    totalPages: 1,
    totalItems: 0,
  });

  const [showUserMenu, setShowUserMenu] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expenseSearch, setExpenseSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [toastMsg, setToastMsg] = useState('');

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3600);
  }, []);

  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });

  const [newOrder, setNewOrder] = useState({
    name: '',
    phone: '',
    address: '',
    customerType: 'LE',
    serviceName: '',
    qty: 1,
    total: 0,
    note: '',
  });
  const [newExpense, setNewExpense] = useState({ amount: '', desc: '' });
  const [newStaff, setNewStaff] = useState({
    name: '',
    phone: '',
    password: '',
    role: 'STAFF',
  });

  const currentUser = authUser || { name: 'Người dùng', phone: '', role: 'STAFF' };
  const isAdmin = (currentUser.role || 'STAFF').toUpperCase() === 'ADMIN';

  // Dò kết nối Backend (Dev Local vs Production HTTPS)
  useEffect(() => {
    resolveApiBase().then(({ base, mode }) => {
      setApiBase(base);
      setBackendMode(mode);
    });
  }, []);

  useEffect(() => {
    return subscribeBookingSync(() => {
      setLocalBookings(getLocalWebBookings());
    });
  }, []);

  const clearSession = useCallback((msg) => {
    sessionStorage.removeItem('auth_token');
    sessionStorage.removeItem('auth_user');
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    clearLocalWebBookings();
    setAuthToken('');
    setAuthUser(null);
    setAuthVerified(false);
    setOrders([]);
    setLocalBookings([]);
    setTransactions([]);
    setStaffList([]);
    setInventory([]);
    setPagedOrders({ content: [], page: 1, totalPages: 1, totalItems: 0 });
    setPagedExpenses({ content: [], page: 1, totalPages: 1, totalItems: 0 });
    setShowUserMenu(false);
    if (msg) setLoginError(msg);
  }, []);

  const authFetch = useCallback(
    async (url, options = {}) => {
      const headers = {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      };
      const res = await fetch(`${apiBase}${url}`, { ...options, headers });
      if (res.status === 401) {
        clearSession('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại!');
      }
      return res;
    },
    [apiBase, authToken, clearSession]
  );

  const getFormattedDate = (dateStr) => {
    if (!dateStr) return null;
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
  };

  // --- ĐĂNG NHẬP & ĐĂNG XUẤT ---
  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    const phone = normalizePhone(loginForm.phone);
    const password = loginForm.password;

    if (!phone || !password) {
      setLoginError('Vui lòng nhập đầy đủ số điện thoại và mật khẩu!');
      return;
    }
    if (!/^0\d{8,10}$/.test(phone)) {
      setLoginError('Số điện thoại không đúng định dạng (bắt đầu bằng 0, 9–11 số)!');
      return;
    }

    setLoginLoading(true);
    try {
      const { base, mode } = await resolveApiBase();
      setApiBase(base);
      setBackendMode(mode);

      const res = await fetch(`${base}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoginError(data.error || 'Sai số điện thoại hoặc mật khẩu!');
        return;
      }
      const userObj = {
        ...data.user,
        role: (data.user?.role || 'STAFF').toUpperCase(),
      };
      sessionStorage.setItem('auth_token', data.token);
      sessionStorage.setItem('auth_user', JSON.stringify(userObj));
      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth_user');
      setAuthToken(data.token);
      setAuthUser(userObj);
      setAuthVerified(true);
      setLoginForm({ phone: '', password: '' });
      showToast(`👋 Xin chào ${userObj.name} (${userObj.role})!`);
    } catch {
      setLoginError('Không thể kết nối tới máy chủ. Vui lòng thử lại sau!');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await authFetch('/api/logout', { method: 'POST' });
    } catch {
      // Bỏ qua lỗi mạng khi đăng xuất
    }
    clearSession('');
  };

  // --- TẢI DỮ LIỆU TỪ BACKEND JAVA & MYSQL ---
  const loadPagedOrders = useCallback(
    async (page = orderPage, status = statusFilter, q = searchQuery) => {
      if (!authToken) return;
      try {
        const params = new URLSearchParams({
          page: String(page),
          size: String(ORDER_PAGE_SIZE),
          status,
          q: q.trim(),
        });
        const res = await authFetch(`/api/orders?${params.toString()}`);
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.content)) {
          setPagedOrders({
            content: data.content.map(mapOrderRow),
            page: data.page || page,
            totalPages: Math.max(1, data.totalPages || 1),
            totalItems: data.totalItems || 0,
          });
        }
      } catch {
        // Bỏ qua lỗi mạng tạm thời
      }
    },
    [authToken, authFetch, orderPage, statusFilter, searchQuery]
  );

  const loadPagedExpenses = useCallback(
    async (page = expensePage, q = expenseSearch) => {
      if (!authToken) return;
      try {
        const params = new URLSearchParams({
          page: String(page),
          size: String(EXPENSE_PAGE_SIZE),
          type: 'OUT',
          q: q.trim(),
        });
        const res = await authFetch(`/api/transactions?${params.toString()}`);
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.content)) {
          setPagedExpenses({
            content: data.content.map(mapTxRow),
            page: data.page || page,
            totalPages: Math.max(1, data.totalPages || 1),
            totalItems: data.totalItems || 0,
          });
        }
      } catch {
        // Bỏ qua lỗi mạng tạm thời
      }
    },
    [authToken, authFetch, expensePage, expenseSearch]
  );

  const loadData = useCallback(async () => {
    if (!authToken) return;
    setLocalBookings(getLocalWebBookings());
    try {
      const [ordersRes, txRes, pricesRes, staffRes, invRes] = await Promise.all([
        authFetch('/api/orders'),
        authFetch('/api/transactions'),
        authFetch('/api/prices'),
        authFetch('/api/staff'),
        authFetch('/api/inventory'),
      ]);

      // Nếu bất kỳ API nào trả 401 -> authFetch đã tự gọi clearSession()
      if ([ordersRes, txRes, pricesRes, staffRes, invRes].some((r) => r.status === 401)) {
        return;
      }

      if (ordersRes.ok) {
        const data = await ordersRes.json();
        if (Array.isArray(data)) setOrders(data.map(mapOrderRow));
        setAuthVerified(true);
      }
      if (txRes.ok) {
        const data = await txRes.json();
        if (Array.isArray(data)) setTransactions(data.map(mapTxRow));
      }
      if (pricesRes.ok) {
        const data = await pricesRes.json();
        if (Array.isArray(data)) {
          setPriceList(data);
          saveSyncedPriceList(data);
        }
      }
      if (staffRes.ok) {
        const data = await staffRes.json();
        if (Array.isArray(data)) {
          const normalized = data.map((u) => ({
            ...u,
            role: (u.role || 'STAFF').toUpperCase(),
          }));
          setStaffList(normalized);
          // Đối chiếu lại role thật từ DB thay vì tin localStorage
          if (authUser?.id) {
            const me = normalized.find((u) => u.id === authUser.id);
            if (me && me.role !== authUser.role) {
              const synced = { ...authUser, role: me.role, name: me.name };
              sessionStorage.setItem('auth_user', JSON.stringify(synced));
              localStorage.removeItem('auth_user');
              setAuthUser(synced);
            }
          }
        }
      }
      if (invRes.ok) {
        const data = await invRes.json();
        if (Array.isArray(data)) setInventory(data);
      }
    } catch {
      showToast('❌ Không thể tải dữ liệu từ máy chủ.');
    }
  }, [authToken, authFetch, authUser, showToast]);

  useEffect(() => {
    if (!authToken) return;
    loadData();
  }, [authToken, loadData]);

  // Tự động thu hồi & khóa phiên quản trị sau 30 phút không thao tác trên máy dùng chung
  useEffect(() => {
    if (!authToken) return undefined;
    let idleTimer = null;
    const lockIdleSession = () => {
      authFetch('/api/logout', { method: 'POST' }).catch(() => {});
      clearSession('Phiên làm việc đã tự động khóa sau 30 phút không thao tác!');
    };
    const resetTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(lockIdleSession, IDLE_SESSION_TIMEOUT_MS);
    };
    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();
    return () => {
      if (idleTimer) clearTimeout(idleTimer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [authToken, authFetch, clearSession]);

  useEffect(() => {
    if (!authToken) return;
    const t = setTimeout(() => {
      loadPagedOrders(orderPage, statusFilter, searchQuery);
    }, 180);
    return () => clearTimeout(t);
  }, [authToken, orderPage, statusFilter, searchQuery, loadPagedOrders]);

  useEffect(() => {
    if (!authToken) return;
    const t = setTimeout(() => {
      loadPagedExpenses(expensePage, expenseSearch);
    }, 180);
    return () => clearTimeout(t);
  }, [authToken, expensePage, expenseSearch, loadPagedExpenses]);

  const refreshAll = async () => {
    setLocalBookings(getLocalWebBookings());
    await Promise.all([
      loadData(),
      loadPagedOrders(orderPage, statusFilter, searchQuery),
      loadPagedExpenses(expensePage, expenseSearch),
    ]);
    showToast('🔄 Đã đồng bộ dữ liệu mới nhất từ MySQL & Web!');
  };

  // --- TỔNG HỢP DỮ LIỆU KHÁCH HÀNG CRM & LỊCH ĐẶT WEB ---
  const webBookings = useMemo(
    () => mergeWebBookings(orders, localBookings),
    [orders, localBookings]
  );

  const customersCRM = useMemo(
    () => aggregateCustomersCRM(orders, localBookings),
    [orders, localBookings]
  );

  const pendingWebBookingsCount = useMemo(
    () => webBookings.filter((b) => b.status === 'WEB_BOOKING').length,
    [webBookings]
  );

  // --- XỬ LÝ NGHIỆP VỤ ---
  const handleProductOrQtyChange = (field, value) => {
    const updated = { ...newOrder, [field]: value };
    if (field === 'serviceName' || field === 'qty') {
      const selectedItem = priceList.find((p) => p.name === updated.serviceName);
      const price = selectedItem ? parseInt(selectedItem.price, 10) : 0;
      const quantity = parseInt(updated.qty, 10) || 1;
      updated.total = price * quantity;
    }
    setNewOrder(updated);
  };

  const handlePhoneChange = (phoneVal) => {
    setNewOrder((prev) => ({ ...prev, phone: phoneVal }));
    const cleanPhone = normalizePhone(phoneVal);

    if (cleanPhone.length >= 9) {
      authFetch(`/api/addresses?phone=${encodeURIComponent(cleanPhone)}`)
        .then((res) => (res.ok ? res.json() : []))
        .then((data) => {
          if (Array.isArray(data) && data.length > 0) {
            const latest = data[data.length - 1];
            const latestAddr = latest.text || latest.address_text || latest.address || '';
            if (latestAddr) {
              setNewOrder((prev) => ({
                ...prev,
                address: prev.address || latestAddr,
              }));
              showToast(`📍 Đã tự động điền địa chỉ khách quen: ${latestAddr}`);
            }
          }
        })
        .catch(() => {});
    }
  };

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    if (actionBusy) return;

    const cleanName = newOrder.name.trim();
    const cleanPhone = normalizePhone(newOrder.phone);
    const cleanAddress = newOrder.address.trim();
    const qtyNum = parseInt(newOrder.qty, 10) || 0;
    const totalNum = parseInt(newOrder.total, 10) || 0;

    if (!cleanName) return showToast('⚠️ Vui lòng nhập Tên khách hàng!');
    if (cleanPhone && !/^0\d{8,10}$/.test(cleanPhone)) {
      return showToast('⚠️ Số điện thoại khách hàng không hợp lệ!');
    }
    if (!newOrder.serviceName || qtyNum <= 0 || qtyNum > 500) {
      return showToast('⚠️ Vui lòng chọn dịch vụ và nhập số lượng từ 1 đến 500!');
    }
    if (totalNum <= 0 || totalNum > MAX_MONEY_AMOUNT) {
      return showToast(`⚠️ Thành tiền phải từ 1đ đến ${formatMoney(MAX_MONEY_AMOUNT)}!`);
    }

    const typePrefix = newOrder.customerType === 'AGENT' ? '[ĐIỂM THU] ' : '[KHÁCH LẺ] ';
    const notePart = newOrder.note.trim() ? ` - Ghi chú: ${newOrder.note.trim()}` : '';
    const itemsFormatted = `${typePrefix}${qtyNum} ${newOrder.serviceName}${notePart}`;

    const payload = {
      order_code: generateCode('DH'),
      customer_name: cleanName,
      customer_phone: cleanPhone,
      address: cleanAddress,
      items: itemsFormatted,
      total_amount: totalNum,
    };

    setActionBusy(true);
    try {
      const res = await authFetch('/api/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return showToast(`❌ ${data.error || 'Lỗi lưu đơn hàng!'}`);
      }

      if (cleanAddress) {
        authFetch('/api/addresses', {
          method: 'POST',
          body: JSON.stringify({
            phone: cleanPhone || cleanName.slice(0, 20),
            text: cleanAddress,
          }),
        }).catch(() => {});
      }

      showToast('✅ Đã tiếp nhận đơn & lưu địa chỉ khách hàng!');
      setNewOrder({
        name: '',
        phone: '',
        address: '',
        customerType: 'LE',
        serviceName: '',
        qty: 1,
        total: 0,
        note: '',
      });
      setOrderPage(1);
      await Promise.all([loadData(), loadPagedOrders(1, statusFilter, searchQuery)]);
      setActiveTab('WAREHOUSE');
    } catch {
      showToast('❌ Lỗi kết nối khi lưu đơn hàng.');
    } finally {
      setActionBusy(false);
    }
  };

  /**
   * Tiếp nhận Lịch đặt từ Web Doanh Nghiệp -> Chốt số món & đưa vào Kho Giặt (MySQL)
   */
  const handleConfirmWebBooking = async (
    booking,
    { name, phone, address, serviceSummary, note, totalAmount }
  ) => {
    const cleanPhone = normalizePhone(phone);
    const itemsFormatted = `[WEB ĐẶT LỊCH] ${serviceSummary}${note ? ` - Ghi chú: ${note}` : ''}`;

    try {
      if (booking.syncedToServer && booking.db_id) {
        // Trường hợp đơn đã nằm trên MySQL qua /api/public/bookings -> gọi confirm-booking
        const res = await authFetch(`/api/orders/${booking.db_id}/confirm-booking`, {
          method: 'PUT',
          body: JSON.stringify({
            customer_name: name,
            customer_phone: cleanPhone,
            address,
            items: itemsFormatted,
            total_amount: totalAmount,
            newStatus: 'NEED_PICKUP',
          }),
        });

        if (!res.ok) {
          // Fallback nếu server Cloud chưa cập nhật endpoint confirm-booking
          const fb = await authFetch(`/api/orders/${booking.db_id}/status`, {
            method: 'PUT',
            body: JSON.stringify({ newStatus: 'NEED_PICKUP' }),
          });
          if (!fb.ok) {
            const errData = await fb.json().catch(() => ({}));
            showToast(`❌ ${errData.error || 'Không thể tiếp nhận lịch đặt!'}`);
            return;
          }
        }
      } else {
        // Trường hợp lịch hẹn lưu từ trình duyệt (server Cloud cũ chưa mở /api/public/bookings) -> đẩy thẳng vào POST /api/orders
        const res = await authFetch('/api/orders', {
          method: 'POST',
          body: JSON.stringify({
            order_code: booking.code,
            customer_name: name,
            customer_phone: cleanPhone,
            address,
            items: itemsFormatted,
            total_amount: totalAmount,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast(`❌ ${data.error || 'Lỗi đẩy lịch đặt Web vào Kho MySQL!'}`);
          return;
        }
        if (address) {
          authFetch('/api/addresses', {
            method: 'POST',
            body: JSON.stringify({
              phone: cleanPhone || name.slice(0, 20),
              text: address,
            }),
          }).catch(() => {});
        }
      }

      // Cập nhật trạng thái bản ghi trong localStorage để đồng bộ tức thì
      const updatedLocal = getLocalWebBookings().map((item) =>
        item.code === booking.code
          ? {
              ...item,
              syncedToServer: true,
              status: 'NEED_PICKUP',
              estimate: totalAmount,
              items: itemsFormatted,
            }
          : item
      );
      saveLocalWebBookings(updatedLocal);
      setLocalBookings(updatedLocal);

      await Promise.all([loadData(), loadPagedOrders(orderPage, statusFilter, searchQuery)]);
      showToast(`✅ Đã nhận đồ lịch hẹn #${booking.code} vào Kho Giặt Chăn!`);
    } catch {
      showToast('❌ Lỗi kết nối khi tiếp nhận lịch hẹn Web!');
    }
  };

  const handleCancelLocalBooking = (localId, code) => {
    const updated = getLocalWebBookings().map((b) =>
      b.localId === localId || b.code === code ? { ...b, status: 'CANCELLED' } : b
    );
    saveLocalWebBookings(updated);
    setLocalBookings(updated);
    showToast(`🗑️ Đã hủy lịch hẹn #${code}`);
  };

  const handlePrefillCreateOrder = (customer) => {
    setNewOrder((prev) => ({
      ...prev,
      name: customer.name || '',
      phone: customer.phone || '',
      address: customer.address || '',
      customerType: customer.isAgent ? 'AGENT' : 'LE',
    }));
    setActiveTab('CREATE');
    showToast(`✍️ Đã điền sẵn thông tin khách hàng ${customer.name}!`);
  };

  const handleAddTransaction = async (type, amount, desc) => {
    const cleanAmount = parseInt(amount.toString().replace(/\D/g, ''), 10) || 0;
    const payload = {
      trans_code: generateCode(type === 'IN' ? 'THU-' : 'CHI-'),
      type,
      amount: cleanAmount,
      description: desc.trim(),
    };
    const res = await authFetch('/api/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Không thể ghi sổ quỹ!');
    }
    await Promise.all([loadData(), loadPagedExpenses(expensePage, expenseSearch)]);
    return data;
  };

  const changeStatus = async (dbId, orderCode, newStatus) => {
  if (!isAdmin) {
    return showToast(
      '🔒 Tài khoản Nhân viên (STAFF) không có quyền đổi trạng thái quản trị!'
    );
  }
  if (actionBusy) return;

  const existingOrder =
    orders.find((o) => o.db_id === dbId) ||
    pagedOrders.content.find((o) => o.db_id === dbId);

  if (newStatus === 'COMPLETED' && existingOrder?.status === 'COMPLETED') {
    return showToast('ℹ️ Đơn hàng này đã được trả trước đó.');
  }

  setActionBusy(true);
  try {
    const res = await authFetch(`/api/orders/${dbId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ newStatus }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return showToast(`❌ ${data.error || 'Không thể cập nhật trạng thái!'}`);
    }

    // Backend Java moi da tu dong ghi phieu thu nguyen tu trong cung @Transactional (data.transactionRecorded === true)
    // Chi fallback goi POST /api/transactions neu dang ket noi ban Backend Cloud cu chua nang cap
    if (
      newStatus === 'COMPLETED' &&
      !data.transactionRecorded &&
      existingOrder &&
      existingOrder.rawTotal > 0
    ) {
      await handleAddTransaction(
        'IN',
        existingOrder.rawTotal,
        `Thu tiền đơn ${existingOrder.id} - ${existingOrder.name}`
      );
    }

    const updatedLocal = getLocalWebBookings().map((b) =>
      b.code === orderCode ? { ...b, status: newStatus, syncedToServer: true } : b
    );
    saveLocalWebBookings(updatedLocal);
    setLocalBookings(updatedLocal);

    await Promise.all([loadData(), loadPagedOrders(orderPage, statusFilter, searchQuery)]);
    showToast(
      newStatus === 'COMPLETED'
        ? '✅ Đã trả hàng & ghi phiếu thu vào sổ quỹ!'
        : `✅ Đã chuyển đơn #${orderCode} sang trạng thái ${STATUS_CONFIG[newStatus]?.label || newStatus}!`
    );
  } catch (err) {
    showToast(`❌ ${err.message || 'Lỗi cập nhật trạng thái đơn hàng!'}`);
  } finally {
    setActionBusy(false);
  }
};

  const handleCreateExpense = async (e) => {
    e.preventDefault();
    if (actionBusy) return;
    if (!isAdmin) {
      return showToast('🔒 Chỉ Quản lý (ADMIN) mới có quyền ghi phiếu chi tiền!');
    }
    const amountNum = parseInt(String(newExpense.amount).replace(/\D/g, ''), 10) || 0;
    if (amountNum <= 0 || amountNum > MAX_MONEY_AMOUNT || !newExpense.desc.trim()) {
      return showToast(`⚠️ Số tiền chi phải từ 1đ – ${formatMoney(MAX_MONEY_AMOUNT)} và có nội dung chi!`);
    }
    setActionBusy(true);
    try {
      await handleAddTransaction('OUT', amountNum, newExpense.desc);
      setNewExpense({ amount: '', desc: '' });
      setExpensePage(1);
      showToast('💸 Đã ghi nhận khoản chi vào lịch sử chi tiêu!');
    } catch (err) {
      showToast(`❌ ${err.message || 'Lỗi ghi phiếu chi!'}`);
    } finally {
      setActionBusy(false);
    }
  };

  const handleSavePrices = async () => {
    if (actionBusy) return;
    if (!isAdmin) {
      return showToast('🔒 Chỉ Quản lý (ADMIN) mới có quyền cập nhật bảng giá!');
    }
    const valid = editablePrices
      .map((p) => ({ name: String(p.name || '').trim(), price: String(p.price || '').trim() }))
      .filter(
        (p) =>
          p.name &&
          p.name.length <= 100 &&
          Number(p.price) > 0 &&
          Number(p.price) <= MAX_MONEY_AMOUNT
      );

    if (valid.length === 0) {
      return showToast('⚠️ Bảng giá phải có ít nhất 1 dịch vụ hợp lệ!');
    }
    setActionBusy(true);
    try {
      const res = await authFetch('/api/prices', {
        method: 'PUT',
        body: JSON.stringify({ prices: valid }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return showToast(`❌ ${data.error || 'Không thể lưu bảng giá!'}`);
      }
      setPriceModalOpen(false);
      saveSyncedPriceList(valid);
      await loadData();
      showToast('🏷️ Đã cập nhật bảng giá lên MySQL & đồng bộ sang Web Doanh Nghiệp!');
    } catch {
      showToast('❌ Lỗi kết nối khi lưu bảng giá!');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateStaff = async (e) => {
    if (actionBusy) return;
    e.preventDefault();
    if (!isAdmin) {
      return showToast('🔒 Chỉ Quản lý (ADMIN) mới có quyền thêm hoặc sửa nhân sự!');
    }
    const cleanPhone = normalizePhone(newStaff.phone);
    if (!newStaff.name.trim() || !cleanPhone || !newStaff.password) {
      return showToast('⚠️ Vui lòng nhập Tên, SĐT và Mật khẩu cấp cho nhân viên!');
    }
    if (!/^0\d{8,10}$/.test(cleanPhone)) {
      return showToast('⚠️ Số điện thoại nhân viên không hợp lệ!');
    }
    if (newStaff.password.trim().length < 6 || newStaff.password.length > 72) {
      return showToast('⚠️ Mật khẩu nhân viên phải từ 6–72 ký tự!');
    }
    setActionBusy(true);

    try {
      const res = await authFetch('/api/staff', {
        method: 'POST',
        body: JSON.stringify({
          ...newStaff,
          name: newStaff.name.trim(),
          phone: cleanPhone,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error) {
        return showToast(`❌ ${data.error || 'Không thể lưu nhân viên!'}`);
      }
      showToast('✅ Đã lưu thông tin nhân sự thành công!');
      setNewStaff({ name: '', phone: '', password: '', role: 'STAFF' });
      await loadData();
    } catch {
      showToast('❌ Không thể lưu nhân viên.');
    }
  };

  const handleToggleStaff = async (id) => {
    if (!isAdmin) {
      return showToast('🔒 Tài khoản Nhân viên không có quyền thay đổi phân quyền!');
    }
    try {
      const res = await authFetch(`/api/staff/${id}/toggle`, { method: 'PUT' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return showToast(`❌ ${data.error || 'Lỗi cập nhật quyền nhân sự!'}`);
      }
      showToast('🔄 Đã chuyển đổi quyền ADMIN ⇄ STAFF trong MySQL!');
      await loadData();
    } catch {
      showToast('❌ Lỗi cập nhật quyền nhân sự.');
    }
  };

  const handleConsumeInventory = async (id) => {
    if (!isAdmin) {
      return showToast('🔒 Chỉ Quản lý (ADMIN) mới được trừ kho vật tư!');
    }
    try {
      const res = await authFetch(`/api/inventory/${id}/consume`, { method: 'PUT' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return showToast(`❌ ${data.error || 'Không thể trừ kho!'}`);
      showToast('📉 Đã trừ 1 đơn vị vật tư tồn kho!');
      await loadData();
    } catch {
      showToast('❌ Lỗi cập nhật kho vật tư.');
    }
  };

  const handleRestockInventory = async (item) => {
    if (actionBusy) return;
    if (!isAdmin) {
      return showToast('🔒 Chỉ Quản lý (ADMIN) mới được nhập thêm vật tư!');
    }
    const defaultCost = item.name.toLowerCase().includes('omo')
      ? '750000'
      : item.name.toLowerCase().includes('comfort')
        ? '450000'
        : '150000';

    const costInput = window.prompt(
      `Nhập tổng số tiền chi để mua thêm +5 ${item.unit || 'đơn vị'} "${item.name}" (VNĐ):`,
      defaultCost
    );
    if (costInput === null) return;
    const costAmount = parseInt(costInput.toString().replace(/\D/g, ''), 10) || 0;
    if (costAmount > MAX_MONEY_AMOUNT) {
      return showToast(`⚠️ Số tiền chi không được vượt quá ${formatMoney(MAX_MONEY_AMOUNT)}!`);
    }

    setActionBusy(true);
    try {
      const res = await authFetch(`/api/inventory/${item.id}/restock`, {
        method: 'PUT',
        body: JSON.stringify({ added_amount: 5 }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return showToast(`❌ ${data.error || 'Lỗi nhập kho!'}`);

      if (costAmount > 0) {
        await handleAddTransaction(
          'OUT',
          costAmount,
          `Nhập kho +5 ${item.unit || ''} ${item.name}`.trim()
        );
        showToast(`📦 Đã nhập +5 ${item.name} & trừ ${formatMoney(costAmount)} vào sổ chi!`);
      } else {
        showToast(`📦 Đã nhập thêm +5 đơn vị ${item.name} vào kho!`);
        await loadData();
      }
    } catch (err) {
      showToast(`❌ ${err.message || 'Lỗi nhập kho vật tư!'}`);
    } finally {
      setActionBusy(false);
    }
  };

  const renderStatusBadge = (statusKey) => {
    const cfg = STATUS_CONFIG[statusKey] || {
      label: statusKey,
      color: '#475569',
      bg: '#F1F5F9',
      border: '#E2E8F0',
      dot: '#64748B',
    };
    return (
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
    );
  };

  // =========================================================================
  // MÀN HÌNH ĐĂNG NHẬP QUẢN TRỊ (/admin)
  // =========================================================================
  if (!authToken) {
    return (
      <div className="admin-shell fixed inset-0 z-50 flex items-center justify-center bg-[#0B132B] p-4 font-sans text-slate-900 overflow-y-auto">
        <div className="pointer-events-none absolute inset-0 opacity-60 mesh-ink" />
        <div className="relative w-full max-w-md rounded-[2rem] border border-white/15 bg-white p-8 shadow-2xl">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onBackToSite}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-200"
            >
              ← Trang giới thiệu Tươi Duynh
            </button>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-extrabold text-emerald-700">
              ● {import.meta.env.DEV && backendMode === 'LOCAL' ? 'Dev Local' : 'Hệ thống trực tuyến'}
            </span>
          </div>

          <div className="mt-6 text-center">
            <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#0B132B] text-2xl text-white shadow-lg shadow-blue-600/25">
              🫧
            </div>
            <h1 className="mt-4 font-display text-2xl font-extrabold text-slate-900">
              Quản Trị Giặt Chăn & Lịch Web
            </h1>
            <p className="mt-1.5 text-xs font-medium text-slate-500">
              Đồng bộ trực tiếp với Web Doanh Nghiệp Tươi Duynh & App Mobile Giặt Chăn
            </p>
          </div>

          {loginError && (
            <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-600">
              ⚠️ {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600">
                Số điện thoại đăng nhập
              </label>
              <input
                type="text"
                autoFocus
                maxLength={15}
                autoComplete="username"
                placeholder="Nhập số điện thoại nhân sự..."
                value={loginForm.phone}
                onChange={(e) => setLoginForm({ ...loginForm, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-blue-600 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600">
                Mật khẩu nội bộ
              </label>
              <input
                type="password"
                maxLength={72}
                autoComplete="current-password"
                placeholder="Nhập mật khẩu..."
                value={loginForm.password}
                onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-blue-600 focus:bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full rounded-full bg-[#FF5B37] py-3.5 text-sm font-extrabold text-white shadow-lg shadow-orange-500/25 transition hover:bg-[#e84d2a] disabled:opacity-60"
            >
              {loginLoading ? 'Đang đăng nhập...' : 'ĐĂNG NHẬP HỆ THỐNG QUẢN LÝ'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!authVerified) {
    return (
      <div className="admin-shell fixed inset-0 z-50 flex items-center justify-center bg-[#0B132B] p-4 font-sans text-white">
        <div className="rounded-3xl border border-white/15 bg-white/10 px-8 py-6 text-center backdrop-blur-md">
          <div className="text-sm font-extrabold">Đang xác thực phiên làm việc...</div>
          <p className="mt-1 text-xs text-slate-300">Vui lòng chờ trong giây lát</p>
        </div>
      </div>
    );
  }

  // =========================================================================
  // CHỈ SỐ TỔNG QUAN DASHBOARD
  // =========================================================================
  const todayFormattedDate = getFormattedDate(selectedDate);
  const filteredTransactions = transactions.filter((t) => t.date === todayFormattedDate);

  const totalInToday = filteredTransactions
    .filter((t) => t.type === 'IN')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalOutToday = filteredTransactions
    .filter((t) => t.type === 'OUT')
    .reduce((sum, t) => sum + t.amount, 0);
  const profitToday = totalInToday - totalOutToday;

  const totalBalanceAllTime = transactions.reduce(
    (acc, t) => (t.type === 'IN' ? acc + t.amount : acc - t.amount),
    0
  );
  const totalExpenseCount = transactions.filter((t) => t.type === 'OUT').length;
  const totalExpenseAllTime = transactions
    .filter((t) => t.type === 'OUT')
    .reduce((sum, t) => sum + t.amount, 0);

  const pendingOrders = orders.filter(
    (o) => o.status !== 'COMPLETED' && o.status !== 'CANCELLED'
  ).length;
  const completedOrders = orders.filter((o) => o.status === 'COMPLETED').length;

  const topCustomers = [...customersCRM]
    .sort((a, b) => b.totalSpent - a.totalSpent)
    .slice(0, 3);
  const realCustomerAddresses = customersCRM.filter((c) => c.address);

  const last7Days = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return {
      displayStr: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
      filterDate: getFormattedDate(
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      ),
    };
  });

  const chartData = last7Days.map((day) => {
    const dayIn = transactions
      .filter((t) => t.date === day.filterDate && t.type === 'IN')
      .reduce((sum, t) => sum + t.amount, 0);
    const dayOut = transactions
      .filter((t) => t.date === day.filterDate && t.type === 'OUT')
      .reduce((sum, t) => sum + t.amount, 0);
    return { label: day.displayStr, income: dayIn, expense: dayOut };
  });
  const maxChartValue = Math.max(
    ...chartData.map((d) => Math.max(d.income, d.expense)),
    500000
  );

  const recentOrdersForDashboard = [...orders]
    .filter(
      (o) =>
        o.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        o.phone.includes(searchQuery) ||
        o.address.toLowerCase().includes(searchQuery.toLowerCase()) ||
        o.id.toLowerCase().includes(searchQuery.toLowerCase())
    )
    .sort((a, b) => {
      if (a.status === 'WEB_BOOKING' && b.status !== 'WEB_BOOKING') return -1;
      if (a.status !== 'WEB_BOOKING' && b.status === 'WEB_BOOKING') return 1;
      if (a.status !== 'COMPLETED' && b.status === 'COMPLETED') return -1;
      if (a.status === 'COMPLETED' && b.status !== 'COMPLETED') return 1;
      return new Date(b.rawCreatedAt).getTime() - new Date(a.rawCreatedAt).getTime();
    });

  const NAV_TABS = [
    { id: 'DASHBOARD', label: 'Overview', icon: '📊' },
    {
      id: 'CUSTOMERS_WEB',
      label: 'Khách & Lịch Web',
      icon: '🌐',
      badge: pendingWebBookingsCount,
    },
    { id: 'WAREHOUSE', label: 'Kho & Đơn Hàng', icon: '🧺' },
    { id: 'CREATE', label: 'Quầy Tiếp Nhận', icon: '✍️' },
    { id: 'EXPENSE', label: 'Chi Tiêu & Vật Tư', icon: '💸' },
    { id: 'STAFF', label: 'Nhân Sự', icon: '👥' },
  ];

  return (
    <div className="admin-shell fixed inset-0 z-50 flex bg-[#ECEEF4] p-0 font-sans text-[#141619] sm:p-3.5">
      {toastMsg && (
        <div className="fixed inset-x-4 top-4 z-[9999] rounded-2xl bg-slate-900 px-4 py-3 text-center text-xs font-extrabold text-white shadow-xl sm:inset-x-auto sm:right-6 sm:top-6 sm:rounded-full sm:px-5">
          {toastMsg}
        </div>
      )}

      <div className="flex h-full w-full overflow-hidden rounded-none border-0 border-white bg-[#F7F8FA] shadow-xl sm:rounded-[1.75rem] sm:border">
        {/* === THANH RAIL BÊN TRÁI === */}
        <aside className="hidden w-[74px] shrink-0 flex-col items-center justify-between border-r border-slate-200/80 bg-white py-5 md:flex">
          <button
            type="button"
            onClick={onBackToSite}
            title="Quay về Web Giới Thiệu Tươi Duynh"
            className="grid size-11 place-items-center rounded-2xl bg-[#0B132B] text-xs font-extrabold text-white shadow-md transition hover:scale-105"
          >
            TD
          </button>

          <div className="flex flex-col gap-3">
            {NAV_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                title={t.label}
                className={`relative grid size-11 place-items-center rounded-full text-[17px] transition ${
                  activeTab === t.id
                    ? 'bg-slate-900 text-white shadow-md'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {t.icon}
                {t.badge > 0 && (
                  <span className="absolute -right-1 -top-1 grid min-w-5 h-5 place-items-center rounded-full bg-[#FF5B37] px-1 text-[10px] font-extrabold text-white">
                    {t.badge}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={refreshAll}
              title="Đồng bộ lại dữ liệu MySQL & Web"
              className="grid size-10 place-items-center rounded-full text-base hover:bg-slate-100"
            >
              🔄
            </button>
            <button
              type="button"
              onClick={onBackToSite}
              title="Về trang Web Doanh Nghiệp"
              className="grid size-10 place-items-center rounded-full text-base hover:bg-slate-100"
            >
              🌐
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Đăng xuất"
              className="grid size-10 place-items-center rounded-full text-base hover:bg-rose-50"
            >
              🚪
            </button>
          </div>
        </aside>

        {/* === KHU VỰC CHÍNH === */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* TOP BAR */}
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-4 py-3 sm:px-7">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onBackToSite}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-extrabold text-slate-700 transition hover:bg-slate-100"
              >
                ← Web Doanh Nghiệp
              </button>
              <span className="rounded-full bg-[#FF5B37] px-2.5 py-1 text-[11px] font-extrabold text-white">
                ERP
              </span>
              <span className="hidden text-sm font-extrabold text-slate-900 xl:inline">
                Quản Lý Giặt Chăn & Khách Hàng
              </span>
            </div>

            {/* PILL NAV (Ẩn trên điện thoại vì đã có thanh Tab đáy chuyên dụng) */}
            <nav className="no-scrollbar hidden max-w-full items-center gap-1 overflow-x-auto rounded-full bg-slate-100 p-1 md:flex">
              {NAV_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-extrabold whitespace-nowrap transition ${
                    activeTab === tab.id
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.badge > 0 && (
                    <span className="rounded-full bg-[#FF5B37] px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-white">
                      {tab.badge}
                    </span>
                  )}
                </button>
              ))}
            </nav>

            {/* TÀI KHOẢN & NGÀY */}
            <div className="flex items-center gap-2.5">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="hidden rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 sm:block"
              />

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowUserMenu((m) => !m)}
                  className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1.5 pr-3.5 text-left transition hover:bg-slate-100"
                >
                  <div
                    className={`grid size-8 place-items-center rounded-full text-xs font-extrabold text-white ${
                      isAdmin ? 'bg-slate-900' : 'bg-blue-600'
                    }`}
                  >
                    {(currentUser.name || 'U').charAt(0).toUpperCase()}
                  </div>
                  <div className="hidden sm:block">
                    <div className="text-xs font-extrabold text-slate-900">
                      {currentUser.name} ▾
                    </div>
                    <div
                      className={`text-[10px] font-bold ${
                        isAdmin ? 'text-emerald-600' : 'text-orange-600'
                      }`}
                    >
                      {isAdmin ? '👑 Quản lý (Admin)' : '🔒 Nhân viên (Staff)'}
                    </div>
                  </div>
                </button>

                {showUserMenu && (
                  <div className="absolute right-0 top-12 z-50 w-64 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
                    <div className="border-b border-slate-100 pb-2 text-[11px] font-bold uppercase text-slate-400">
                      Phiên làm việc
                    </div>
                    <div className="py-2.5">
                      <div className="text-sm font-extrabold text-slate-900">
                        {currentUser.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        SĐT: {currentUser.phone} • Quyền: {currentUser.role}
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={onBackToSite}
                        className="w-full rounded-full border border-slate-200 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        🌐 Về trang giới thiệu Tươi Duynh
                      </button>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full rounded-full bg-rose-600 py-2 text-xs font-bold text-white hover:bg-rose-700"
                      >
                        🚪 Đăng xuất tài khoản
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* NỘI DUNG CUỘN */}
          <div className="flex-1 overflow-y-auto p-3.5 pb-24 sm:p-7 md:pb-7">
            {/* BANNER THÔNG BÁO KHI CÓ KHÁCH ĐẶT LỊCH MỚI TRÊN WEB DOANH NGHIỆP */}
            {pendingWebBookingsCount > 0 && activeTab !== 'CUSTOMERS_WEB' && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50 via-indigo-50 to-white px-5 py-3.5 shadow-xs">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-full bg-blue-600 text-sm text-white">
                    🔔
                  </span>
                  <div>
                    <div className="text-sm font-extrabold text-slate-900">
                      Có {pendingWebBookingsCount} khách hàng vừa đặt lịch lấy đồ trên Web Doanh Nghiệp!
                    </div>
                    <div className="text-xs text-slate-600">
                      Kiểm tra khung giờ hẹn, gọi xác nhận và tiếp nhận chăn/đồ vào kho giặt.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('CUSTOMERS_WEB')}
                  className="rounded-full bg-[#2563EB] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-blue-700"
                >
                  Xử lý lịch đặt ngay ➔
                </button>
              </div>
            )}

            {/* HEADER LỜI CHÀO */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
                  Xin chào, {currentUser.name} 👋
                </h1>
                <p className="mt-0.5 text-xs font-medium text-slate-500">
                  Vai trò:{' '}
                  <strong className={isAdmin ? 'text-emerald-600' : 'text-orange-600'}>
                    {isAdmin ? 'Quản lý toàn quyền (ADMIN)' : 'Nhân viên tiếp nhận (STAFF)'}
                  </strong>{' '}
                  • Tổng khách CRM: <strong>{customersCRM.length}</strong>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('CUSTOMERS_WEB')}
                  className="rounded-full border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-extrabold text-blue-700 hover:bg-blue-100"
                >
                  🌐 Khách & Lịch Web ({webBookings.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('CREATE')}
                  className="rounded-full bg-slate-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-800"
                >
                  + Tiếp Nhận Tại Quầy
                </button>
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditablePrices(priceList.map((p) => ({ ...p })));
                        setPriceModalOpen(true);
                      }}
                      className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      🏷️ Sửa Bảng Giá ({priceList.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBrandForm(getSyncedBrandConfig());
                        setBrandModalOpen(true);
                      }}
                      className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      🏪 Thương Hiệu Web
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* ==============================================================
                TAB 1: OVERVIEW (BENTO GRID)
               ============================================================== */}
            {activeTab === 'DASHBOARD' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                  {/* Cột Quỹ & Top khách */}
                  <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 xl:col-span-5">
                    <div>
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="text-xs font-semibold text-slate-500">
                            Tổng Quỹ Tiền Mặt (Lũy kế)
                          </span>
                          <h2 className="mt-1.5 text-3xl font-extrabold tracking-tight text-slate-900">
                            {formatMoney(totalBalanceAllTime)}
                          </h2>
                        </div>
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-bold">
                          VNĐ
                        </span>
                      </div>

                      <div className="mt-4 flex gap-2.5">
                        <button
                          type="button"
                          onClick={() => setActiveTab('CREATE')}
                          className="flex-1 rounded-full bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
                        >
                          ↗ Tiếp nhận đơn
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('EXPENSE')}
                          className="flex-1 rounded-full border border-slate-200 bg-slate-50 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                        >
                          💸 Ghi sổ chi ({totalExpenseCount})
                        </button>
                      </div>
                    </div>

                    <div className="mt-6">
                      <div className="mb-2.5 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-500">
                          👑 Top Khách Hàng Thân Thiết
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveTab('CUSTOMERS_WEB')}
                          className="text-xs font-bold text-blue-600 hover:underline"
                        >
                          Mở CRM ➔
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        {topCustomers.length === 0 && (
                          <div className="col-span-3 text-xs text-slate-400">
                            Chưa có dữ liệu khách hàng
                          </div>
                        )}
                        {topCustomers.map((c, i) => (
                          <div
                            key={c.key}
                            className="rounded-2xl border border-slate-100 bg-slate-50 p-3"
                          >
                            <div className="truncate text-[11px] font-bold text-slate-500">
                              #{i + 1} {c.name}
                            </div>
                            <div className="mt-1 text-sm font-extrabold text-slate-900">
                              {formatMoney(c.totalSpent)}
                            </div>
                            <div className="mt-0.5 text-[10px] font-bold text-emerald-600">
                              {c.phone || (c.isAgent ? 'Đại lý' : 'Khách lẻ')}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 4 thẻ KPI Ngày */}
                  <div className="grid grid-cols-2 gap-4 xl:col-span-3">
                    <div className="flex flex-col justify-between rounded-3xl bg-gradient-to-br from-[#FF5B37] to-[#FF784E] p-5 text-white shadow-lg shadow-orange-500/20">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-white/90">Doanh Thu Ngày</span>
                        <span className="grid size-7 place-items-center rounded-full bg-white/20 text-xs">
                          ↗
                        </span>
                      </div>
                      <h3 className="mt-3 text-xl font-extrabold">{formatMoney(totalInToday)}</h3>
                      <div className="mt-2 text-[11px] text-white/85">📅 {todayFormattedDate}</div>
                    </div>

                    <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500">Chi Phí Ngày</span>
                        <span className="grid size-7 place-items-center rounded-full bg-slate-100 text-xs">
                          ↘
                        </span>
                      </div>
                      <h3 className="mt-3 text-xl font-extrabold text-slate-900">
                        {formatMoney(totalOutToday)}
                      </h3>
                      <div className="mt-2 text-[11px] font-semibold text-rose-500">
                        Vận hành & vật tư
                      </div>
                    </div>

                    <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500">Lợi Nhuận Ngày</span>
                        <span className="grid size-7 place-items-center rounded-full bg-slate-100 text-xs">
                          💎
                        </span>
                      </div>
                      <h3
                        className={`mt-3 text-xl font-extrabold ${
                          profitToday >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatMoney(profitToday)}
                      </h3>
                      <div className="mt-2 text-[11px] font-semibold text-emerald-600">
                        Thu - Chi thực tế
                      </div>
                    </div>

                    <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500">Đơn Đang Xử Lý</span>
                        <span className="grid size-7 place-items-center rounded-full bg-slate-100 text-xs">
                          🧺
                        </span>
                      </div>
                      <h3 className="mt-3 text-xl font-extrabold text-slate-900">
                        {pendingOrders}{' '}
                        <span className="text-xs font-semibold text-slate-400">đơn</span>
                      </h3>
                      <div className="mt-2 text-[11px] font-semibold text-blue-600">
                        Đã trả: {completedOrders} đơn
                      </div>
                    </div>
                  </div>

                  {/* Biểu đồ 7 ngày */}
                  <div className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 xl:col-span-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-extrabold text-slate-900">
                          Biểu Đồ Thu & Chi
                        </div>
                        <div className="text-[11px] text-slate-500">7 ngày gần nhất</div>
                      </div>
                      <div className="flex gap-3 text-[11px] font-bold">
                        <span className="text-[#FF5B37]">● Thu</span>
                        <span className="text-slate-900">● Chi</span>
                      </div>
                    </div>

                    <div className="mt-4 flex h-44 items-end justify-between gap-2 pt-4">
                      {chartData.map((d, idx) => (
                        <div key={idx} className="flex h-full flex-1 flex-col items-center">
                          <div className="flex w-full flex-1 items-end justify-center gap-1">
                            <div
                              className="w-3 rounded-t-md bg-[#FF6B4A] transition-all"
                              style={{
                                height: `${Math.max((d.income / maxChartValue) * 100, 6)}%`,
                              }}
                              title={`Thu: ${formatMoney(d.income)}`}
                            />
                            <div
                              className="w-3 rounded-t-md bg-slate-900 transition-all"
                              style={{
                                height: `${Math.max((d.expense / maxChartValue) * 100, 6)}%`,
                              }}
                              title={`Chi: ${formatMoney(d.expense)}`}
                            />
                          </div>
                          <span className="mt-2 text-[10px] font-bold text-slate-400">
                            {d.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* DÒNG DƯỚI: TỶ LỆ TRẢ HÀNG & ĐƠN GẦN ĐÂY */}
                <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                  <div className="rounded-3xl border border-slate-200/80 bg-white p-6 xl:col-span-4 h-max">
                    <span className="text-xs font-semibold text-slate-500">
                      Tỷ Lệ Trả Chăn Hoàn Tất
                    </span>
                    <div className="my-2.5 text-2xl font-extrabold text-slate-900">
                      {orders.length > 0 ? Math.round((completedOrders / orders.length) * 100) : 0}%
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-[#FF5B37]"
                        style={{
                          width: `${orders.length > 0 ? (completedOrders / orders.length) * 100 : 0}%`,
                        }}
                      />
                    </div>
                    <div className="mt-2.5 flex justify-between text-xs text-slate-500">
                      <span>Đang xử lý: {pendingOrders} đơn</span>
                      <span>Tổng: {orders.length} đơn</span>
                    </div>

                    <div className="mt-5 border-t border-slate-100 pt-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500">
                          Lịch Đặt Từ Web Doanh Nghiệp
                        </span>
                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-extrabold text-blue-700">
                          {webBookings.length} lịch
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500">
                          Tài Khoản Nhân Sự (MySQL)
                        </span>
                        <span className="text-xs font-extrabold text-slate-900">
                          {staffList.length} tài khoản
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-3xl border border-slate-200/80 bg-white p-6 xl:col-span-8">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-base font-extrabold text-slate-900">
                        Hoạt Động Đơn Hàng & Đặt Lịch Gần Đây
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="🔍 Tìm tên, SĐT, mã đơn..."
                          value={searchQuery}
                          onChange={(e) => {
                            setSearchQuery(e.target.value);
                            setOrderPage(1);
                          }}
                          className="rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs outline-none focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() => setActiveTab('WAREHOUSE')}
                          className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
                        >
                          Xem tất cả ➔
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-slate-100 text-[11px] font-extrabold uppercase text-slate-400">
                            <th className="py-3 px-3">Mã Đơn</th>
                            <th className="py-3 px-3">Khách Hàng</th>
                            <th className="py-3 px-3">SĐT</th>
                            <th className="py-3 px-3">Dịch Vụ Giặt</th>
                            <th className="py-3 px-3 text-right">Thành Tiền</th>
                            <th className="py-3 px-3 text-center">Trạng Thái</th>
                            <th className="py-3 px-3 text-right">Hành Động</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50 text-[13px]">
                          {recentOrdersForDashboard.slice(0, 6).map((order) => {
                            const parsed = parseOrderMeta(order.items, order.id, order.status);
                            return (
                              <tr key={order.db_id || order.id} className="hover:bg-slate-50/70">
                                <td className="py-3 px-3 font-extrabold whitespace-nowrap">
                                  #{order.id}
                                </td>
                                <td className="py-3 px-3">
                                  <div className="font-bold text-slate-900">{order.name}</div>
                                  <div
                                    className={`text-[11px] font-bold ${
                                      parsed.isWeb
                                        ? 'text-blue-600'
                                        : parsed.isAgent
                                          ? 'text-amber-700'
                                          : 'text-slate-400'
                                    }`}
                                  >
                                    {parsed.isWeb
                                      ? '🌐 Đặt từ Web'
                                      : parsed.isAgent
                                        ? '🏢 Đại lý'
                                        : 'Khách lẻ'}
                                  </div>
                                </td>
                                <td className="py-3 px-3 font-semibold text-slate-700 whitespace-nowrap">
                                  {order.phone || '---'}
                                </td>
                                <td className="py-3 px-3 max-w-[220px] truncate font-medium text-slate-700">
                                  {parsed.service}
                                </td>
                                <td className="py-3 px-3 text-right font-extrabold whitespace-nowrap">
                                  {order.rawTotal > 0 ? order.total : 'Cân tại nơi'}
                                </td>
                                <td className="py-3 px-3 text-center">
                                  {renderStatusBadge(order.status)}
                                </td>
                                <td className="py-3 px-3 text-right whitespace-nowrap">
                                  {order.status === 'WEB_BOOKING' ? (
                                    <button
                                      type="button"
                                      onClick={() => setActiveTab('CUSTOMERS_WEB')}
                                      className="rounded-full bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                                    >
                                      Tiếp nhận
                                    </button>
                                  ) : order.status !== 'COMPLETED' && order.status !== 'CANCELLED' ? (
                                    <button
                                      type="button"
                                      style={{ opacity: isAdmin ? 1 : 0.55 }}
                                      onClick={() =>
                                        changeStatus(order.db_id, order.id, 'COMPLETED')
                                      }
                                      className="rounded-full bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600"
                                    >
                                      ✔ Trả Hàng
                                    </button>
                                  ) : (
                                    <span className="text-xs font-bold text-emerald-600">
                                      ✓ Đã xong
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ==============================================================
                TAB 2: QUẢN LÝ KHÁCH HÀNG & LỊCH ĐẶT TỪ WEB DOANH NGHIỆP
               ============================================================== */}
            {activeTab === 'CUSTOMERS_WEB' && (
              <CustomerBookingsTab
                webBookings={webBookings}
                customers={customersCRM}
                priceList={priceList}
                isAdmin={isAdmin}
                statusConfig={STATUS_CONFIG}
                formatMoney={formatMoney}
                onConfirmWebBooking={handleConfirmWebBooking}
                onChangeOrderStatus={changeStatus}
                onCancelLocalBooking={handleCancelLocalBooking}
                onPrefillCreateOrder={handlePrefillCreateOrder}
                onOpenPublicBookingPage={onOpenBookingOnSite || onBackToSite}
              />
            )}

            {/* ==============================================================
                TAB 3: KHO & ĐƠN HÀNG (PHÂN TRANG SERVER)
               ============================================================== */}
            {activeTab === 'WAREHOUSE' && (
              <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      placeholder="🔍 Tìm mã đơn, tên khách, SĐT, địa chỉ..."
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setOrderPage(1);
                      }}
                      className="w-full rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-xs outline-none focus:border-blue-500 sm:w-72"
                    />
                    {['ALL', 'WEB_BOOKING', 'NEED_PICKUP', 'PROCESSING', 'COMPLETED'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setStatusFilter(st);
                          setOrderPage(1);
                        }}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                          statusFilter === st
                            ? 'border-[#FF5B37] bg-[#FF5B37] text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {st === 'ALL' ? 'Tất cả đơn' : STATUS_CONFIG[st]?.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('CREATE')}
                    className="rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    + Tiếp Nhận Đơn Mới
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] font-extrabold uppercase text-slate-400">
                        <th className="py-3 px-3">Mã / Ngày</th>
                        <th className="py-3 px-3">Khách Hàng</th>
                        <th className="py-3 px-3">Số Điện Thoại</th>
                        <th className="py-3 px-3">Địa Chỉ</th>
                        <th className="py-3 px-3">Chi Tiết Chăn & Ghi Chú</th>
                        <th className="py-3 px-3 text-right">Tổng Tiền</th>
                        <th className="py-3 px-3 text-center">Trạng Thái Kho</th>
                        <th className="py-3 px-3 text-right">Hành Động</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[13px]">
                      {pagedOrders.content.length === 0 && (
                        <tr>
                          <td colSpan={8} className="py-12 text-center text-slate-400">
                            Không tìm thấy đơn hàng nào khớp bộ lọc.
                          </td>
                        </tr>
                      )}
                      {pagedOrders.content.map((order) => {
                        const parsed = parseOrderMeta(order.items, order.id, order.status);
                        return (
                          <tr key={order.db_id || order.id} className="hover:bg-slate-50/70">
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <div className="font-extrabold text-slate-900">#{order.id}</div>
                              <div className="text-[11px] text-slate-400">{order.date}</div>
                            </td>
                            <td className="py-3.5 px-3">
                              <div className="font-bold text-slate-900">{order.name}</div>
                              <div
                                className={`text-[11px] font-bold ${
                                  parsed.isWeb
                                    ? 'text-blue-600'
                                    : parsed.isAgent
                                      ? 'text-amber-700'
                                      : 'text-slate-500'
                                }`}
                              >
                                {parsed.isWeb
                                  ? '🌐 Đặt từ Web'
                                  : parsed.isAgent
                                    ? '🏢 Đại lý'
                                    : 'Khách lẻ'}
                              </div>
                            </td>
                            <td className="py-3.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                              {order.phone || '---'}
                            </td>
                            <td className="py-3.5 px-3 text-slate-600 max-w-[200px]">
                              {order.address || '---'}
                            </td>
                            <td className="py-3.5 px-3 max-w-[280px]">
                              <div className="font-semibold text-slate-800">{parsed.service}</div>
                              {parsed.schedule && (
                                <div className="mt-1 inline-block rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700">
                                  ⏰ Hẹn lấy: {parsed.schedule}
                                </div>
                              )}
                              {parsed.note && (
                                <div className="mt-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                                  📝 {parsed.note}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-3 text-right font-extrabold text-[#FF5B37] whitespace-nowrap">
                              {order.rawTotal > 0 ? order.total : 'Cân tại nơi'}
                            </td>
                            <td className="py-3.5 px-3 text-center">
                              {renderStatusBadge(order.status)}
                            </td>
                            <td className="py-3.5 px-3 text-right whitespace-nowrap">
                              {order.status === 'WEB_BOOKING' ? (
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('CUSTOMERS_WEB')}
                                  className="rounded-full bg-blue-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-blue-700"
                                >
                                  🧺 Tiếp nhận
                                </button>
                              ) : order.status !== 'COMPLETED' && order.status !== 'CANCELLED' ? (
                                <div className="inline-flex items-center gap-1.5">
                                  {order.status === 'NEED_PICKUP' && (
                                    <button
                                      type="button"
                                      style={{ opacity: isAdmin ? 1 : 0.55 }}
                                      onClick={() =>
                                        changeStatus(order.db_id, order.id, 'PROCESSING')
                                      }
                                      className="rounded-full border border-purple-200 bg-purple-50 px-2.5 py-1.5 text-[11px] font-bold text-purple-700 hover:bg-purple-100"
                                    >
                                      🫧 Sấy
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    style={{ opacity: isAdmin ? 1 : 0.55 }}
                                    onClick={() => changeStatus(order.db_id, order.id, 'COMPLETED')}
                                    className="rounded-full bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-600"
                                  >
                                    ✔ Trả Hàng
                                  </button>
                                </div>
                              ) : (
                                <span className="text-xs font-bold text-emerald-600">
                                  ✓ Đã giao
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <span className="text-xs font-semibold text-slate-500">
                    Hiển thị {pagedOrders.content.length} / tổng {pagedOrders.totalItems} đơn hàng
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={orderPage <= 1}
                      onClick={() => setOrderPage((p) => Math.max(1, p - 1))}
                      className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold disabled:opacity-45"
                    >
                      « Trang trước
                    </button>
                    <span className="text-xs font-extrabold text-slate-900">
                      Trang {orderPage} / {pagedOrders.totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={orderPage >= pagedOrders.totalPages}
                      onClick={() =>
                        setOrderPage((p) => Math.min(pagedOrders.totalPages, p + 1))
                      }
                      className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold disabled:opacity-45"
                    >
                      Trang sau »
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ==============================================================
                TAB 4: QUẦY TIẾP NHẬN ĐƠN KHÁCH HÀNG
               ============================================================== */}
            {activeTab === 'CREATE' && (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                <div className="rounded-3xl border border-slate-200/80 bg-white p-6 xl:col-span-7">
                  <h3 className="text-lg font-extrabold text-slate-900">
                    ✍️ Tiếp Nhận Đơn Giặt Chăn (Khách Lẻ & Đại Lý)
                  </h3>
                  <form onSubmit={handleCreateOrder} className="mt-5 space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-slate-600">
                          Tên Khách Hàng / Đại Lý (*)
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="VD: Cô Mười / Đại lý Hòa Bình..."
                          value={newOrder.name}
                          onChange={(e) => setNewOrder({ ...newOrder, name: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-slate-600">
                          Số Điện Thoại (Tự động tìm địa chỉ cũ)
                        </label>
                        <input
                          type="text"
                          placeholder="VD: 0912345678"
                          value={newOrder.phone}
                          onChange={(e) => handlePhoneChange(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-slate-600">
                          Phân Loại Khách
                        </label>
                        <select
                          value={newOrder.customerType}
                          onChange={(e) =>
                            setNewOrder({ ...newOrder, customerType: e.target.value })
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-blue-500"
                        >
                          <option value="LE">👤 Khách Lẻ</option>
                          <option value="AGENT">🏢 Đại Lý / Điểm Thu Gom</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-slate-600">
                          Địa Chỉ Khách Hàng (Tự lưu vào Sổ địa chỉ)
                        </label>
                        <input
                          type="text"
                          placeholder="VD: 28 Quảng An, Tây Hồ..."
                          value={newOrder.address}
                          onChange={(e) => setNewOrder({ ...newOrder, address: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-slate-600">
                          Chọn Loại Chăn / Dịch Vụ (*)
                        </label>
                        <select
                          value={newOrder.serviceName}
                          onChange={(e) =>
                            handleProductOrQtyChange('serviceName', e.target.value)
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold outline-none focus:border-blue-500"
                        >
                          <option value="">--- Chọn bảng giá dịch vụ ---</option>
                          {priceList.map((p) => (
                            <option key={p.id || p.name} value={p.name}>
                              {p.name} — {formatMoney(p.price)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-slate-600">
                          Số Lượng
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={newOrder.qty}
                          onChange={(e) => handleProductOrQtyChange('qty', e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-center text-sm font-extrabold outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-slate-600">
                          Ghi Chú Đơn Hàng
                        </label>
                        <input
                          type="text"
                          placeholder="VD: Giặt riêng, lấy ngay..."
                          value={newOrder.note}
                          onChange={(e) => setNewOrder({ ...newOrder, note: e.target.value })}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-slate-600">
                          Thành Tiền (VNĐ)
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={newOrder.total}
                          onChange={(e) => setNewOrder({ ...newOrder, total: e.target.value })}
                          className="w-full rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-sm font-extrabold text-[#FF5B37] outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="w-full rounded-full bg-slate-900 py-3.5 text-xs font-extrabold text-white hover:bg-slate-800"
                    >
                      LƯU ĐƠN HÀNG & ĐỊA CHỈ VÀO KHO MYSQL
                    </button>
                  </form>
                </div>

                <div className="rounded-3xl border border-slate-200/80 bg-white p-6 xl:col-span-5 h-max">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-extrabold text-slate-900">
                      🏷️ Bảng Giá Dịch Vụ Niêm Yết
                    </h3>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditablePrices(priceList.map((p) => ({ ...p })));
                          setPriceModalOpen(true);
                        }}
                        className="text-xs font-bold text-blue-600 hover:underline"
                      >
                        Chỉnh sửa
                      </button>
                    )}
                  </div>
                  <p className="mt-1 mb-3 text-xs text-slate-500">
                    Bấm vào dịch vụ để điền nhanh vào phiếu tiếp nhận.
                  </p>
                  <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                    {priceList.map((p) => (
                      <div
                        key={p.id || p.name}
                        onClick={() => handleProductOrQtyChange('serviceName', p.name)}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs transition ${
                          newOrder.serviceName === p.name
                            ? 'border-[#FF5B37] bg-orange-50'
                            : 'border-slate-100 bg-slate-50 hover:bg-slate-100'
                        }`}
                      >
                        <span className="font-bold text-slate-900">{p.name}</span>
                        <span className="font-extrabold text-[#FF5B37]">
                          {formatMoney(p.price)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <h4 className="text-sm font-extrabold text-slate-900">
                      📍 Khách Quen & Đặt Web Gần Đây ({realCustomerAddresses.length})
                    </h4>
                    <div className="mt-2.5 max-h-44 space-y-1.5 overflow-y-auto">
                      {realCustomerAddresses.slice(0, 12).map((item) => (
                        <div
                          key={item.key}
                          onClick={() =>
                            setNewOrder((prev) => ({
                              ...prev,
                              name: item.name || prev.name,
                              phone: item.phone || prev.phone,
                              address: item.address || '',
                            }))
                          }
                          className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs hover:bg-slate-100"
                        >
                          <span className="font-bold text-slate-900 truncate">
                            {item.name} {item.phone ? `(${item.phone})` : ''}
                          </span>
                          <span className="truncate font-semibold text-emerald-600 max-w-[140px]">
                            {item.address}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ==============================================================
                TAB 5: CHI TIÊU & VẬT TƯ
               ============================================================== */}
            {activeTab === 'EXPENSE' && (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                <div className="rounded-3xl border border-slate-200/80 bg-white p-6 xl:col-span-4 h-max">
                  <h3 className="text-base font-extrabold text-rose-600">
                    💸 Ghi Phiếu Chi Vận Hành {!isAdmin && '(Chỉ Admin)'}
                  </h3>
                  <form onSubmit={handleCreateExpense} className="mt-4 space-y-3.5">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Số tiền chi (VNĐ)
                      </label>
                      <input
                        type="number"
                        min="1"
                        placeholder="VD: 120000"
                        value={newExpense.amount}
                        onChange={(e) => setNewExpense({ ...newExpense, amount: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-rose-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Nội dung chi tiêu
                      </label>
                      <input
                        type="text"
                        placeholder="VD: Mua nước giặt, tiền điện, túi bóng..."
                        value={newExpense.desc}
                        onChange={(e) => setNewExpense({ ...newExpense, desc: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-rose-500"
                      />
                    </div>
                    <button
                      type="submit"
                      style={{ opacity: isAdmin ? 1 : 0.55 }}
                      className="w-full rounded-full bg-[#FF5B37] py-3 text-xs font-extrabold text-white hover:bg-[#e84d2a]"
                    >
                      XÁC NHẬN CHI TIỀN
                    </button>
                  </form>

                  <div className="mt-6 border-t border-slate-100 pt-5">
                    <h4 className="text-sm font-extrabold text-slate-900">
                      🧴 Kho Vật Tư Tiêu Hao (MySQL)
                    </h4>
                    <p className="mt-1 mb-3 text-[11px] text-slate-500">
                      Bấm <strong>+5 Nhập</strong> để cộng tồn kho và tự động ghi phiếu chi.
                    </p>
                    <div className="space-y-2">
                      {inventory.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3"
                        >
                          <div>
                            <div className="text-xs font-bold text-slate-900">{item.name}</div>
                            <div className="text-xs font-bold text-emerald-600">
                              Tồn kho: {item.stock} {item.unit}
                            </div>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleConsumeInventory(item.id)}
                              className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold hover:bg-slate-100"
                            >
                              -1 Dùng
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRestockInventory(item)}
                              className="rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-800"
                            >
                              +5 Nhập
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl border border-slate-200/80 bg-white p-6 xl:col-span-8">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-base font-extrabold text-slate-900">
                        📋 Lịch Sử Chi Tiền & Nhập Vật Tư
                      </div>
                      <div className="text-xs text-slate-500">
                        Chi hôm nay ({todayFormattedDate}):{' '}
                        <strong className="text-rose-600">{formatMoney(totalOutToday)}</strong> •
                        Tổng lũy kế:{' '}
                        <strong className="text-slate-900">
                          {formatMoney(totalExpenseAllTime)}
                        </strong>
                      </div>
                    </div>
                    <input
                      type="text"
                      placeholder="🔍 Tìm mã phiếu chi, lý do..."
                      value={expenseSearch}
                      onChange={(e) => {
                        setExpenseSearch(e.target.value);
                        setExpensePage(1);
                      }}
                      className="rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-xs outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-slate-100 text-[11px] font-extrabold uppercase text-slate-400">
                          <th className="py-3 px-3">Mã Phiếu</th>
                          <th className="py-3 px-3">Ngày Chi</th>
                          <th className="py-3 px-3">Nội Dung Chi Tiêu</th>
                          <th className="py-3 px-3 text-right">Số Tiền</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-[13px]">
                        {pagedExpenses.content.length === 0 && (
                          <tr>
                            <td colSpan={4} className="py-12 text-center text-slate-400">
                              Chưa có lịch sử phiếu chi nào khớp tìm kiếm.
                            </td>
                          </tr>
                        )}
                        {pagedExpenses.content.map((tx, idx) => (
                          <tr key={tx.db_id || tx.id || idx}>
                            <td className="py-3 px-3 font-extrabold">#{tx.id}</td>
                            <td className="py-3 px-3 text-slate-500">{tx.date}</td>
                            <td className="py-3 px-3 font-semibold text-slate-800">{tx.desc}</td>
                            <td className="py-3 px-3 text-right font-extrabold text-rose-600">
                              -{formatMoney(tx.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                    <span className="text-xs font-semibold text-slate-500">
                      Hiển thị {pagedExpenses.content.length} / {pagedExpenses.totalItems} phiếu chi
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={expensePage <= 1}
                        onClick={() => setExpensePage((p) => Math.max(1, p - 1))}
                        className="rounded-full border border-slate-200 px-3 py-1 text-xs font-bold disabled:opacity-45"
                      >
                        « Trước
                      </button>
                      <span className="text-xs font-extrabold">
                        {expensePage} / {pagedExpenses.totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={expensePage >= pagedExpenses.totalPages}
                        onClick={() =>
                          setExpensePage((p) => Math.min(pagedExpenses.totalPages, p + 1))
                        }
                        className="rounded-full border border-slate-200 px-3 py-1 text-xs font-bold disabled:opacity-45"
                      >
                        Sau »
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ==============================================================
                TAB 6: NHÂN SỰ & PHÂN QUYỀN
               ============================================================== */}
            {activeTab === 'STAFF' && (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                <div className="rounded-3xl border border-slate-200/80 bg-white p-6 xl:col-span-4 h-max">
                  <h3 className="text-base font-extrabold text-slate-900">
                    ➕ Thêm Nhân Viên & Cấp Quyền App
                  </h3>
                  <p className="mt-1 mb-4 text-xs text-slate-500">
                    Dùng chung tài khoản đăng nhập cho cả Web Quản Lý và App Mobile Giặt Chăn.
                  </p>
                  <form onSubmit={handleCreateStaff} className="space-y-3.5">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Họ và Tên (*)
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="VD: Nguyễn Văn A"
                        value={newStaff.name}
                        onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Số Điện Thoại Đăng Nhập (*)
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="VD: 0988111222"
                        value={newStaff.phone}
                        onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Mật Khẩu (*)
                      </label>
                      <input
                        type="password"
                        required
                        placeholder="Tối thiểu 6 ký tự..."
                        value={newStaff.password}
                        onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-600">
                        Phân Quyền
                      </label>
                      <select
                        value={newStaff.role}
                        onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold outline-none"
                      >
                        <option value="STAFF">Nhân viên (STAFF)</option>
                        <option value="ADMIN">Quản lý (ADMIN)</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      style={{ opacity: isAdmin ? 1 : 0.55 }}
                      className="w-full rounded-full bg-slate-900 py-3 text-xs font-extrabold text-white hover:bg-slate-800"
                    >
                      TẠO NHÂN VIÊN & CẤP QUYỀN
                    </button>
                  </form>
                </div>

                <div className="rounded-3xl border border-slate-200/80 bg-white p-6 xl:col-span-8">
                  <div className="mb-4">
                    <div className="text-base font-extrabold text-slate-900">
                      Danh Sách Tài Khoản Hệ Thống
                    </div>
                    <div className="text-xs text-slate-500">
                      Chuyển đổi quyền ADMIN ⇄ STAFF đồng bộ tức thời sang App Mobile.
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-slate-100 text-[11px] font-extrabold uppercase text-slate-400">
                          <th className="py-3 px-3">Mã NV</th>
                          <th className="py-3 px-3">Họ và Tên</th>
                          <th className="py-3 px-3">Số Điện Thoại</th>
                          <th className="py-3 px-3">Quyền Hiện Tại</th>
                          <th className="py-3 px-3 text-right">Thao Tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-[13px]">
                        {staffList.map((st) => (
                          <tr key={st.id}>
                            <td className="py-3.5 px-3 font-bold">#NV0{st.id}</td>
                            <td className="py-3.5 px-3 font-bold text-slate-900">{st.name}</td>
                            <td className="py-3.5 px-3">{st.phone || '---'}</td>
                            <td className="py-3.5 px-3">
                              <span
                                className={`rounded-md px-2.5 py-1 text-xs font-bold ${
                                  st.role === 'ADMIN'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-sky-100 text-sky-800'
                                }`}
                              >
                                {st.role === 'ADMIN' ? '👑 Quản lý (ADMIN)' : '🔒 Nhân viên (STAFF)'}
                              </span>
                            </td>
                            <td className="py-3.5 px-3 text-right">
                              {st.id === currentUser.id ? (
                                <span className="inline-block rounded-full bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-500">
                                  Tài khoản đang dùng
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  style={{ opacity: isAdmin ? 1 : 0.55 }}
                                  onClick={() => handleToggleStaff(st.id)}
                                  className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold hover:bg-slate-50"
                                >
                                  🔄 Đổi sang {st.role === 'ADMIN' ? 'STAFF' : 'ADMIN'}
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* THANH TAB ĐIỀU HƯỚNG DƯỚI ĐÁY DÀNH RIÊNG CHO ĐIỆN THOẠI */}
          <nav
            aria-label="Điều hướng quản trị di động"
            style={{ paddingBottom: 'max(0.45rem, env(safe-area-inset-bottom))' }}
            className="flex items-center justify-around border-t border-slate-200 bg-white px-1 pt-1.5 shadow-[0_-8px_24px_rgba(15,23,42,0.06)] md:hidden"
          >
            {[
              { id: 'DASHBOARD', short: 'Tổng quan', icon: '📊' },
              { id: 'CUSTOMERS_WEB', short: 'Lịch Web', icon: '🌐', badge: pendingWebBookingsCount },
              { id: 'WAREHOUSE', short: 'Kho chăn', icon: '🧺' },
              { id: 'CREATE', short: 'Tiếp nhận', icon: '✍️' },
              { id: 'EXPENSE', short: 'Thu chi', icon: '💸' },
              { id: 'STAFF', short: 'Nhân sự', icon: '👥' },
            ].map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className="relative flex flex-1 flex-col items-center justify-center py-1"
                >
                  <span
                    className={`relative grid h-7 w-11 place-items-center rounded-full text-sm transition ${
                      active ? 'bg-slate-900 text-white' : 'text-slate-500'
                    }`}
                  >
                    {t.icon}
                    {t.badge > 0 && (
                      <span className="absolute -right-0.5 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#FF5B37] px-1 text-[9px] font-extrabold text-white">
                        {t.badge}
                      </span>
                    )}
                  </span>
                  <span
                    className={`mt-0.5 text-[10px] ${
                      active ? 'font-extrabold text-slate-900' : 'font-semibold text-slate-400'
                    }`}
                  >
                    {t.short}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* MODAL CHỈNH SỬA BẢNG GIÁ DỊCH VỤ (PUT /api/prices) */}
      {priceModalOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setPriceModalOpen(false)}
        >
          <div
            className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold text-slate-900">
                🏷️ Quản Lý Bảng Giá Dịch Vụ (MySQL)
              </h3>
              <button
                type="button"
                onClick={() => setPriceModalOpen(false)}
                className="grid size-8 place-items-center rounded-full bg-slate-100 text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 flex gap-2">
              <input
                type="text"
                placeholder="Tên món mới (VD: Chăn lông cừu)..."
                value={newPriceRow.name}
                onChange={(e) => setNewPriceRow({ ...newPriceRow, name: e.target.value })}
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold outline-none"
              />
              <input
                type="number"
                placeholder="Giá (VNĐ)"
                value={newPriceRow.price}
                onChange={(e) => setNewPriceRow({ ...newPriceRow, price: e.target.value })}
                className="w-28 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newPriceRow.name.trim() || Number(newPriceRow.price) <= 0) return;
                  setEditablePrices([
                    { name: newPriceRow.name.trim(), price: String(newPriceRow.price).trim() },
                    ...editablePrices,
                  ]);
                  setNewPriceRow({ name: '', price: '' });
                }}
                className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-extrabold text-white"
              >
                + Thêm
              </button>
            </div>

            <div className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
              {editablePrices.map((row, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50 p-2"
                >
                  <input
                    type="text"
                    value={row.name}
                    onChange={(e) => {
                      const next = [...editablePrices];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setEditablePrices(next);
                    }}
                    className="flex-1 rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 outline-none"
                  />
                  <input
                    type="number"
                    value={row.price}
                    onChange={(e) => {
                      const next = [...editablePrices];
                      next[idx] = { ...next[idx], price: e.target.value };
                      setEditablePrices(next);
                    }}
                    className="w-28 rounded-lg bg-white px-2.5 py-1.5 text-right text-xs font-extrabold text-[#FF5B37] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setEditablePrices(editablePrices.filter((_, i) => i !== idx))
                    }
                    className="px-2 text-xs font-bold text-rose-500 hover:text-rose-700"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setPriceModalOpen(false)}
                className="rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleSavePrices}
                className="rounded-full bg-emerald-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
              >
                Lưu Bảng Giá MySQL
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL ĐỒNG BỘ THƯƠNG HIỆU & SĐT SANG WEB DOANH NGHIỆP */}
      {brandModalOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setBrandModalOpen(false)}
        >
          <div
            className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  🏪 Đồng Bộ Thương Hiệu Sang Web Doanh Nghiệp
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Thay đổi tại đây sẽ cập nhật ngay tên tiệm, SĐT/Zalo và địa chỉ trên trang khách hàng.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBrandModalOpen(false)}
                className="grid size-8 place-items-center rounded-full bg-slate-100 text-slate-600"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveSyncedBrandConfig({
                  ...brandForm,
                  fullName: `${brandForm.suffix ? brandForm.suffix + ' ' : ''}${brandForm.name}`.trim(),
                });
                setBrandModalOpen(false);
                showToast('✅ Đã đồng bộ thông tin thương hiệu sang Web Doanh Nghiệp!');
              }}
              className="mt-4 space-y-3.5"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Tên thương hiệu chính
                  </label>
                  <input
                    type="text"
                    required
                    value={brandForm.name || ''}
                    onChange={(e) => setBrandForm({ ...brandForm, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-bold text-slate-900 outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Hậu tố / Lĩnh vực
                  </label>
                  <input
                    type="text"
                    value={brandForm.suffix || ''}
                    onChange={(e) => setBrandForm({ ...brandForm, suffix: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-900 outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Số điện thoại Hotline & Zalo
                  </label>
                  <input
                    type="text"
                    required
                    value={brandForm.hotline || ''}
                    onChange={(e) => setBrandForm({ ...brandForm, hotline: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-bold text-blue-700 outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">
                    Giờ mở cửa
                  </label>
                  <input
                    type="text"
                    value={brandForm.hours || ''}
                    onChange={(e) => setBrandForm({ ...brandForm, hours: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Dòng giới thiệu khu vực (trên đầu trang Hero)
                </label>
                <input
                  type="text"
                  value={brandForm.area || ''}
                  onChange={(e) => setBrandForm({ ...brandForm, area: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">
                  Địa chỉ hiển thị ở chân trang
                </label>
                <input
                  type="text"
                  value={brandForm.address || ''}
                  onChange={(e) => setBrandForm({ ...brandForm, address: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setBrandModalOpen(false)}
                  className="rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-blue-600 px-5 py-2 text-xs font-extrabold text-white hover:bg-blue-700"
                >
                  Lưu & Đồng Bộ Web Khách
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
