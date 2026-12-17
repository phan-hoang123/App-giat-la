// ------------------------------------------------------------------
//  Cầu nối dữ liệu chung giữa Web Giới Thiệu Doanh Nghiệp (/)
//  và Hệ Thống Quản Lý Giặt Chăn (/admin) + Backend API
// ------------------------------------------------------------------

import { BRAND, DEFAULT_MYSQL_PRICES } from '../data/content';

const LOCAL_BOOKINGS_KEY = 'aura-bookings';
const MY_DEVICE_BOOKINGS_KEY = 'tuoiduynh-my-device-bookings';
const CATALOG_PRICES_KEY = 'tuoiduynh-catalog-prices';
const BRAND_CONFIG_KEY = 'tuoiduynh-brand-config';
const SYNC_CHANNEL = 'aura-laundry-sync';
const LOCAL_BOOKING_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MY_DEVICE_BOOKING_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_LOCAL_BOOKINGS = 25;
const MAX_MY_DEVICE_BOOKINGS = 10;

export const MAX_MONEY_AMOUNT = 50_000_000;

const PUBLIC_API_BASE = String(import.meta.env.VITE_PUBLIC_API_BASE || '').replace(/\/+$/, '');
const ALLOWED_BRAND_KEYS = ['name', 'suffix', 'fullName', 'hotline', 'hours', 'area', 'address'];

let cachedApiBase = null;
let cachedBackendMode = 'CLOUD'; // 'LOCAL' | 'CLOUD'

export function stripControlChars(raw, maxLen = 255) {
  return String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function normalizePhone(raw) {
  if (!raw) return '';
  let cleaned = String(raw).replace(/[\s.\-()]/g, '').trim();
  if (cleaned.startsWith('+84')) cleaned = '0' + cleaned.slice(3);
  else if (cleaned.startsWith('84') && cleaned.length === 11) cleaned = '0' + cleaned.slice(2);
  return cleaned.replace(/[^\d]/g, '').slice(0, 12);
}

export function sanitizeTelHref(rawPhone) {
  const digits = normalizePhone(rawPhone);
  return digits.length >= 8 ? `tel:${digits}` : '';
}

export function sanitizeZaloHref(rawPhone) {
  const digits = normalizePhone(rawPhone);
  return digits.length >= 8 ? `https://zalo.me/${digits}` : '';
}

export function generateSecureCode(prefix = 'TD', length = 8) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const chars = [];
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i += 1) {
      chars.push(alphabet[bytes[i] % alphabet.length]);
    }
  } else {
    for (let i = 0; i < length; i += 1) {
      chars.push(alphabet[Math.floor(Math.random() * alphabet.length)]);
    }
  }
  return `${prefix}${chars.join('')}`;
}

// --- Bộ hàm che thông tin cá nhân (PII Masking) trên giao diện tra cứu công khai ---
export function maskPublicName(rawName) {
  const s = String(rawName || '').trim();
  if (!s) return 'Khách hàng';
  const parts = s.split(/\s+/);
  if (parts.length === 1) {
    const w = parts[0];
    return w.length <= 2 ? `${w[0]}***` : `${w.slice(0, 2)}***`;
  }
  const maskedPrefix = parts
    .slice(0, -1)
    .map((p) => `${p[0] || '*'}***`)
    .join(' ');
  return `${maskedPrefix} ${parts[parts.length - 1]}`;
}

export function maskPublicPhone(rawPhone) {
  const p = normalizePhone(rawPhone);
  if (!p) return '---';
  if (p.length < 7) return '***';
  return `${p.slice(0, 3)}****${p.slice(-3)}`;
}

export function maskPublicAddress(rawAddress) {
  const trimmed = String(rawAddress || '').trim();
  if (!trimmed) return '---';
  if (trimmed.toLowerCase().includes('mang tới')) {
    return 'Khách / Điểm thu mang tới tiệm';
  }
  if (trimmed.includes(',')) {
    const segs = trimmed.split(',');
    const area = segs[segs.length - 1].trim();
    return area ? `***, ${area}` : '***';
  }
  const words = trimmed.split(/\s+/);
  if (words.length <= 2) return trimmed;
  return `*** ${words[words.length - 2]} ${words[words.length - 1]}`;
}

