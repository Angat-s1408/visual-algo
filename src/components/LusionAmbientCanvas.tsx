"use client";

import React, { useEffect, useRef } from "react";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  maroon: boolean;
}

/**
 * Lightweight 60fps pointer-reactive particle & flowing ribbon canvas
 * inspired by Lusion's spatial depth over a crisp white editorial surface.
 */
export function LusionAmbientCanvas({ subtle = false }: { subtle?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (
      typeof navigator !== "undefined" &&
      navigator.userAgent.toLowerCase().includes("jsdom")
    ) {
      return;
    }

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      return;
    }
    if (!ctx) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let rafId = 0;

    const pointer = {
      x: width * 0.65,
      y: height * 0.4,
      tx: width * 0.65,
      ty: height * 0.4,
      active: false,
    };

    const count = subtle ? 22 : 34;
    const particles: Particle[] = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.35,
      vy: (Math.random() - 0.5) * 0.35,
      radius: 1.4 + (idx % 4) * 0.8,
      alpha: subtle ? 0.14 + (idx % 3) * 0.06 : 0.22 + (idx % 4) * 0.08,
      maroon: idx % 3 === 0,
    }));

    function resize() {
      if (!canvas || !ctx) return;
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function onPointerMove(e: PointerEvent) {
      pointer.tx = e.clientX;
      pointer.ty = e.clientY;
      pointer.active = true;
    }

    function onPointerLeave() {
      pointer.active = false;
    }

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerleave", onPointerLeave);

    let time = 0;

    function renderFrame() {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      // Smooth pointer inertia
      pointer.x += (pointer.tx - pointer.x) * 0.06;
      pointer.y += (pointer.ty - pointer.y) * 0.06;

      // Soft organic pointer aura
      const auraRadius = subtle ? 260 : 340;
      const aura = ctx.createRadialGradient(
        pointer.x,
        pointer.y,
        0,
        pointer.x,
        pointer.y,
        auraRadius
      );
      aura.addColorStop(0, subtle ? "rgba(197, 138, 159, 0.11)" : "rgba(197, 138, 159, 0.18)");
      aura.addColorStop(0.55, subtle ? "rgba(74, 16, 40, 0.03)" : "rgba(74, 16, 40, 0.05)");
      aura.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, width, height);

      // Flowing sculptural Bezier contours
      const waveCount = subtle ? 2 : 3;
      for (let w = 0; w < waveCount; w += 1) {
        ctx.beginPath();
        const baseY = height * (0.32 + w * 0.22);
        const amp = (subtle ? 26 : 42) + w * 14;
        const pointerPullY = pointer.active
          ? (pointer.y - baseY) * 0.08 * (1 - w * 0.2)
          : 0;

        for (let x = 0; x <= width + 40; x += 40) {
          const distToPointer = Math.abs(x - pointer.x);
          const influence = Math.max(0, 1 - distToPointer / 360);
          const y =
            baseY +
            Math.sin(x * 0.0045 + time * (0.45 + w * 0.12) + w * 1.4) * amp +
            pointerPullY * influence;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        ctx.strokeStyle =
          w % 2 === 0
            ? subtle
              ? "rgba(197, 138, 159, 0.16)"
              : "rgba(197, 138, 159, 0.26)"
            : subtle
              ? "rgba(74, 16, 40, 0.06)"
              : "rgba(74, 16, 40, 0.1)";
        ctx.lineWidth = w === 0 ? 1.4 : 1;
        ctx.stroke();
      }

      // Physics-driven floating particles with subtle cursor repulsion/attraction
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        if (!reducedMotion) {
          const dx = pointer.x - p.x;
          const dy = pointer.y - p.y;
          const distSq = dx * dx + dy * dy;
          if (distSq > 1 && distSq < 48000) {
            const force = (1 - Math.sqrt(distSq) / 220) * 0.015;
            p.vx += dx * force * 0.02;
            p.vy += dy * force * 0.02;
          }

          p.vx *= 0.985;
          p.vy *= 0.985;
          p.x += p.vx + Math.sin(time * 0.5 + i) * 0.12;
          p.y += p.vy + Math.cos(time * 0.4 + i) * 0.12;

          if (p.x < -10) p.x = width + 10;
          if (p.x > width + 10) p.x = -10;
          if (p.y < -10) p.y = height + 10;
          if (p.y > height + 10) p.y = -10;
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.maroon
          ? `rgba(74, 16, 40, ${p.alpha})`
          : `rgba(197, 138, 159, ${p.alpha})`;
        ctx.fill();

        // Connect close particles delicately
        for (let j = i + 1; j < particles.length; j += 1) {
          const q = particles[j];
          const lx = p.x - q.x;
          const ly = p.y - q.y;
          const lDist = lx * lx + ly * ly;
          if (lDist < 15000) {
            const lineAlpha = (1 - lDist / 15000) * (subtle ? 0.08 : 0.14);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.strokeStyle = `rgba(197, 138, 159, ${lineAlpha})`;
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        }
      }

      if (!reducedMotion) {
        time += 0.016;
        rafId = window.requestAnimationFrame(renderFrame);
      }
    }

    renderFrame();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [subtle]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
}
