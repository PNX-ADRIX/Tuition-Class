import { BufferGeometry, Float32BufferAttribute } from "three";

const QUARTER = Math.PI / 2;
/** A tile's height and thickness for a width of 1. site.css has the first one too. */
export const TALL = 1.16;
export const THICK = 0.3;

type Size = {
  width: number; height: number; depth: number;
  /** Radius of the four corners. */ corner: number;
  /** Radius of the edges, smaller than the corner's. */ edge: number;
  /** How finely the rounding is cut: 1 for tiles seen from near, less for the many far ones. */ detail?: number;
};

/**
  A block with round corners and edges, its middle at zero. A picture lies on it in two halves: the left one on the front,
  the right one on the back, the right way round for someone who has turned the block over. The sides take the picture's own corner.
*/
export function slab({ width, height, depth, corner, edge, detail = 1 }: Size): BufferGeometry {
  const [cornerSteps, edgeSteps] = [Math.ceil(10 * detail), Math.ceil(5 * detail)];
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], index: number[] = [];
  const outline = [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([sx, sy], quarter) => Array.from({ length: cornerSteps + 1 }, (_, step) => {
    const turn = (quarter + step / cornerSteps) * QUARTER;
    return { x: sx * (width / 2 - corner), y: sy * (height / 2 - corner), nx: Math.cos(turn), ny: Math.sin(turn) };
  }));
  const add = (x: number, y: number, z: number, nx: number, ny: number, nz: number, side: 1 | -1 | 0) => {
    positions.push(x, y, z);
    normals.push(nx, ny, nz);
    const across = (side * x) / width + 0.5;
    uvs.push(...(side ? [(side > 0 ? across : 1 + across) / 2, y / height + 0.5] : [0.004, 0.996]));
    return positions.length / 3 - 1;
  };
  /** One way round the block: `bend` 0 lies flat on a face, 1 stands on the side. */
  const ring = (bend: number, face: 1 | -1, side: 1 | -1 | 0) => {
    const [flat, out] = [Math.cos(bend * QUARTER), Math.sin(bend * QUARTER)];
    return outline.map(({ x, y, nx, ny }) => {
      const reach = corner - edge + edge * out;
      return add(x + nx * reach, y + ny * reach, face * (depth / 2 - edge + edge * flat), nx * out, ny * out, face * flat, side);
    });
  };
  const join = (above: number[], below: number[]) => above.forEach((_, i) => {
    const next = (i + 1) % above.length;
    index.push(above[i], below[i], above[next], above[next], below[i], below[next]);
  });
  const bends = Array.from({ length: edgeSteps + 1 }, (_, step) => step / edgeSteps);
  const front = bends.map((bend) => ring(bend, 1, 1));
  const back = bends.toReversed().map((bend) => ring(bend, -1, -1));
  for (const rings of [front, [ring(1, 1, 0), ring(1, -1, 0)], back]) rings.slice(1).forEach((below, i) => join(rings[i], below));
  for (const [face, rim] of [[1, front[0]], [-1, back.at(-1)!]] as const) {
    const middle = add(0, 0, (face * depth) / 2, 0, 0, face, face);
    rim.forEach((_, i) => { const next = (i + 1) % rim.length; index.push(middle, ...(face > 0 ? [rim[i], rim[next]] : [rim[next], rim[i]])); });
  }
  return new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(positions, 3))
    .setAttribute("normal", new Float32BufferAttribute(normals, 3))
    .setAttribute("uv", new Float32BufferAttribute(uvs, 2))
    .setIndex(index);
}
