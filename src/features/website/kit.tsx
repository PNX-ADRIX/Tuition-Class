"use client";

import { useEffect } from "react";

const SCRIPTS = ["/assets/system.js", "/assets/motion/motion.js"];

/** The design kit's own scripts move parts of the page about (the menu, the two moments), so they start after React has read it. */
export function Kit() {
  useEffect(() => {
    for (const script of SCRIPTS) import(/* turbopackIgnore: true */ script).catch((error) => console.error(error));
    return markMenu();
  }, []);
  return null;
}

/** Marks the menu entry of the part that is in the middle of the screen. */
function markMenu() {
  const links = [...document.querySelectorAll<HTMLAnchorElement>(".nav__links .nav__link[href^='#']")];
  const watch = new IntersectionObserver((parts) => {
    const here = parts.filter((part) => part.isIntersecting).map((part) => `#${part.target.id}`);
    if (!here.length) return;
    const now = links.find((link) => here.includes(link.hash));
    for (const link of links) {
      if (link === now) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
  }, { rootMargin: "-50% 0px" });
  // Teachers and results are inside a section, so every part the menu names is watched too.
  const named = links.map((link) => document.getElementById(link.hash.slice(1))).filter((part) => part !== null);
  for (const part of new Set([...document.querySelectorAll("main > section, footer"), ...named])) watch.observe(part);
  return () => watch.disconnect();
}
