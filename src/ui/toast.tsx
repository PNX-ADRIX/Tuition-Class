"use client";

import { CheckCircle } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

const EVENT = "academy:say";

/** Shows a short confirmation at the bottom of the screen. */
export const say = (text: string) => window.dispatchEvent(new CustomEvent(EVENT, { detail: text }));

export function Toasts() {
  const [text, setText] = useState("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const show = (event: Event) => {
      setText((event as CustomEvent<string>).detail);
      clearTimeout(timer);
      timer = setTimeout(() => setText(""), 4000);
    };
    window.addEventListener(EVENT, show);
    return () => { window.removeEventListener(EVENT, show); clearTimeout(timer); };
  }, []);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-center lg:bottom-8">
      {text && (
        <p className="toast flex items-center gap-2 rounded-control bg-ink px-4 py-3 text-[15px] font-medium text-white">
          <CheckCircle size={20} weight="fill" aria-hidden />{text}
        </p>
      )}
    </div>
  );
}
