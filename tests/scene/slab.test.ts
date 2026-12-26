import { type BufferGeometry, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { slab } from "@/features/website/scene/slab";

const block = slab({ width: 1, height: 1.2, depth: 0.3, corner: 0.09, edge: 0.03 });
const read = (from: BufferGeometry, name: string, i: number) => new Vector3().fromBufferAttribute(from.getAttribute(name), i);

describe("a tile's shape", () => {
  it("is as large as asked", () => {
    block.computeBoundingBox();
    const size = block.boundingBox!.getSize(new Vector3());
    expect([size.x, size.y, size.z]).toEqual([expect.closeTo(1, 5), expect.closeTo(1.2, 5), expect.closeTo(0.3, 5)]);
  });

  it("is closed, and every side of it looks outwards", () => {
    const index = block.getIndex()!;
    const sides = new Map<string, number>();
    for (let i = 0; i < index.count; i += 3) {
      const corners = [0, 1, 2].map((k) => index.getX(i + k));
      const [a, b, c] = corners.map((k) => read(block, "position", k));
      const out = b.clone().sub(a).cross(c.clone().sub(a));
      if (out.length() > 1e-9) for (const k of corners) expect(out.dot(read(block, "normal", k))).toBeGreaterThan(0);
      const names = [a, b, c].map((p) => p.toArray().map((n) => n.toFixed(5)).join());
      for (let k = 0; k < 3; k++) { const [from, to] = [names[k], names[(k + 1) % 3]]; if (from !== to) { sides.set(`${from}>${to}`, (sides.get(`${from}>${to}`) ?? 0) + 1); } }
    }
    for (const side of sides.keys()) expect(sides.has(side.split(">").reverse().join(">"))).toBe(true);
  });

  it("wears the left half of its picture in front and the right half behind, each to be read from its own side", () => {
    const [position, uv] = [block.getAttribute("position"), block.getAttribute("uv")];
    for (let i = 0; i < position.count; i++) {
      const flat = Math.abs(read(block, "normal", i).z);
      if (flat < 0.999) continue;
      const [x, front] = [position.getX(i), position.getZ(i) > 0];
      expect(uv.getX(i)).toBeCloseTo(front ? (x + 0.5) / 2 : 0.5 + (0.5 - x) / 2, 5);
    }
  });
});
