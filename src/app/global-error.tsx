"use client";

const button = { minHeight: 44, padding: "0 18px", border: 0, borderRadius: 10, background: "#1f2de6", color: "#fff", font: "inherit", fontWeight: 600, cursor: "pointer" };

/** The last resort, when even the frame of a page fails. Its styles are written here: an imported stylesheet would be loaded by every page. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const code = error instanceof Error && "digest" in error ? String(error.digest) : "";
  return (
    <html lang="en-IN">
      <body style={{ margin: 0, background: "#eef0f3", color: "#0b0c0e", font: "16px/1.5 system-ui, sans-serif" }}>
        <title>Something went wrong</title>
        <main role="alert" style={{ maxWidth: 420, margin: "0 auto", padding: "25vh 16px" }}>
          <h1 style={{ margin: 0, fontSize: 28, lineHeight: 1.2 }}>This page couldn&apos;t open</h1>
          <p style={{ margin: "8px 0 24px" }}>
            Try again in a moment.{code && <> If it keeps happening, send this code to whoever looks after the system: <b>{code}</b></>}
          </p>
          <button type="button" onClick={retry} style={button}>Try again</button>
        </main>
      </body>
    </html>
  );
}
