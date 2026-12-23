"use client";

import { useEffect, useRef } from "react";

const GAP = 13;
const REACH = 150;

/**
 * The hero's halftone field: dots grow towards the sides, breathe slowly, and
 * swell around the pointer. Touch screens get the same dots from CSS, and a
 * canvas only once a finger lands: making one can block a phone for 300 ms, and
 * breathing would keep it busy. Still for people who ask for less motion.
 */
export function DotField({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Both, because some Android phones claim they can hover.
    const breathes = matchMedia("(hover: hover) and (pointer: fine)").matches;
    let ctx: CanvasRenderingContext2D | null = null;
    const pointer = { x: -999, y: -999, pull: 0, wanted: 0 };
    let width = 0;
    let height = 0;
    let frame = 0;
    let visible = true;
    /** Moves only while drawing, so a pause doesn't make the dots jump. */
    let clock = 0;
    let last = 0;

    const draw = () => {
      if (!ctx) return;
      pointer.pull += (pointer.wanted - pointer.pull) * 0.08;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#fff";
      for (let y = GAP / 2; y < height; y += GAP)
        for (let x = GAP / 2; x < width; x += GAP) {
          const side = Math.abs(x / width - 0.5) * 2;
          const rise = Math.sin((Math.PI * y) / height);
          const wave = Math.sin(x / 90 + y / 60 + clock / 1400) * 0.2 + 0.8;
          const near = Math.max(
            0,
            1 - Math.hypot(x - pointer.x, y - pointer.y) / REACH,
          );
          const rest = breathes ? side ** 2 * rise * wave * 1.7 : 0;
          const size = rest + near * pointer.pull * 3;
          if (size < 0.35) continue;
          ctx.globalAlpha = Math.min(0.75, 0.22 + size * 0.2);
          ctx.beginPath();
          ctx.arc(x, y, size, 0, 7);
          ctx.fill();
        }
    };
    const loop = (time: number) => {
      clock += Math.min(50, time - last);
      last = time;
      draw();
      const busy = breathes || pointer.wanted || pointer.pull > 0.01;
      frame = visible && busy ? requestAnimationFrame(loop) : 0;
    };
    const wake = () => {
      if (visible && !frame) frame = requestAnimationFrame(loop);
    };
    const fit = () => {
      ctx = canvas.getContext("2d");
      if (!ctx) return;
      const box = canvas.getBoundingClientRect();
      const ratio = Math.min(devicePixelRatio, 2);
      width = box.width;
      height = box.height;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    };
    const move = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer.x = e.clientX - box.left;
      pointer.y = e.clientY - box.top;
      pointer.wanted = pointer.y < box.height ? 1 : 0;
      if (!pointer.wanted) return;
      if (!ctx) size.observe(canvas);
      wake();
    };
    const leave = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") pointer.wanted = 0;
    };

    const size = new ResizeObserver(fit);
    if (breathes) size.observe(canvas);
    if (still) return () => size.disconnect();

    const sight = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      if (breathes) wake();
    });
    sight.observe(canvas);
    const watched = [
      ["pointerdown", move],
      ["pointermove", move],
      ["pointerup", leave],
      ["pointercancel", leave],
    ] as const;
    for (const [type, act] of watched)
      window.addEventListener(type, act, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      sight.disconnect();
      for (const [type, act] of watched) window.removeEventListener(type, act);
    };
  }, []);
  return (
    <div aria-hidden className={className}>
      <div className="resting-dots" />
      <canvas ref={ref} className="absolute inset-0 size-full" />
    </div>
  );
}
