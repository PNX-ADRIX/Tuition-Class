/** Shown only when a page takes longer than a moment. */
export default function Loading() {
  return (
    <div role="status" className="wait">
      <span className="sr-only">Loading</span>
      <div className="mb-7 h-9 w-52 rounded-control bg-ink/6" />
      <div className="h-72 rounded-panel bg-ink/4" />
    </div>
  );
}
