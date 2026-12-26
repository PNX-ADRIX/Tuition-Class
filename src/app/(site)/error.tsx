"use client";

/** For the website's own pages, in the website's look. */
export default function WebsiteProblem({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main id="top">
      <section className="section grow" aria-labelledby="problem-h">
        <div className="wrap">
          <div className="section-head"><h1 id="problem-h" className="t-h2">This page couldn&apos;t open</h1><p>Please try again in a moment.</p></div>
          <div className="btn-row"><button type="button" className="btn btn--primary" onClick={retry}>Try again</button></div>
        </div>
      </section>
    </main>
  );
}
