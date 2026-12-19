import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { ScrollTrigger } from './lib/gsap';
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

function Site({ jumpToBooking = false, onConsumedJump }) {
  const { setReady, scrollTo } = useApp();

  useLayoutEffect(() => {
    setReady(true);
    const raf = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => cancelAnimationFrame(raf);
  }, [setReady]);

  useEffect(() => {
    if (jumpToBooking) {
      const t = setTimeout(() => {
        scrollTo('#dat-lich');
        onConsumedJump?.();
      }, 220);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [jumpToBooking, scrollTo, onConsumedJump]);

  return (
    <>
      <div className="relative z-10 bg-cream">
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
    setIsAdmin(false);
  }, []);

  const openBookingOnSite = useCallback(() => {
    window.history.pushState({}, '', '/#dat-lich');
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
        jumpToBooking={jumpToBooking}
        onConsumedJump={() => setJumpToBooking(false)}
      />
    </AppProvider>
  );
}