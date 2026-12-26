"use client";

import { useEffect, useRef } from "react";
import { Spring } from "./scene/spring";

/** How a thing stands: its middle, in parts of the stage from the stage's own middle, and its turn in degrees. */
type Pose = { x: number; y: number; turn: number; tilt: number; lean: number };
/** `from` is the place on the phone that its page comes out of, in parts of the phone. */
type Step = { phone: Pose; sheet: Pose; from: { x: number; y: number } };

/** The phone goes from side to side, and the page it shows comes off on the free side. */
const STEPS: Step[] = [
  { phone: { x: -0.27, y: 0, turn: 27, tilt: 7, lean: -3 }, sheet: { x: 0.14, y: -0.05, turn: -9, tilt: 3, lean: 1 }, from: { x: -0.22, y: -0.12 } },
  { phone: { x: 0.28, y: 0, turn: -27, tilt: 6, lean: 3 }, sheet: { x: -0.12, y: 0.04, turn: 9, tilt: 3, lean: -1 }, from: { x: 0.22, y: -0.12 } },
  { phone: { x: -0.27, y: 0, turn: 22, tilt: 9, lean: -4 }, sheet: { x: 0.14, y: 0.06, turn: -8, tilt: 4, lean: 1 }, from: { x: 0, y: -0.27 } },
  { phone: { x: 0.28, y: 0, turn: -20, tilt: 8, lean: 4 }, sheet: { x: -0.12, y: -0.02, turn: 8, tilt: 3, lean: -1 }, from: { x: 0, y: 0.28 } },
];

