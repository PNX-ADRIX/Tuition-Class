"use client";

import { useEffect, useRef } from "react";

const clamp = (value: number) => Math.min(Math.max(value, -1), 1);

/** Turns the tiles of its section towards the pointer. The stylesheet does the movement, and leaves it out for anyone who asked for less. */
export function Lean() {
  const mark = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const section = mark.current!.closest<HTMLElement>("section, footer")!;
    const bricks = [...section.querySelectorAll<HTMLElement>(".brick")];
    const listening = new AbortController();
    let frame = 0;
    const lean = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        // The place of the tile's box, which doesn't turn: measuring the tile itself would chase its own movement.
        for (const brick of bricks) {
          const box = brick.parentElement!.getBoundingClientRect();
          const [x, y] = [event.clientX - box.left - brick.offsetWidth / 2, event.clientY - box.top - brick.offsetHeight / 2];
          brick.style.setProperty("--x", clamp(x / 460).toFixed(3));
          brick.style.setProperty("--y", clamp(y / 420).toFixed(3));
        }
      });
    };
    const rest = () => { cancelAnimationFrame(frame); for (const brick of bricks) { brick.style.removeProperty("--x"); brick.style.removeProperty("--y"); } };
    section.addEventListener("pointermove", lean, { signal: listening.signal });
    section.addEventListener("pointerleave", rest, { signal: listening.signal });
    return () => { listening.abort(); rest(); };
  }, []);
  return <span ref={mark} hidden />;
}
