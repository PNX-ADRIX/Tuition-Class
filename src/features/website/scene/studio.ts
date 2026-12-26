import { Color, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, type Texture, type WebGLRenderer } from "three";

/** What the tiles reflect: a pale room with one large lamp above, two strips of light at the sides and a dark wall behind the viewer. */
export function studio(renderer: WebGLRenderer): Texture {
  const room = new Scene();
  room.background = new Color(0.62, 0.65, 0.7);
  const things: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  const panel = (width: number, height: number, [x, y, z]: [number, number, number], light: number, colour = "#ffffff") => {
    const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ color: new Color(colour).multiplyScalar(light), side: DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
    things.push(mesh);
  };
  panel(60, 26, [0, 4, 24], 0.16, "#aeb9d6");
  panel(26, 18, [-6, 20, 6], 7);
  panel(5, 26, [-20, 4, 14], 7);
  panel(2, 26, [13, 5, 20], 9);
  panel(26, 9, [0, -9, 18], 0.9);
  const generator = new PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.015);
  generator.dispose();
  for (const { geometry, material } of things) { geometry.dispose(); material.dispose(); }
  return texture;
}
