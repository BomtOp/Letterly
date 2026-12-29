import { calm } from "./spring";

/** Bits of paper and the odd plane. They belong to nobody's page: each one is added, flies, and is gone again. */
const COLOURS = ["#FFD23F", "#27A8FF", "#FF6FB1", "#FF9330"];
export const playing = () => document.documentElement.dataset.play !== "off";
const quiet = () => calm() || !playing() || document.hidden;
const near = (n: number) => (Math.random() - 0.5) * 2 * n;

function put(css: string, html = "") {
  const e = document.createElement("i");
  e.ariaHidden = "true"; e.innerHTML = html;
  e.style.cssText = `position:fixed;z-index:90;pointer-events:none;${css}`;
  document.body.append(e);
  return e;
}
const gone = (e: HTMLElement, a: Animation) => { a.onfinish = a.oncancel = () => e.remove(); };

/** `up` is how hard it is thrown, and `lean` sends it to one side. */
export function burst(x: number, y: number, { n = 14, up = 150, lean = 0 }: { n?: number; up?: number; lean?: number } = {}) {
  if (quiet()) return;
  for (let i = 0; i < n; i++) {
    const s = 7 + Math.random() * 7, dx = near(up * 0.75) + lean, top = -up * (0.45 + Math.random() * 0.75), turn = near(700);
    const e = put(`left:${x - s / 2}px;top:${y - s / 2}px;width:${s}px;height:${s * (i % 3 ? 1.4 : 1)}px;border:1.5px solid #1B1830;border-radius:${i % 3 ? 2 : 99}px;background:${COLOURS[i % 4]}`);
    gone(e, e.animate([
      { transform: "none", easing: "cubic-bezier(.1,.7,.4,1)" },
      { transform: `translate(${dx * 0.7}px,${top}px) rotate(${turn * 0.5}deg)`, offset: 0.38, easing: "cubic-bezier(.5,0,.9,.6)" },
      { opacity: 1, offset: 0.8 },
      { transform: `translate(${dx}px,${top + up * 2.1}px) rotate(${turn}deg)`, opacity: 0 },
    ], { duration: 1000 + Math.random() * 500 }));
  }
}
/** Something went right: paper from both corners. */
export function cheer() { const up = Math.min(420, innerHeight * 0.5); burst(0, innerHeight, { n: 24, up, lean: innerWidth * 0.22 }); burst(innerWidth, innerHeight, { n: 24, up, lean: -innerWidth * 0.22 }); }
/** A letter is on its way: a plane crosses the window. */
export function takeOff() {
  if (quiet()) return;
  const w = innerWidth, h = innerHeight, e = put("left:-90px;top:0;width:78px", `<svg viewBox="-3 -3 84 78" stroke="#1B1830" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"><path d="M4 34 74 6 52 66 35 47z" fill="#fff"/><path d="M4 34l31 13" fill="none"/><path d="M74 6 35 47v18z" fill="#27A8FF"/></svg>`);
  gone(e, e.animate([
    { transform: `translate(0,${h * 0.8}px) rotate(8deg)`, easing: "cubic-bezier(.3,.2,.6,.8)" }, { transform: `translate(${w * 0.42}px,${h * 0.5}px) rotate(20deg)`, offset: 0.4, easing: "linear" },
    { transform: `translate(${w * 0.6}px,${h * 0.46}px) rotate(12deg)`, offset: 0.56, easing: "cubic-bezier(.4,.2,.7,.8)" }, { transform: `translate(${w + 190}px,${h * 0.06}px) rotate(-4deg)` },
  ], { duration: 1700 }));
}
