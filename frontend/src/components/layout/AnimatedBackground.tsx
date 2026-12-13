import React, { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
}

const NODE_COLORS = [
  'rgba(99, 102, 241, 0.42)',   // indigo/lavender
  'rgba(56, 189, 248, 0.45)',   // sky blue
  'rgba(45, 212, 191, 0.45)',   // turquoise
  'rgba(244, 114, 182, 0.38)',  // soft pink
  'rgba(251, 146, 60, 0.36)',   // peach
];

export const AnimatedBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const count = Math.min(30, Math.max(16, Math.floor((width * height) / 55000)));
    const particles: Particle[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      radius: 2 + Math.random() * 2.5,
      color: NODE_COLORS[i % NODE_COLORS.length],
    }));

    const onResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > width) p.vx *= -1;
        if (p.y < 0 || p.y > height) p.vy *= -1;

        // Draw network connections
        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 170) {
            const alpha = (1 - dist / 170) * 0.18;
            ctx.strokeStyle = `rgba(99, 102, 241, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }

        // Draw glowing light particle
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      {/* Floating Pastel Gradient Orbs */}
      <div
        className="animate-float-slow absolute -top-28 -left-24 h-96 w-96 rounded-full opacity-55 blur-3xl"
        style={{ background: 'radial-gradient(circle, #c4b5fd 0%, #93c5fd 60%, transparent 100%)' }}
      />
      <div
        className="animate-float-reverse absolute top-1/4 -right-24 h-[28rem] w-[28rem] rounded-full opacity-50 blur-3xl"
        style={{ background: 'radial-gradient(circle, #67e8f9 0%, #5eead4 55%, transparent 100%)' }}
      />
      <div
        className="animate-float-slow absolute bottom-10 left-1/3 h-80 w-80 rounded-full opacity-45 blur-3xl"
        style={{ background: 'radial-gradient(circle, #fbcfe8 0%, #fed7aa 65%, transparent 100%)' }}
      />
      <div
        className="animate-float-reverse absolute -bottom-24 right-1/4 h-96 w-96 rounded-full opacity-40 blur-3xl"
        style={{ background: 'radial-gradient(circle, #fda4af 0%, #ddd6fe 65%, transparent 100%)' }}
      />

      {/* Animated Network Connections & Light Particles */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Subtle Animated Abstract Waves */}
      <svg
        className="animate-wave-shift absolute bottom-0 left-0 w-[108%] opacity-45"
        viewBox="0 0 1440 220"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="waveGrad1" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#a5b4fc" stopOpacity="0.32" />
            <stop offset="50%" stopColor="#67e8f9" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#fda4af" stopOpacity="0.28" />
          </linearGradient>
          <linearGradient id="waveGrad2" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#5eead4" stopOpacity="0.25" />
            <stop offset="50%" stopColor="#c4b5fd" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#fdba74" stopOpacity="0.25" />
          </linearGradient>
        </defs>
        <path
          d="M0,120 C240,180 480,60 720,120 C960,180 1200,70 1440,130 L1440,220 L0,220 Z"
          fill="url(#waveGrad1)"
        />
        <path
          d="M0,155 C320,95 620,205 960,145 C1200,105 1340,165 1440,150 L1440,220 L0,220 Z"
          fill="url(#waveGrad2)"
        />
      </svg>
    </div>
  );
};
