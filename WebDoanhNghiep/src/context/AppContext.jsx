import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Lenis from 'lenis';
import { gsap, ScrollTrigger } from '../lib/gsap';
import BookingModal from '../components/BookingModal';
import OrderTrackerModal from '../components/OrderTrackerModal';
import { SERVICES, buildPriceGroupsFromList, formatVND } from '../data/content';
import {
  fetchLivePublicPrices,
  fetchLivePublicSummary,
  fetchMyDeviceLatestOrder,
  getSyncedBrandConfig,
  getSyncedPriceList,
  subscribeCatalogSync,
  subscribeMyDeviceBooking,
} from '../lib/laundryApi';

const AppContext = createContext(null);

export function AppProvider({ children, onOpenAdmin }) {
  const [ready, setReady] = useState(true);
  const [lenis, setLenis] = useState(null);
  const [modal, setModal] = useState({ open: false, preset: null });
  const [tracker, setTracker] = useState({ open: false, query: '' });
  const [navigating, setNavigating] = useState(false);
  const [brand, setBrand] = useState(() => getSyncedBrandConfig());
  const [priceList, setPriceList] = useState(() => getSyncedPriceList());
  const [publicSummary, setPublicSummary] = useState(null);
  const [myDeviceOrder, setMyDeviceOrder] = useState(null);
  const [calcSelection, setCalcSelection] = useState({ lines: [], total: 0 });
  const veilRef = useRef(null);
  const busy = useRef(false);

  const refreshDeviceOrder = useCallback(async () => {
    const latest = await fetchMyDeviceLatestOrder();
    setMyDeviceOrder(latest);
    return latest;
  }, []);

  // Đồng bộ thương hiệu, bảng giá, thống kê hệ thống & đơn hàng riêng của thiết bị này
  useEffect(() => {
    fetchLivePublicPrices().then((livePrices) => {
      if (Array.isArray(livePrices) && livePrices.length > 0) {
        setPriceList(livePrices);
      }
    });
    fetchLivePublicSummary().then((summary) => {
      if (summary) setPublicSummary(summary);
    });
    refreshDeviceOrder();

    const unsubCatalog = subscribeCatalogSync(() => {
      setBrand(getSyncedBrandConfig());
      setPriceList(getSyncedPriceList());
    });
    const unsubDevice = subscribeMyDeviceBooking(() => {
      refreshDeviceOrder();
    });
    return () => {
      unsubCatalog();
      unsubDevice();
    };
  }, [refreshDeviceOrder]);

  useEffect(() => {
    if (typeof document !== 'undefined' && brand?.fullName) {
      document.title = `${brand.fullName} — Giặt Chăn Ga Gối Đệm & Quần Áo | ${brand.hotline}`;
    }
  }, [brand]);

  const priceGroups = useMemo(() => buildPriceGroupsFromList(priceList), [priceList]);

  // Tự động cập nhật mức giá "từ ... – ..." và tags trên 4 thẻ Dịch vụ nổi bật theo đúng bảng giá Admin
  const servicesCatalog = useMemo(() => {
    return SERVICES.map((svc) => {
      const grp = priceGroups.find((g) => g.id === svc.groupKey);
      if (!grp || grp.items.length === 0) return svc;
      const prices = grp.items.map((i) => i.price).filter((p) => p > 0);
      const minP = Math.min(...prices);
      const maxP = Math.max(...prices);
      const dynamicPrice =
        minP === maxP
          ? `${formatVND(minP)}/${grp.items[0].unit}`
          : `từ ${formatVND(minP)} – ${formatVND(maxP)}`;
      const dynamicTags = grp.items
        .slice(0, 3)
        .map((it) => `${it.name} ${Math.round(it.price / 1000)}k`);
      const livePriceLine = `Bảng giá hiện hành: ${grp.items
        .map((it) => `${it.name} (${formatVND(it.price)}/${it.unit})`)
        .join(' · ')}`;
      const dynamicDetails = [livePriceLine, ...(svc.details || []).slice(1)];
      return {
        ...svc,
        price: dynamicPrice,
        tags: dynamicTags.length > 0 ? dynamicTags : svc.tags,
        details: dynamicDetails,
      };
    });
  }, [priceGroups]);

  // ---------- Lenis + GSAP ticker ----------
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isTouchDevice = window.matchMedia('(hover: none), (pointer: coarse)').matches;
    window.scrollTo(0, 0);
    const l = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: !reduced && !isTouchDevice,
      syncTouch: false,
      wheelMultiplier: 1,
      touchMultiplier: 1,
    });
    l.scrollTo(0, { immediate: true, force: true });
    //l.stop(); // khoá cuộn trong lúc preloader chạy
    l.on('scroll', ScrollTrigger.update);
    const tick = (time) => l.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    setLenis(l);

    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener('load', refresh);
    document.fonts?.ready.then(refresh);

    return () => {
      gsap.ticker.remove(tick);
      window.removeEventListener('load', refresh);
      l.destroy();
    };
  }, []);

  useEffect(() => {
    if (ready && lenis) {
      lenis.start();
      requestAnimationFrame(() => ScrollTrigger.refresh());
    }
  }, [ready, lenis]);

  /**
   * Điều hướng mượt & êm tới section:
   * - Lấy toạ độ thật qua .pin-spacer để không bị lệch bởi các section đang pin (ProcessScroll / useStackOut).
   * - Khoảng cách gần: trượt êm.
   * - Khoảng cách xa (vượt qua nhiều section ghim/hiệu ứng): phủ màn mờ dịu 0.2s rồi hiện thẳng tại đích,
   *   tránh tình trạng trang lao nhanh qua hàng loạt hoạt cảnh gây rối mắt.
   */
  const scrollTo = useCallback(
    (target) => {
      if (busy.current) return;

      let targetY = 0;
      if (target === '#top' || target === 0) {
        targetY = 0;
      } else {
        const el = typeof target === 'string' ? document.querySelector(target) : target;
        if (!el) return;
        const layoutAnchor = el.closest?.('.pin-spacer') || el;
        targetY = Math.max(0, layoutAnchor.getBoundingClientRect().top + window.scrollY);
      }

      const distance = Math.abs(targetY - window.scrollY);
      if (distance < 8) return;

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const isLongJump = distance > window.innerHeight * 1.15;

      if (!isLongJump && !reduced) {
        setNavigating(true);
        if (lenis) {
          lenis.scrollTo(targetY, {
            duration: 1.05,
            easing: (t) => 1 - Math.pow(1 - t, 3),
            onComplete: () => setNavigating(false),
          });
        } else {
          window.scrollTo({ top: targetY, behavior: 'smooth' });
          setTimeout(() => setNavigating(false), 700);
        }
        return;
      }

      // Chuyển cảnh êm bằng màn sương mờ cho quãng cuộn xa
      const veil = veilRef.current;
      if (!veil) {
        if (lenis) lenis.scrollTo(targetY, { immediate: true, force: true });
        else window.scrollTo(0, targetY);
        ScrollTrigger.update();
        return;
      }

      busy.current = true;
      setNavigating(true);
      gsap.killTweensOf(veil);
      gsap.set(veil, { autoAlpha: 0, pointerEvents: 'auto' });

      gsap
        .timeline({
          onComplete: () => {
            gsap.set(veil, { pointerEvents: 'none' });
            busy.current = false;
            setNavigating(false);
          },
        })
        .to(veil, { autoAlpha: 1, duration: 0.22, ease: 'power2.out' })
        .add(() => {
          if (lenis) {
            lenis.scrollTo(targetY, { immediate: true, force: true });
          } else {
            window.scrollTo(0, targetY);
          }
          ScrollTrigger.update();
        })
        .to(veil, { autoAlpha: 0, duration: 0.32, delay: 0.04, ease: 'power2.inOut' });
    },
    [lenis]
  );

  // Mở / đóng hộp thoại đặt lịch êm ái, không bắn 2 tấm sóng lớn quét ngang màn hình gây choáng
  const openBooking = useCallback(
    (preset = null) => {
      lenis?.stop();
      setModal({ open: true, preset });
    },
    [lenis]
  );

  const closeBooking = useCallback(() => {
    setModal((m) => ({ ...m, open: false }));
    if (ready) lenis?.start();
  }, [lenis, ready]);

  const openTracker = useCallback(
    (initialQuery = '') => {
      setModal((m) => ({ ...m, open: false }));
      lenis?.stop();
      setTracker({ open: true, query: typeof initialQuery === 'string' ? initialQuery : '' });
    },
    [lenis]
  );

  const closeTracker = useCallback(() => {
    setTracker((t) => ({ ...t, open: false }));
    if (ready) lenis?.start();
  }, [lenis, ready]);

  const openAdmin = useCallback(() => {
    setModal({ open: false, preset: null });
    setTracker({ open: false, query: '' });
    onOpenAdmin?.();
  }, [onOpenAdmin]);

  const value = useMemo(
    () => ({
      ready,
      setReady,
      lenis,
      navigating,
      brand,
      priceList,
      priceGroups,
      servicesCatalog,
      publicSummary,
      myDeviceOrder,
      refreshDeviceOrder,
      calcSelection,
      setCalcSelection,
      scrollTo,
      openBooking,
      closeBooking,
      modal,
      openTracker,
      closeTracker,
      openAdmin,
    }),
    [
      ready,
      lenis,
      navigating,
      brand,
      priceList,
      priceGroups,
      servicesCatalog,
      publicSummary,
      myDeviceOrder,
      refreshDeviceOrder,
      calcSelection,
      scrollTo,
      openBooking,
      closeBooking,
      modal,
      openTracker,
      closeTracker,
      openAdmin,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <BookingModal open={modal.open} preset={modal.preset} onClose={closeBooking} />
      <OrderTrackerModal open={tracker.open} initialQuery={tracker.query} onClose={closeTracker} />
      {/* Lớp chuyển cảnh dịu nhẹ khi nhảy giữa các mục xa trên thanh menu */}
      <div
        ref={veilRef}
        aria-hidden="true"
        style={{ visibility: 'hidden', opacity: 0, pointerEvents: 'none' }}
        className="fixed inset-0 z-[45] bg-cream/92 backdrop-blur-md"
      />
    </AppContext.Provider>
  );
}

export const useApp = () => useContext(AppContext);
