import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { gsap, ScrollTrigger } from './lib/gsap';
import Preloader from './components/Preloader';
import CustomCursor from './components/CustomCursor';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Marquee from './components/Marquee';
import Services from './components/Services';
import ProcessScroll from './components/ProcessScroll';
import BeforeAfter from './components/BeforeAfter';
import PricingCalculator from './components/PricingCalculator';
import Testimonials from './components/Testimonials';
import BookingSection from './components/BookingSection';
import Footer from './components/Footer';
import FloatingContact from './components/FloatingContact';
import AdminPortal from './admin/AdminPortal';

function checkIsAdminUrl() {
  if (typeof window === 'undefined') return false;
  return (
    window.location.pathname.startsWith('/admin') ||
    window.location.hash.startsWith('#/admin') ||
    window.location.hash === '#admin'
  );
}

let hasRevealedSiteOnce = false;

function Site({ skipIntro = false, jumpToBooking = false, onConsumedJump }) {
  const { setReady, scrollTo } = useApp();
  const shellRef = useRef(null);
  const [loading, setLoading] = useState(() => !skipIntro && !hasRevealedSiteOnce);

  useLayoutEffect(() => {
    if (!loading) {
      setReady(true);
      requestAnimationFrame(() => ScrollTrigger.refresh());
      return;
    }
    if (shellRef.current) {
      gsap.set(shellRef.current, { clipPath: 'circle(0px at 50% 50vh)' });
    }
  }, [loading, setReady]);

  useEffect(() => {
    if (jumpToBooking && !loading) {
      const t = setTimeout(() => {
        scrollTo('#dat-lich');
        onConsumedJump?.();
      }, 220);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [jumpToBooking, loading, scrollTo, onConsumedJump]);

  const reveal = () => {
    const el = shellRef.current;
    if (!el) return;
    hasRevealedSiteOnce = true;
    const r = Math.ceil(Math.hypot(window.innerWidth, window.innerHeight)) + 40;
    setTimeout(() => setReady(true), 450);
    gsap.to(el, {
      clipPath: `circle(${r}px at 50% 50vh)`,
      duration: 1.35,
      ease: 'expo.inOut',
      overwrite: true,
      onComplete: () => {
        gsap.set(el, { clearProps: 'clipPath' });
        el.style.clipPath = '';
        el.style.webkitClipPath = '';
        setLoading(false);
        requestAnimationFrame(() => ScrollTrigger.refresh());
      },
    });
  };

  return (
    <>
      {loading && <Preloader onReveal={reveal} />}
      <div ref={shellRef} className="relative z-10 bg-cream">
        <Navbar />
        <main>
          <Hero />
          <Marquee />
          <Services />
          <ProcessScroll />
          <BeforeAfter />
          <PricingCalculator />
          <Testimonials />
          <BookingSection />
        </main>
        <Footer />
      </div>
      <FloatingContact />
      <CustomCursor />
    </>
  );
}

export default function App() {
  const [isAdmin, setIsAdmin] = useState(checkIsAdminUrl);
  const [returnedFromAdmin, setReturnedFromAdmin] = useState(false);
  const [jumpToBooking, setJumpToBooking] = useState(false);

  useEffect(() => {
    const onPop = () => setIsAdmin(checkIsAdminUrl());
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('hashchange', onPop);
    };
  }, []);

  const openAdmin = useCallback(() => {
    window.history.pushState({}, '', '/admin');
    setIsAdmin(true);
  }, []);

  const backToSite = useCallback(() => {
    window.history.pushState({}, '', '/');
    setReturnedFromAdmin(true);
    setIsAdmin(false);
  }, []);

  const openBookingOnSite = useCallback(() => {
    window.history.pushState({}, '', '/#dat-lich');
    setReturnedFromAdmin(true);
    setJumpToBooking(true);
    setIsAdmin(false);
  }, []);

  if (isAdmin) {
    return (
      <AdminPortal
        onBackToSite={backToSite}
        onOpenBookingOnSite={openBookingOnSite}
      />
    );
  }

  return (
    <AppProvider onOpenAdmin={openAdmin}>
      <Site
        skipIntro={returnedFromAdmin}
        jumpToBooking={jumpToBooking}
        onConsumedJump={() => setJumpToBooking(false)}
      />
    </AppProvider>
  );
}
