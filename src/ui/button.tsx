import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "./cn";

type Look = "main" | "plain" | "quiet" | "danger";
type Size = "md" | "sm";

const LOOKS: Record<Look, string> = {
  main: "bg-pen text-white hover:bg-pen-dark",
  plain: "border border-line-strong bg-sheet text-ink hover:border-ink/40 hover:bg-paper",
  quiet: "text-pen hover:bg-pen-wash",
  danger: "border border-bad/30 bg-sheet text-bad hover:border-bad hover:bg-bad-wash",
};
const SIZES: Record<Size, string> = {
  md: "min-h-11 px-4 text-[15px] sm:min-h-10",
  sm: "min-h-11 px-3 text-sm sm:min-h-8.5",
};

export const buttonClass = (look: Look = "main", size: Size = "md", className?: string) => cn(
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-control font-semibold whitespace-nowrap transition-[background-color,border-color,transform] duration-150 select-none active:scale-[0.98]",
  "aria-disabled:cursor-default aria-disabled:opacity-60 aria-disabled:active:scale-100", LOOKS[look], SIZES[size], className,
);

type Extra = { look?: Look; size?: Size };

export function LinkButton({ look, size, className, ...rest }: ComponentProps<typeof Link> & Extra) {
  return <Link {...rest} className={buttonClass(look, size, className)} />;
}

/** For files and other sites, which must not be fetched ahead of time. */
export function PlainLinkButton({ look, size, className, ...rest }: ComponentProps<"a"> & Extra) {
  return <a {...rest} className={buttonClass(look, size, className)} />;
}

export function Button({ look, size, className, type = "button", ...rest }: ComponentProps<"button"> & Extra) {
  return <button {...rest} type={type} className={buttonClass(look, size, className)} />;
}
