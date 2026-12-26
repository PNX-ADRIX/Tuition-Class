import type { ReactNode } from "react";

/** A page to read: what it is about on the left, the text on the right. */
export function Reading({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <section className="section grow" aria-labelledby="page-h">
      <div className="wrap grid">
        <div className="section-head span-5"><h1 id="page-h" className="t-h2">{title}</h1><p>{intro}</p></div>
        <div className="reading span-6 start-7">{children}</div>
      </div>
    </section>
  );
}

export function Part({ title, children }: { title: string; children: ReactNode }) {
  return <div><h2>{title}</h2>{children}</div>;
}