export function sanitizePublicItems(rawItems) {
  const str = String(rawItems || '').trim();
  if (!str) return 'Giặt chăn & chăm sóc vải';
  const firstLine = str.split(/[\r\n]+/)[0].trim();
  const withoutBatch = firstLine.split(/\?\s*Chi tiết lô:/i)[0].trim();
  const withoutNote = withoutBatch
    .split(/\s*(?:-\s*Ghi chú:|📝\s*Ghi chú:|\?\s*Ghi chú:)\s*/i)[0]
    .trim();
  return withoutNote || 'Giặt chăn & chăm sóc vải';
}

export function formatIsoToVN(iso) {
  if (!iso) return '';
  const parts = String(iso).split('T')[0].split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return iso;
}

export function formatDateTimeVN(dateString) {
  if (!dateString) return '---';
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return '---';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} · ${hh}:${mi}`;
}

/**
 * Môi trường DEV: thử /local-api trước, nếu không bật thì đi qua proxy /api.
 * Môi trường Production: luôn dùng cố định VITE_PUBLIC_API_BASE (HTTPS) hoặc same-origin rewrite.
 */
export async function resolveApiBase(forceRefresh = false) {
  if (cachedApiBase !== null && !forceRefresh) {
    return { base: cachedApiBase, mode: cachedBackendMode };
  }

  const isDevLocal =
    import.meta.env.DEV &&
    import.meta.env.VITE_USE_LOCAL_BACKEND === 'true' &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  if (isDevLocal) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 650);
      const res = await fetch('/local-api/public/prices', { signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) {
        cachedApiBase = '/local-api';
        cachedBackendMode = 'LOCAL';
        return { base: cachedApiBase, mode: cachedBackendMode };
      }
    } catch {
      // Local backend chưa bật -> dùng proxy /api
    }
  }

  cachedApiBase = import.meta.env.DEV ? '' : PUBLIC_API_BASE;
  cachedBackendMode = 'CLOUD';
  return { base: cachedApiBase, mode: cachedBackendMode };
}

function broadcastSyncEvent(eventName, channelType) {
  window.dispatchEvent(new CustomEvent(eventName));
  if (typeof BroadcastChannel !== 'undefined') {
    const bc = new BroadcastChannel(SYNC_CHANNEL);
    bc.postMessage({ type: channelType, at: Date.now() });
    bc.close();
  }
}

export function getLocalWebBookings() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_BOOKINGS_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    const now = Date.now();
    return raw.filter((item) => {
      if (!item || typeof item !== 'object') return false;
      if (item.syncedToServer) return false;
      const createdMs = item.createdAt ? new Date(item.createdAt).getTime() : now;
      return Number.isNaN(createdMs) || now - createdMs <= LOCAL_BOOKING_TTL_MS;
    });
  } catch {
    return [];
  }
}

export function saveLocalWebBookings(list) {
  try {
    const safeList = (Array.isArray(list) ? list : [])
      .filter((item) => item && !item.syncedToServer)
      .slice(0, MAX_LOCAL_BOOKINGS);
    if (safeList.length === 0) {
      localStorage.removeItem(LOCAL_BOOKINGS_KEY);
    } else {
      localStorage.setItem(LOCAL_BOOKINGS_KEY, JSON.stringify(safeList));
    }
    broadcastSyncEvent('aura-bookings-updated', 'BOOKINGS_UPDATED');
  } catch {
    // Bỏ qua lỗi quota storage
  }
}

export function clearLocalWebBookings() {
  try {
    localStorage.removeItem(LOCAL_BOOKINGS_KEY);
    broadcastSyncEvent('aura-bookings-updated', 'BOOKINGS_UPDATED');
  } catch {
    // Bỏ qua lỗi storage
  }
}

/**
 * Lưu & đọc lịch hẹn đặt từ CHÍNH THIẾT BỊ NÀY (cô lập 100% theo trình duyệt của từng khách,
 * tuyệt đối không lấy đơn hàng của thiết bị hay khách hàng khác).
 */
export function getMyDeviceBookings() {
  try {
    const raw = JSON.parse(localStorage.getItem(MY_DEVICE_BOOKINGS_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    const now = Date.now();
    return raw.filter((item) => {
      if (!item || typeof item !== 'object' || !item.code) return false;
      const createdMs = item.createdAt ? new Date(item.createdAt).getTime() : now;
      return Number.isNaN(createdMs) || now - createdMs <= MY_DEVICE_BOOKING_TTL_MS;
    });
  } catch {
    return [];
  }
}

export function saveMyDeviceBooking(entry) {
  if (!entry || !entry.code) return;
  try {
    const current = getMyDeviceBookings().filter(
      (b) => String(b.code).toUpperCase() !== String(entry.code).toUpperCase()
    );
    const compact = {
      code: entry.code,
      items: sanitizePublicItems(entry.items || buildWebBookingItemsText(entry)),
      estimate: Number(entry.estimate) || 0,
      status: entry.status || 'WEB_BOOKING',
      createdAt: entry.createdAt || new Date().toISOString(),
    };
    const next = [compact, ...current].slice(0, MAX_MY_DEVICE_BOOKINGS);
    localStorage.setItem(MY_DEVICE_BOOKINGS_KEY, JSON.stringify(next));
    broadcastSyncEvent('tuoiduynh-device-booking-updated', 'DEVICE_BOOKING_UPDATED');
  } catch {
    // Bỏ qua lỗi storage
  }
}

export async function fetchMyDeviceLatestOrder() {
  const myList = getMyDeviceBookings();
  if (myList.length === 0) return null;
  const latest = myList[0];
  try {
    const { base } = await resolveApiBase();
    const res = await fetch(
      `${base}/api/public/bookings/track?q=${encodeURIComponent(latest.code)}`,
      { cache: 'no-store' }
    );
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const matched =
          data.find(
            (o) => String(o.order_code || '').toUpperCase() === String(latest.code).toUpperCase()
          ) || data[0];
        const status = String(matched.status || latest.status || 'WEB_BOOKING').toUpperCase();
        return {
          code: matched.order_code || latest.code,
          items: sanitizePublicItems(matched.items || latest.items),
          estimate: Number(matched.total_amount ?? latest.estimate) || 0,
          status,
          createdAt: matched.created_at || latest.createdAt,
        };
      }
    }
  } catch {
    // Giữ bản lưu trên thiết bị khi mất mạng
  }
  return latest;
}

export function subscribeMyDeviceBooking(callback) {
  const onCustom = () => callback();
  const onStorage = (e) => {
    if (e.key === MY_DEVICE_BOOKINGS_KEY) callback();
  };
  window.addEventListener('tuoiduynh-device-booking-updated', onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener('tuoiduynh-device-booking-updated', onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

export function subscribeBookingSync(callback) {
  const onCustom = () => callback();
  const onStorage = (e) => {
    if (e.key === LOCAL_BOOKINGS_KEY) callback();
  };
  window.addEventListener('aura-bookings-updated', onCustom);
  window.addEventListener('storage', onStorage);

  let bc = null;
  if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel(SYNC_CHANNEL);
    bc.onmessage = (ev) => {
      if (ev?.data?.type === 'BOOKINGS_UPDATED') callback();
    };
  }

  return () => {
    window.removeEventListener('aura-bookings-updated', onCustom);
    window.removeEventListener('storage', onStorage);
    if (bc) bc.close();
  };
}

// ------------------------------------------------------------------
//  ĐỒNG BỘ ĐỘNG THƯƠNG HIỆU, SĐT & BẢNG GIÁ TỪ ADMIN SANG WEB KHÁCH
// ------------------------------------------------------------------
function pickSafeBrandFields(obj) {
  const clean = {};
  if (!obj || typeof obj !== 'object') return clean;
  ALLOWED_BRAND_KEYS.forEach((k) => {
    if (typeof obj[k] === 'string') {
      clean[k] = stripControlChars(obj[k], 160);
    }
  });
  return clean;
}

export function getSyncedBrandConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(BRAND_CONFIG_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return BRAND;
    const merged = { ...BRAND, ...pickSafeBrandFields(saved) };
    const rawPhone = normalizePhone(merged.hotline || merged.hotlineRaw || BRAND.hotlineRaw);
    if (rawPhone) {
      merged.hotlineRaw = rawPhone;
      merged.zalo = `https://zalo.me/${rawPhone}`;
    }
    return merged;
  } catch {
    return BRAND;
  }
}

