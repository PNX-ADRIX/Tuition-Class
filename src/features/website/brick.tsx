import type { CSSProperties, ReactNode } from "react";

/** How thick a tile is, in layers. */
const LAYERS = 7;

/** A tile with real thickness, for the parts of the page that the 3D scene doesn't draw. `Lean` turns it towards the pointer. */
export function Brick({ paint, ink, children }: { paint: string; ink: string; children: ReactNode }) {
  return (
    <div className="brick" style={{ "--paint": paint, "--on": ink } as CSSProperties}>
      {Array.from({ length: LAYERS }, (_, i) => <span key={i} className="brick__edge" style={{ "--deep": i + 1 } as CSSProperties} aria-hidden="true" />)}
      <div className="element__face">{children}</div>
    </div>
  );
}
