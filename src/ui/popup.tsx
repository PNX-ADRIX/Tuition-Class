"use client";

import { X } from "@phosphor-icons/react";
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { buttonClass } from "./button";

const Close = createContext<(() => void) | null>(null);
/** Lets a form inside a popup close it once it has saved. */
export const useClosePopup = () => useContext(Close);

type Props = {
  label: ReactNode; title: string; children: ReactNode; look?: Parameters<typeof buttonClass>[0]; size?: Parameters<typeof buttonClass>[1];
  className?: string;
};

/** What gets filled in first. For a few choices that's the chosen one. */
function firstField(popup: HTMLElement) {
  const field = popup.querySelector<HTMLInputElement>("input:enabled:not([type=hidden]), select:enabled, textarea:enabled");
  return field?.type === "radio" ? popup.querySelector<HTMLInputElement>(`input[name="${field.name}"]:checked`) ?? field : field;
}

/** A button that opens its content in a dialog. The content starts fresh each time. */
export function Popup({ label, title, children, look = "plain", size, className }: Props) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const close = () => dialog.current?.close();

  useEffect(() => {
    const popup = dialog.current;
    if (!open || !popup) return;
    // Gives the focus to the popup itself instead of its close button.
    popup.autofocus = true;
    popup.showModal();
    // Not on a touch screen, where the keyboard would come up and cover the popup.
    if (window.matchMedia("(pointer: fine)").matches) firstField(popup)?.focus();
  }, [open]);

  return (
    <>
      <button type="button" className={buttonClass(look, size, className)} onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <dialog
          ref={dialog} aria-labelledby={titleId} onClose={() => setOpen(false)}
          onClick={(event) => { if (event.target === event.currentTarget) close(); }}
          className="popup m-auto w-full max-w-lg bg-sheet p-0 text-ink outline-none max-sm:mx-0 max-sm:mt-auto max-sm:mb-0 max-sm:max-w-none"
        >
          <div className="p-5 text-left font-normal whitespace-normal sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <h2 id={titleId} className="text-lg leading-snug font-semibold">{title}</h2>
              <button type="button" onClick={close} aria-label="Close" className="-m-2 grid size-10 shrink-0 cursor-pointer place-items-center rounded-control text-soft hover:bg-paper hover:text-ink">
                <X size={18} weight="bold" aria-hidden />
              </button>
            </div>
            <Close value={close}>{children}</Close>
          </div>
        </dialog>
      )}
    </>
  );
}