export function saveSyncedBrandConfig(partialBrand) {
  try {
    const safePartial = pickSafeBrandFields(partialBrand);
    const next = { ...getSyncedBrandConfig(), ...safePartial };
    const rawPhone = normalizePhone(next.hotline || next.hotlineRaw || BRAND.hotlineRaw);
    if (rawPhone) {
      next.hotlineRaw = rawPhone;
      next.zalo = `https://zalo.me/${rawPhone}`;
    }
    localStorage.setItem(BRAND_CONFIG_KEY, JSON.stringify(next));
    broadcastSyncEvent('tuoiduynh-catalog-updated', 'CATALOG_UPDATED');
    return next;
  } catch {
    return BRAND;
  }
}

export function getSyncedPriceList() {
  try {
    const saved = JSON.parse(localStorage.getItem(CATALOG_PRICES_KEY) || 'null');
    if (Array.isArray(saved) && saved.length > 0) return saved;
    return DEFAULT_MYSQL_PRICES;
  } catch {
    return DEFAULT_MYSQL_PRICES;
  }
}

export function saveSyncedPriceList(prices) {
  if (!Array.isArray(prices) || prices.length === 0) return;
  try {
    const sanitized = prices
      .filter((p) => p && typeof p === 'object')
      .map((p) => ({
        ...p,
        name: stripControlChars(p.name, 100),
        price: Math.min(MAX_MONEY_AMOUNT, Math.max(0, parseInt(p.price, 10) || 0)),
      }))
      .filter((p) => p.name && p.price > 0);
    if (sanitized.length === 0) return;
    localStorage.setItem(CATALOG_PRICES_KEY, JSON.stringify(sanitized));
    broadcastSyncEvent('tuoiduynh-catalog-updated', 'CATALOG_UPDATED');
  } catch {
    // Bỏ qua lỗi storage
  }
}