const clamp = (value: number) => Math.min(Math.max(value, 0), 1);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Moves the parents' section along with the page. The steps, the phone and its pages are in the markup; this only says where they stand. */
export function Tour() {
  const mark = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const section = mark.current!.closest("section")!;
    const pin = section.querySelector<HTMLElement>(".tour__pin")!;
    const stage = section.querySelector<HTMLElement>(".tour__stage")!;
    const phone = section.querySelector<HTMLElement>(".tour__phone")!;
    const steps = [...section.querySelectorAll<HTMLElement>(".tour__step")];
    const sheets = steps.map((step) => step.querySelector<HTMLElement>(".tour__sheet")!);
    const texts = steps.map((step) => step.querySelector<HTMLElement>(".tour__text")!);
    // The stylesheet decides whether there is room for it, and whether someone asked for less movement.
    const still = () => getComputedStyle(pin).position !== "sticky";

    const place = Object.fromEntries((["x", "y", "turn", "tilt", "lean"] as const).map((name) => [name, new Spring(STEPS[0].phone[name], 70, 13)])) as Record<keyof Pose, Spring>;
    const out = steps.map((_, i) => new Spring(i ? 0 : 1, 90, 15));
    const [across, along] = [new Spring(0, 60, 13), new Spring(0, 60, 13)];
    const pointer = { x: 0, y: 0 };
    let held: { from: number; start: number } | undefined;
    let byHand = 0;
    let [before, frame, seen, fresh] = [0, 0, -1, true];

    const run = (now: number) => {
      frame = requestAnimationFrame(run);
      const seconds = Math.min((now - before) / 1000, 0.05);
      before = now;
      const travel = section.offsetHeight - innerHeight;
      if (still() || travel <= 0) return;
      const p = clamp(-section.getBoundingClientRect().top / travel);
      const step = Math.min(Math.floor(p * steps.length), steps.length - 1);
      const within = p * steps.length - step;
      const [width, height] = [stage.clientWidth, stage.clientHeight];
      // On a phone's own screen the page has no room beside the phone, so it stands before it, at the foot of the stage.
      const tight = sheets[0].offsetWidth > width * 0.85;
      const pose = STEPS[step].phone;

      let moving = fresh || p !== seen;
      [fresh, seen] = [false, p];
      // There the steps share one place, and the phone rises into what a shorter text leaves free.
      const spare = tight ? Math.max(...texts.map((text) => text.offsetHeight)) - texts[step].offsetHeight : 0;
      for (const name of ["x", "y", "tilt", "lean"] as const) moving = place[name].step(pose[name] - (name === "y" ? (spare * 0.9) / height : 0), seconds) || moving;
      // It keeps turning a little while a step is read, and follows the hand that holds it.
      if (held) { place.turn.value = held.from + byHand; place.turn.speed = 0; moving = true; } else moving = place.turn.step(pose.turn + (within - 0.5) * 9, seconds) || moving;
      moving = across.step(pointer.x, seconds) || moving;
      moving = along.step(pointer.y, seconds) || moving;
      // The next page waits until the last one has nearly gone back into the phone.
      steps.forEach((_, i) => { const free = i === step && out.every((one, k) => k === i || one.value < 0.4); moving = out[i].step(free ? 1 : 0, seconds) || (i === step && !free) || moving; });
      if (!moving) return;

      const depth = Math.max(width * 2.1, 900);
      const [wide, tall] = [phone.offsetWidth, phone.offsetHeight];
      const at = { x: place.x.value * width * (tight ? 0.6 : 1), y: place.y.value * height + (tight ? (tall - height) / 2 + 14 : 0) };
      phone.style.transform = `translate3d(${at.x + across.value * 10}px, ${at.y + along.value * 8}px, 0) perspective(${depth}px) rotateX(${place.tilt.value - along.value * 5}deg) rotateY(${place.turn.value + across.value * 9}deg) rotateZ(${place.lean.value}deg)`;
      const middle = { x: stage.offsetLeft + width / 2, y: stage.offsetTop + height / 2 };
      sheets.forEach((sheet, i) => {
        const t = out[i].value;
        const { sheet: goal, from } = STEPS[i];
        // It stays a solid thing nearly all the way back into the phone.
        const shown = clamp(t * 3.2 - 0.25);
        sheet.style.opacity = String(shown);
        sheet.style.visibility = shown ? "visible" : "hidden";
        if (!shown) return;
        const drift = i === step ? (0.5 - within) * height * 0.035 : 0;
        // Out of the phone and nearer, and the nearer thing moves more with the pointer.
        const size = tight ? Math.min((height * 0.74) / sheet.offsetHeight, 1) : 1;
        const [toX, toY] = tight ? [0, (height - sheet.offsetHeight * size) / 2 - 10] : [goal.x * width, goal.y * height + drift];
        const x = middle.x + mix(at.x + from.x * wide, toX, t) + across.value * 26, y = middle.y + mix(at.y + from.y * tall, toY, t) + along.value * 16;
        sheet.style.transform = `translate(-50%, -50%) translate3d(${x}px, ${y}px, 0) perspective(${depth}px) rotateX(${goal.tilt - along.value * 3}deg) rotateY(${mix(place.turn.value, goal.turn, t) + across.value * 6}deg) rotateZ(${goal.lean * t}deg) scale(${mix(0.36, size, t)})`;
      });
      steps.forEach((one, i) => {
        one.toggleAttribute("data-on", i === step);
        one.style.setProperty("--read", String(i < step ? 1 : i > step ? 0 : within));
      });
      phone.dataset.step = String(step);
    };

    const listening = new AbortController();
    const { signal } = listening;
    const watch = new IntersectionObserver(([{ isIntersecting }]) => {
      cancelAnimationFrame(frame);
      if (isIntersecting) { before = performance.now(); fresh = true; frame = requestAnimationFrame(run); }
    }, { rootMargin: "20% 0px" });
    watch.observe(section);
    addEventListener("resize", () => { fresh = true; }, { signal });

    pin.addEventListener("pointermove", (event) => {
      if (event.pointerType === "mouse") Object.assign(pointer, { x: (event.clientX / innerWidth) * 2 - 1, y: (event.clientY / innerHeight) * 2 - 1 });
      if (held) byHand = (event.clientX - held.start) * 0.55;
    }, { signal });
    pin.addEventListener("pointerleave", () => Object.assign(pointer, { x: 0, y: 0 }), { signal });
    phone.addEventListener("pointerdown", (event) => { held = { from: place.turn.value, start: event.clientX }; byHand = 0; phone.setPointerCapture(event.pointerId); }, { signal });
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"] as const) phone.addEventListener(name, () => { held = undefined; }, { signal });

    // A step that is clicked, or reached with the keyboard, comes to the front.
    const go = (i: number) => {
      const travel = section.offsetHeight - innerHeight;
      if (!still() && travel > 0) scrollTo({ top: scrollY + section.getBoundingClientRect().top + ((i + 0.5) / steps.length) * travel, behavior: "smooth" });
    };
    steps.forEach((step, i) => {
      step.addEventListener("click", (event) => { if (!(event.target as Element).closest("a")) go(i); }, { signal });
      step.addEventListener("focusin", () => { if (!step.hasAttribute("data-on")) go(i); }, { signal });
    });

    return () => { listening.abort(); watch.disconnect(); cancelAnimationFrame(frame); };
  }, []);
  return <span ref={mark} hidden />;
}
