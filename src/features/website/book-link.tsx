/** The page's one main action. It always has the same words. */
export const BOOK = "Book a demo class";

export function BookLink({ to, large = false }: { to: string; large?: boolean }) {
  return <a className={large ? "btn btn--primary btn--xl" : "btn btn--primary"} href={to}>{BOOK}<Arrow /></a>;
}

/** The design kit draws the stem longer while the pointer is on the button. */
export function Arrow() {
  return (
    <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
      <path className="m-arrow__stem" d="M1 6h8" /><path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
    </svg>
  );
}
