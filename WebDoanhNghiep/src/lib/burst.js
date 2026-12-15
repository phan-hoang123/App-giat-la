/**
 * Hiệu ứng confetti + bong bóng xà phòng khi gửi form thành công.
 * Canvas tạm thời, tự huỷ sau ~3.5s. Không phụ thuộc thư viện ngoài.
 */
const COLORS = ['#2563EB', '#BFD7FF', '#FFFFFF', '#0B132B', '#93C5FD', '#7EE6C6'];

export function burst({ x, y } = {}) {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const W = window.innerWidth;
  const H = window.innerHeight;
  const ox = x ?? W / 2;
  const oy = y ?? H / 2;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  const canvas = document.createElement('canvas');
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '10000' });
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const parts = [];
  const mobile = W < 640;
  for (let i = 0; i < (mobile ? 70 : 120); i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3;
    const v = 6 + Math.random() * 11;
    parts.push({
      t: 'c',
      x: ox,
      y: oy,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      w: 6 + Math.random() * 7,
      h: 3 + Math.random() * 5,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.35,
      c: COLORS[(Math.random() * COLORS.length) | 0],
    });
  }
  for (let i = 0; i < (mobile ? 26 : 46); i++) {
    parts.push({
      t: 'b',
      x: ox + (Math.random() - 0.5) * 160,
      y: oy + (Math.random() - 0.5) * 40,
      vx: (Math.random() - 0.5) * 3,
      vy: -(1.5 + Math.random() * 4),
      s: 5 + Math.random() * 20,
      ph: Math.random() * Math.PI * 2,
      a: 1,
    });
  }

  const start = performance.now();
  const DURATION = 3400;
  let raf = 0;

  const frame = (now) => {
    const el = now - start;
    const fade = el > DURATION - 700 ? Math.max(0, (DURATION - el) / 700) : 1;
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      if (p.t === 'c') {
        p.vy += 0.28;
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.scale(1, Math.cos(p.r * 2));
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      } else {
        p.vy -= 0.015;
        p.ph += 0.06;
        p.x += p.vx * 0.6 + Math.sin(p.ph) * 0.8;
        p.y += p.vy;
        ctx.save();
        ctx.globalAlpha = 0.9 * fade;
        const g = ctx.createRadialGradient(p.x - p.s * 0.35, p.y - p.s * 0.35, p.s * 0.05, p.x, p.y, p.s);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.25, 'rgba(255,255,255,0.15)');
        g.addColorStop(0.8, 'rgba(147,187,255,0.25)');
        g.addColorStop(1, 'rgba(255,255,255,0.7)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.s, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
    }
    if (el < DURATION) raf = requestAnimationFrame(frame);
    else canvas.remove();
  };
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    canvas.remove();
  };
}
