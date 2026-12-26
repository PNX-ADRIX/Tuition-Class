"use client";

import { useEffect } from "react";

const SCRIPTS = ["/assets/system.js", "/assets/motion/motion.js"];

/** The design kit's own scripts move parts of the page about (the menu, the first screen's entrance), so they start after React has read it. */
export function Kit() {
  useEffect(() => {
    for (const script of SCRIPTS) import(/* turbopackIgnore: true */ script).catch((error) => console.error(error));
    return markMenu();
  }, []);
  return null;
}

/** Marks the menu entry of the part being read: the last one that has reached the top quarter of the screen. */
function markMenu() {
  const links = [...document.querySelectorAll<HTMLAnchorElement>(".nav__links .nav__link[href^='#']")];
  // Teachers and results are inside a section, so every part the menu names counts too.
  const named = links.map((link) => document.getElementById(link.hash.slice(1))).filter((part) => part !== null);
  const parts = [...new Set([...document.querySelectorAll("main > section, footer"), ...named])];
  const watch = new IntersectionObserver(() => {
    const tops = parts.map((part) => ({ id: part.id, top: part.getBoundingClientRect().top }));
    const now = tops.filter((part) => part.top <= innerHeight / 4).sort((a, b) => a.top - b.top).at(-1);
    for (const link of links) {
      if (link.hash === `#${now?.id}`) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
  }, { rootMargin: "-25% 0px -75%" });
  for (const part of parts) watch.observe(part);
  return () => watch.disconnect();
}
