"use client";

import { useEffect, useRef } from "react";
import type { NameTile } from "./name-tiles";
import type { Week } from "./week-table";

/** Opens the course that the address names, such as #course-3, and shows it with the week beside it. */
function openNamed(main: HTMLElement) {
  const course = /^#course-\d+$/.test(location.hash) && main.querySelector<HTMLDetailsElement>(`details${location.hash}`);
  if (!course) return;
  course.open = true;
  const section = course.closest("section")!;
  (section.offsetHeight <= innerHeight * 1.05 ? section : course).scrollIntoView();
}

/** In the plain table, the classes of the other courses step back. */
function markOthers(main: HTMLElement) {
  const open = main.querySelector<HTMLElement>(".courses details[open]")?.dataset.course;
  for (const lesson of main.querySelectorAll<HTMLElement>(".week__table .lesson")) lesson.toggleAttribute("data-other", Boolean(open) && lesson.dataset.course !== open);
}

/**
  The canvas behind the first two parts of the page. The page is complete without it: the scene only takes over the look of its tiles,
  when the page has been read, the computer can draw it, and nobody asked for less movement.
*/
export function Stage({ tiles, week }: { tiles: NameTile[]; week: Week }) {
  const pin = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const holder = pin.current!;
    const main = holder.closest("main")!;
    const listening = new AbortController();
    const { signal } = listening;
    let stop: (() => void) | undefined;
    openNamed(main);
    addEventListener("hashchange", () => openNamed(main), { signal });
    main.addEventListener("toggle", () => markOthers(main), { capture: true, signal });
    /** Once the page is in front again, and a second later, so that the graphics card is back. */
    const soon = (act: () => void) => {
      const wait = () => { setTimeout(() => { if (!signal.aborted) act(); }, 1000); };
      if (document.hidden) document.addEventListener("visibilitychange", wait, { once: true, signal }); else wait();
    };
    const begin = (tries: number) => {
      const lost = () => { stop = undefined; if (tries > 1) soon(() => begin(tries - 1)); };
      Promise.all([import("./scene/scene"), document.fonts.ready])
        .then(([{ startScene }]) => (signal.aborted ? undefined : startScene({ main, holder, tiles, week, lost })))
        .then((end) => { if (signal.aborted) end?.(); else stop = end; })
        .catch((error) => console.warn("The page keeps its flat tiles, because the 3D could not start.", error));
    };
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) begin(3);
    return () => { listening.abort(); stop?.(); };
  }, [tiles, week]);
  return <div className="scenery" data-alone={week.slots.length ? undefined : ""} aria-hidden="true"><div className="scenery__pin" ref={pin} /></div>;
}
