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
    const now = parts.find((part) => part.isIntersecting)?.target.id;
    if (now === undefined) return;
    for (const link of links) {
      if (link.hash === `#${now}`) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
  }, { rootMargin: "-50% 0px" });
  for (const part of document.querySelectorAll("main > section, footer")) watch.observe(part);
  return () => watch.disconnect();
}