export async function fetchLivePublicPrices() {
  try {
    const { base } = await resolveApiBase();
    const res = await fetch(`${base}/api/public/prices`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        saveSyncedPriceList(data);
        return data;
      }
    }
  } catch {
    // Dùng bản đồng bộ cục bộ hoặc bảng giá mặc định khi mất mạng
  }
  return getSyncedPriceList();
}

export async function fetchLivePublicSummary() {
  try {
    const { base } = await resolveApiBase();
    const res = await fetch(`${base}/api/public/summary`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && typeof data === 'object') {
        return {
          totalOrders: Math.max(0, parseInt(data.totalOrders, 10) || 0),
          completedOrders: Math.max(0, parseInt(data.completedOrders, 10) || 0),
          totalServices: Math.max(0, parseInt(data.totalServices, 10) || 0),
        };
      }
    }
  } catch {
    // Máy chủ chưa bật endpoint summary -> dùng số liệu thực từ bảng giá đã tải
  }
  return null;
}

export function subscribeCatalogSync(callback) {
  const onCustom = () => callback();
  const onStorage = (e) => {
    if (e.key === CATALOG_PRICES_KEY || e.key === BRAND_CONFIG_KEY) callback();
  };
  window.addEventListener('tuoiduynh-catalog-updated', onCustom);
  window.addEventListener('storage', onStorage);

  let bc = null;
  if (typeof BroadcastChannel !== 'undefined') {
    bc = new BroadcastChannel(SYNC_CHANNEL);
    bc.onmessage = (ev) => {
      if (ev?.data?.type === 'CATALOG_UPDATED') callback();
    };
  }

  return () => {
    window.removeEventListener('tuoiduynh-catalog-updated', onCustom);
    window.removeEventListener('storage', onStorage);
    if (bc) bc.close();
  };
}

