"use client";

import { useState, type CSSProperties } from "react";
import type { NameTile } from "./name-tiles";
import { NAME_LOOKS } from "./scene/looks";

/** The academy's name in tiles. Each one is a button that turns over, one at a time, with or without the 3D that draws over it. */
export function Elements({ tiles }: { tiles: NameTile[] }) {
  const [turned, setTurned] = useState<number>();
  return (
    <ul className="elements">
      {tiles.map((tile, i) => {
        const { paint, ink } = NAME_LOOKS[i % NAME_LOOKS.length];
        return (
          <li key={tile.symbol}>
            <button type="button" className="element" style={{ "--paint": paint, "--on": ink } as CSSProperties} aria-pressed={turned === i} onClick={() => setTurned(turned === i ? undefined : i)}>
              <span className="element__face" aria-hidden={turned === i}>
                <span>{tile.number}</span>
                <span className="element__mass">{tile.mass}</span>
                <span className="element__symbol">{tile.symbol}</span>
                <span className="element__name">{tile.name}</span>
              </span>
              <span className="element__face element__face--back" aria-hidden={turned !== i}>
                <b>{tile.name}</b>
                <span className="element__fact">{tile.fact}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
