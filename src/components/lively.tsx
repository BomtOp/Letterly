"use client";
import { useEffect, useRef } from "react";
import { burst } from "@/lib/burst";
import { calm, clamp, clock, spring } from "@/lib/spring";
import { cn } from "@/lib/utils";

/**
 * A place that notices the pointer. Inside it, anything with `data-depth` slides by that many pixels, anything with
 * `data-tilt` turns by that many degrees, and the small people look where the pointer is. A mouse only: a finger scrolls.
 */
export function Lively({ className, children, ...props }: React.ComponentProps<"div">) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current!;
    // Things that bob about only do so while they can be seen.
    const seen = new IntersectionObserver(([e]) => { el.dataset.on = String(e.isIntersecting); });
    seen.observe(el);
    if (calm() || !matchMedia("(hover: hover)").matches) return () => seen.disconnect();
    const x = spring(0, 0.7), y = spring(0, 0.7);
    const all = (q: string) => [...el.querySelectorAll<HTMLElement>(q)];
    const deep = all("[data-depth]").map((e) => [e, Number(e.dataset.depth)] as const), tilt = all("[data-tilt]").map((e) => [e, Number(e.dataset.tilt)] as const);
    const faces = all(".fig").map((e) => ({ e, look: e.querySelector<SVGGElement>(".fig-look")!, x: 0, y: 0 }));
    const c = clock([x, y], () => {
      for (const [e, d] of deep) e.style.transform = `translate3d(${(-x.x * d).toFixed(2)}px,${(-y.x * d).toFixed(2)}px,0)`;
      for (const [e, d] of tilt) e.style.transform = `rotateX(${(-y.x * d).toFixed(2)}deg) rotateY(${(x.x * d).toFixed(2)}deg)`;
    });
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      x.to = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1); y.to = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      for (const f of faces) { const b = f.e.getBoundingClientRect(), dx = e.clientX - b.left - b.width / 2, dy = e.clientY - b.top - b.height * 0.44, far = Math.hypot(dx, dy) || 1, by = Math.min(5, far / 14); f.x = (dx / far) * by; f.y = (dy / far) * by; }
      for (const f of faces) f.look.setAttribute("transform", `translate(${f.x.toFixed(1)} ${f.y.toFixed(1)})`);
      c.wake();
    };
    const leave = () => { x.to = y.to = 0; for (const f of faces) f.look.removeAttribute("transform"); c.wake(); };
    el.addEventListener("pointermove", move, { passive: true }); el.addEventListener("pointerleave", leave);
    return () => { seen.disconnect(); c.stop(); el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, []);
  return <div ref={box} data-on="true" className={cn("lively", className)} {...props}>{children}</div>;
}

/** Something you can pick up and throw. It swings back to its place. A tap makes it jump, and bits fly unless a button around it has its own idea. */
export function Loose({ children, className }: { children: React.ReactNode; className?: string }) {
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const e = el.current!;
    const x = spring(0, 0.55, 0.45), y = spring(0, 0.55, 0.45);
    const draw = () => { e.style.transform = `translate3d(${x.x.toFixed(1)}px,${y.x.toFixed(1)}px,0) rotate(${clamp(x.x / 9, -28, 28).toFixed(1)}deg)`; };
    const c = clock([x, y], draw);
    let from: { px: number; py: number; id: number; cx: number; cy: number } | null = null, trail: { t: number; x: number; y: number }[] = [], far = 0;
    const down = (p: PointerEvent) => { if (p.button) return; c.stop(); e.setPointerCapture(p.pointerId); from = { px: p.clientX - x.x, py: p.clientY - y.x, id: p.pointerId, cx: p.clientX, cy: p.clientY }; trail = []; far = 0; e.dataset.held = "true"; };
    const move = (p: PointerEvent) => {
      if (!from || p.pointerId !== from.id) return;
      x.x = x.to = p.clientX - from.px; y.x = y.to = p.clientY - from.py; x.v = y.v = 0; far = Math.max(far, Math.hypot(p.clientX - from.cx, p.clientY - from.cy));
      trail = [...trail.slice(-4), { t: p.timeStamp, x: x.x, y: y.x }];
      draw();
    };
    const up = (p: PointerEvent) => {
      if (!from || p.pointerId !== from.id) return;
      from = null; delete e.dataset.held;
      const a = trail[0], b = trail.at(-1);
      const tapped = far < 6 && p.type === "pointerup";
      if (tapped && !e.closest("button")) burst(p.clientX, p.clientY, { n: 9, up: 90 });
      if (calm()) { x.x = y.x = x.to = y.to = 0; draw(); return; }
      if (!tapped && a && b && b.t > a.t && p.timeStamp - b.t < 80) { const s = (b.t - a.t) / 1000; x.v = clamp((b.x - a.x) / s, -2600, 2600); y.v = clamp((b.y - a.y) / s, -2600, 2600); }
      else if (tapped) y.v = -420;
      x.to = y.to = 0; c.wake();
    };
    // Thrown, not pressed.
    const click = (c: MouseEvent) => { if (c.detail && far >= 6) { c.stopPropagation(); c.preventDefault(); } };
    e.addEventListener("click", click); e.addEventListener("pointerdown", down); e.addEventListener("pointermove", move); e.addEventListener("pointerup", up); e.addEventListener("pointercancel", up);
    return () => { c.stop(); e.removeEventListener("click", click); e.removeEventListener("pointerdown", down); e.removeEventListener("pointermove", move); e.removeEventListener("pointerup", up); e.removeEventListener("pointercancel", up); };
  }, []);
  return <span ref={el} className={cn("loose block cursor-grab touch-pan-y select-none data-held:cursor-grabbing", className)}>{children}</span>;
}