export function buildWebBookingItemsText({ serviceTitles = [], slot = '', date = '', note = '' }) {
  const cleanTitles = (Array.isArray(serviceTitles) ? serviceTitles : [])
    .map((s) => stripControlChars(s, 80))
    .filter(Boolean);
  const servicesStr = cleanTitles.length ? cleanTitles.join(', ') : 'Giặt chăn & chăm sóc vải';
  const scheduleParts = [stripControlChars(slot, 40), formatIsoToVN(date)].filter(Boolean);
  let text = `[WEB ĐẶT LỊCH] ${servicesStr}`;
  if (scheduleParts.length) {
    text += ` | Hẹn lấy: ${scheduleParts.join(' · ')}`;
  }
  const cleanNote = stripControlChars(note, 300);
  if (cleanNote) {
    text += ` - Ghi chú: ${cleanNote}`;
  }
  return text;
}

export async function submitWebBooking({
  name,
  phone,
  services,
  serviceTitles,
  date,
  slot,
  district,
  address,
  note,
  estimate,
  website_url = '',
}) {
  if (website_url && String(website_url).trim() !== '') {
    throw new Error('Yêu cầu không hợp lệ!');
  }

  const cleanPhone = normalizePhone(phone);
  const safeName = stripControlChars(name, 80);
  const safeAddress = stripControlChars(address, 220);
  const safeDistrict = stripControlChars(district, 80);
  const safeNote = stripControlChars(note, 300);
  const safeSlot = stripControlChars(slot, 40);
  const safeDate = stripControlChars(date, 20);
  const safeEstimate = Math.min(MAX_MONEY_AMOUNT, Math.max(0, parseInt(estimate, 10) || 0));

  if (safeName.length < 2) {
    throw new Error('Vui lòng nhập họ tên hợp lệ (tối thiểu 2 ký tự)!');
  }
  if (!/^0\d{8,10}$/.test(cleanPhone)) {
    throw new Error('Số điện thoại không đúng định dạng (bắt đầu bằng 0, 9–11 số)!');
  }

  const fullAddress =
    safeDistrict && !safeAddress.toLowerCase().includes(safeDistrict.toLowerCase())
      ? `${safeAddress}, ${safeDistrict}`
      : safeAddress;

  const generatedCode = generateSecureCode('TD-', 8);
  const itemsText = buildWebBookingItemsText({
    serviceTitles,
    slot: safeSlot,
    date: safeDate,
    note: safeNote,
  });

  const { base } = await resolveApiBase();
  let serverRecord = null;
  let clientRejected = false;

  try {
    const res = await fetch(`${base}/api/public/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_code: generatedCode,
        customer_name: safeName,
        customer_phone: cleanPhone,
        district: safeDistrict,
        address: safeAddress,
        services: Array.isArray(serviceTitles) ? serviceTitles.slice(0, 15) : [],
        pickup_date: safeDate,
        pickup_slot: safeSlot,
        note: safeNote,
        estimate: safeEstimate,
        website_url: '',
      }),
    });

    if (res.status >= 400 && res.status < 500) {
      clientRejected = true;
      const errData = await res.json().catch(() => ({}));
      const defaultMsg =
        res.status === 429
          ? 'Thao tác quá nhanh, vui lòng thử lại sau ít phút!'
          : 'Thông tin đặt lịch chưa hợp lệ, vui lòng kiểm tra lại!';
      throw new Error(errData.error || defaultMsg);
    }

    if (res.ok) {
      serverRecord = await res.json();
    }
  } catch (err) {
    if (clientRejected) {
      throw err;
    }
    // Chỉ fallback sang hàng đợi cục bộ khi mất mạng hoặc lỗi máy chủ tạm thời (5xx)
  }

  const finalCode = serverRecord?.order_code || generatedCode;
  const isSynced = Boolean(serverRecord?.id);
  const bookingEntry = {
    localId: `local-${Date.now()}`,
    serverId: serverRecord?.id || null,
    syncedToServer: isSynced,
    code: finalCode,
    name: safeName,
    phone: cleanPhone,
    services,
    serviceTitles,
    date: safeDate,
    slot: safeSlot,
    district: safeDistrict,
    address: safeAddress,
    fullAddress,
    note: safeNote,
    items: serverRecord?.items || itemsText,
    estimate: safeEstimate,
    status: serverRecord?.status || 'WEB_BOOKING',
    createdAt: serverRecord?.created_at || new Date().toISOString(),
  };

  saveMyDeviceBooking(bookingEntry);

  if (!isSynced) {
    const all = getLocalWebBookings();
    all.unshift(bookingEntry);
    saveLocalWebBookings(all);
  } else {
    broadcastSyncEvent('aura-bookings-updated', 'BOOKINGS_UPDATED');
  }

  return bookingEntry;
}

export async function trackCustomerOrders(rawQuery) {
  const q = stripControlChars(rawQuery, 25);
  if (q.length < 4 || q.length > 25) return [];

  const normPhone = normalizePhone(q);
  const isFullPhone = /^0\d{8,10}$/.test(normPhone);
  const isOrderCode = /^[A-Za-z0-9-]{5,20}$/.test(q);
  if (!isFullPhone && !isOrderCode) {
    throw new Error(
      'Vui lòng nhập đầy đủ Số điện thoại (10 số) hoặc Mã đơn (VD: TD-xxxxxxxx, DHxxxxxx)!'
    );
  }

  const upperQ = q.toUpperCase();
  const { base } = await resolveApiBase();

  let serverOrders = [];
  let rateLimited = false;
  try {
    const res = await fetch(`${base}/api/public/bookings/track?q=${encodeURIComponent(q)}`);
    if (res.status === 429) {
      rateLimited = true;
      const errData = await res.json().catch(() => ({}));
      throw new Error(
        errData.error || 'Bạn đang tra cứu quá nhanh. Vui lòng đợi ít phút rồi thử lại!'
      );
    }
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        serverOrders = data.map((o) => ({
          ...o,
          customer_name: String(o.customer_name || '').includes('*')
            ? o.customer_name
            : maskPublicName(o.customer_name),
          customer_phone: String(o.customer_phone || '').includes('*')
            ? o.customer_phone
            : maskPublicPhone(o.customer_phone),
          address: String(o.address || '').includes('*')
            ? o.address
            : maskPublicAddress(o.address),
          items: sanitizePublicItems(o.items),
        }));
      }
    }
  } catch (err) {
    if (rateLimited) throw err;
  }

  const serverCodes = new Set(serverOrders.map((o) => String(o.order_code || '').toUpperCase()));
  const localMatches = getLocalWebBookings()
    .filter((b) => {
      const codeMatch = isOrderCode && String(b.code || '').toUpperCase() === upperQ;
      const phoneMatch = isFullPhone && normalizePhone(b.phone) === normPhone;
      return (codeMatch || phoneMatch) && !serverCodes.has(String(b.code || '').toUpperCase());
    })
    .map((b) => ({
      id: b.serverId || b.localId,
      order_code: b.code,
      customer_name: maskPublicName(b.name),
      customer_phone: maskPublicPhone(b.phone),
      address: maskPublicAddress(b.fullAddress || b.address),
      items: sanitizePublicItems(b.items || buildWebBookingItemsText(b)),
      total_amount: b.estimate || 0,
      status: b.status || 'WEB_BOOKING',
      created_at: b.createdAt,
      isLocalPending: !b.syncedToServer,
    }));

  return [...localMatches, ...serverOrders];
}

export function parseOrderMeta(rawItems = '', orderCode = '', status = '') {
  let str = String(rawItems || '').trim();
  const upperCode = String(orderCode || '').toUpperCase();
  const upperStatus = String(status || '').toUpperCase();

  let isAgent = false;
  let isWeb =
    upperStatus === 'WEB_BOOKING' ||
    upperCode.startsWith('TD-') ||
    upperCode.startsWith('WEB-') ||
    upperCode.startsWith('AURA-') ||
    str.includes('[WEB');

  if (str.includes('[ĐIỂM THU]')) {
    isAgent = true;
    str = str.replace(/\[ĐIỂM THU\]\s*/g, '');
  } else if (str.includes('[KHÁCH LẺ]')) {
    str = str.replace(/\[KHÁCH LẺ\]\s*/g, '');
  } else if (str.includes('[WEB ĐẶT LỊCH]')) {
    isWeb = true;
    str = str.replace(/\[WEB ĐẶT LỊCH\]\s*/g, '');
  } else if (str.includes('[WEB]')) {
    isWeb = true;
    str = str.replace(/\[WEB\]\s*/g, '');
  }

  let note = '';
  const noteSplit = str.split(/\s*(?:-\s*Ghi chú:|📝\s*Ghi chú:|\?\s*Ghi chú:)\s*/i);
  if (noteSplit.length > 1) {
    str = noteSplit[0].trim();
    note = noteSplit.slice(1).join(' · ').trim();
  }

  let schedule = '';
  if (str.includes('| Hẹn lấy:')) {
    const parts = str.split('| Hẹn lấy:');
    str = parts[0].trim();
    schedule = parts[1].trim();
  }

  return {
    isAgent,
    isWeb,
    source: isWeb ? 'WEB' : isAgent ? 'AGENT' : 'RETAIL',
    service: str || 'Giặt chăn & chăm sóc vải',
    schedule,
    note,
  };
}

export function mergeWebBookings(mysqlOrders = [], localBookings = []) {
  const mysqlCodes = new Set(mysqlOrders.map((o) => String(o.id || '').toUpperCase()));
  const fromMysql = mysqlOrders
    .filter((o) => {
      const meta = parseOrderMeta(o.items, o.id, o.status);
      return meta.isWeb;
    })
    .map((o) => {
      const meta = parseOrderMeta(o.items, o.id, o.status);
      return {
        key: `db-${o.db_id}`,
        db_id: o.db_id,
        localId: null,
        syncedToServer: true,
        code: o.id,
        name: o.name,
        phone: normalizePhone(o.phone),
        address: o.address,
        service: meta.service,
        schedule: meta.schedule,
        note: meta.note,
        rawItems: o.items,
        rawTotal: o.rawTotal,
        status: o.status,
        date: o.date,
        rawCreatedAt: o.rawCreatedAt,
      };
    });

  const unsyncedLocal = localBookings
    .filter((b) => !mysqlCodes.has(String(b.code || '').toUpperCase()))
    .map((b) => {
      const items = b.items || buildWebBookingItemsText(b);
      const meta = parseOrderMeta(items, b.code, b.status);
      return {
        key: b.localId || `local-${b.code}`,
        db_id: b.serverId || null,
        localId: b.localId,
        syncedToServer: Boolean(b.syncedToServer && b.serverId),
        code: b.code,
        name: b.name,
        phone: normalizePhone(b.phone),
        address: b.fullAddress || b.address,
        service: meta.service,
        schedule: meta.schedule || [b.slot, formatIsoToVN(b.date)].filter(Boolean).join(' · '),
        note: meta.note || b.note || '',
        rawItems: items,
        rawTotal: Number(b.estimate) || 0,
        status: b.status || 'WEB_BOOKING',
        date: formatIsoToVN(String(b.createdAt || '').slice(0, 10)),
        rawCreatedAt: b.createdAt,
      };
    });

  return [...unsyncedLocal, ...fromMysql].sort(
    (a, b) => new Date(b.rawCreatedAt || 0).getTime() - new Date(a.rawCreatedAt || 0).getTime()
  );
}

export function aggregateCustomersCRM(mysqlOrders = [], localBookings = []) {
  const map = new Map();
  const mysqlCodes = new Set(mysqlOrders.map((o) => String(o.id || '').toUpperCase()));

  const combinedRecords = [
    ...mysqlOrders.map((o) => ({
      recordId: `db-${o.db_id}`,
      db_id: o.db_id,
      code: o.id,
      name: o.name || 'Khách vãng lai',
      phone: normalizePhone(o.phone),
      address: o.address || '',
      items: o.items || '',
      rawTotal: Number(o.rawTotal) || 0,
      status: o.status || 'NEED_PICKUP',
      rawCreatedAt: o.rawCreatedAt,
      syncedToServer: true,
    })),
    ...localBookings
      .filter((b) => !mysqlCodes.has(String(b.code || '').toUpperCase()))
      .map((b) => ({
        recordId: b.localId || `local-${b.code}`,
        db_id: b.serverId || null,
        code: b.code,
        name: b.name || 'Khách đặt Web',
        phone: normalizePhone(b.phone),
        address: b.fullAddress || b.address || '',
        items: b.items || buildWebBookingItemsText(b),
        rawTotal: Number(b.estimate) || 0,
        status: b.status || 'WEB_BOOKING',
        rawCreatedAt: b.createdAt,
        syncedToServer: false,
      })),
  ];

  combinedRecords.forEach((rec) => {
    const meta = parseOrderMeta(rec.items, rec.code, rec.status);
    const key = rec.phone ? rec.phone : `NAME:${rec.name.trim().toLowerCase()}`;

    if (!map.has(key)) {
      map.set(key, {
        key,
        name: rec.name.trim(),
        phone: rec.phone,
        address: rec.address.trim(),
        addresses: rec.address.trim() ? [rec.address.trim()] : [],
        totalOrders: 0,
        webBookingsCount: 0,
        pendingWebBookings: 0,
        activeOrdersCount: 0,
        completedOrders: 0,
        totalSpent: 0,
        isAgent: false,
        isWebCustomer: false,
        lastOrderAt: rec.rawCreatedAt,
        history: [],
      });
    }

    const cus = map.get(key);
    if (rec.status !== 'CANCELLED') {
      cus.totalOrders += 1;
      cus.totalSpent += rec.rawTotal;
    }
    if (rec.status === 'COMPLETED') {
      cus.completedOrders += 1;
    } else if (rec.status !== 'CANCELLED') {
      cus.activeOrdersCount += 1;
    }
    if (meta.isWeb) {
      cus.isWebCustomer = true;
      cus.webBookingsCount += 1;
      if (rec.status === 'WEB_BOOKING') {
        cus.pendingWebBookings += 1;
      }
    }
    if (meta.isAgent) {
      cus.isAgent = true;
    }
    if (rec.address && rec.address.trim()) {
      const cleanAddr = rec.address.trim();
      if (!cus.address) cus.address = cleanAddr;
      if (!cus.addresses.includes(cleanAddr)) cus.addresses.push(cleanAddr);
    }
    if (
      rec.rawCreatedAt &&
      (!cus.lastOrderAt || new Date(rec.rawCreatedAt).getTime() > new Date(cus.lastOrderAt).getTime())
    ) {
      cus.lastOrderAt = rec.rawCreatedAt;
    }

    cus.history.push({
      ...rec,
      meta,
    });
  });

  const result = Array.from(map.values()).map((c) => ({
    ...c,
    isVip: !c.isAgent && (c.totalSpent >= 1000000 || c.totalOrders >= 5),
    history: c.history.sort(
      (a, b) => new Date(b.rawCreatedAt || 0).getTime() - new Date(a.rawCreatedAt || 0).getTime()
    ),
  }));

  return result.sort((a, b) => {
    if (a.pendingWebBookings !== b.pendingWebBookings) {
      return b.pendingWebBookings - a.pendingWebBookings;
    }
    if (a.isWebCustomer !== b.isWebCustomer && a.webBookingsCount > 0 && b.webBookingsCount === 0) {
      return -1;
    }
    return b.totalSpent - a.totalSpent;
  });
}