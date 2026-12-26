import { CanvasTexture, Color, MeshPhysicalMaterial, SRGBColorSpace } from "three";
import type { NameTile } from "../name-tiles";
import type { Look } from "./looks";
import { TALL } from "./slab";

type Pen = CanvasRenderingContext2D;
/** Draws on a face `w` wide and `h` high. */
type Draw = (pen: Pen, w: number, h: number) => void;
/** What is printed on one side of a tile. Only the big letters are deep enough to be pressed into it. */
export type Face = { big?: Draw; small?: Draw };
/** How many pixels a tile's picture is wide, and the typeface. */
export type Print = { width: number; family: string };

/** What a tile is made of, with its two sides printed on it. */
export function printed({ width, family }: Print, look: Look, front: Face = {}, back: Face = {}): MeshPhysicalMaterial {
  /** Both sides next to each other, in one ink on one ground. */
  const sheet = (ground: string, ink: string, { before, only, size = width }: { before?: Draw; only?: "big"; size?: number } = {}) => {
    const [w, h] = [Math.round(size), Math.round(size * TALL)];
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [w * 2, h];
    const pen = canvas.getContext("2d")!;
    pen.fillStyle = ground;
    pen.fillRect(0, 0, w * 2, h);
    before?.(pen, w * 2, h);
    pen.fillStyle = ink;
    pen.font = `16px ${family}`;
    for (const side of [front, back]) {
      side.big?.(pen, w, h);
      if (!only) side.small?.(pen, w, h);
      pen.translate(w, 0);
    }
    return Object.assign(new CanvasTexture(canvas), { anisotropy: 8 });
  };
  const material = new MeshPhysicalMaterial({
    map: Object.assign(sheet(look.paint, look.ink), { colorSpace: SRGBColorSpace }),
    roughness: look.rough, specularIntensity: look.rough > 0.4 ? 0.35 : 1,
  });
  if (look.metal) {
    // Green is how rough a spot is and blue how much of a metal: the ink is neither shiny nor a metal.
    const surface = (rough: number, metal: number) => `rgb(0 ${Math.round(rough * 255)} ${metal * 255})`;
    const lines: Draw = (pen, w, h) => { for (let y = 0; y < h; y++) { pen.fillStyle = surface(look.rough * (0.7 + Math.random() * 0.6), 1); pen.fillRect(0, y, w, 1); } };
    const finish = sheet(surface(look.rough, 1), surface(0.5, 0), { before: look.brushed ? lines : undefined });
    Object.assign(material, { roughness: 1, metalness: 1, roughnessMap: finish, metalnessMap: finish });
  }
  // A small picture made large has soft edges, which is what a pressed letter's slope needs.
  if (look.pressed) material.bumpMap = sheet("#fff", "#000", { only: "big", size: width / 3 });
  if (look.glow) Object.assign(material, { emissive: new Color("#ffffff"), emissiveIntensity: look.glow, emissiveMap: Object.assign(sheet(look.paint, "#000"), { colorSpace: SRGBColorSpace }) });
  // Clear in front and milky at the back, where a whole sentence has to be read.
  const milky: Draw = (pen, w, h) => { pen.fillStyle = "#333"; pen.fillRect(w / 2, 0, w / 2, h); };
  if (look.glass) Object.assign(material, { transmission: 0.92, transmissionMap: sheet("#fff", "#000", { before: milky }), thickness: 0.4, ior: 1.31, attenuationColor: new Color(look.glass) });
  return material;
}

const write = (pen: Pen, text: string, x: number, y: number, size: number, weight: number, tracking = 0) => {
  pen.font = pen.font.replace(/^.*?[\d.]+px/, `${weight} ${size}px`);
  pen.letterSpacing = `${tracking * size}px`;
  pen.fillText(text, x, y);
};

/** An element as the periodic table shows it: number, symbol, name and mass. The page's flat tile in site.css has the same measures. */
export const elementFace = ({ number, symbol, name, mass }: NameTile): Face => ({
  big: (pen, w, h) => { pen.textAlign = "left"; write(pen, symbol, w * 0.075, h * 0.64, w * 0.54, 600, -0.045); },
  small: (pen, w, h) => {
    pen.textAlign = "left";
    write(pen, String(number), w * 0.09, h * 0.165, w * 0.12, 500);
    write(pen, name, w * 0.09, h * 0.915, w * 0.1, 500);
    pen.textAlign = "right";
    if (mass) write(pen, mass, w * 0.91, h * 0.16, w * 0.08, 500);
  },
});

/** The back of it: what the element is good for. */
export const factFace = ({ name, fact }: NameTile): Face => ({
  small: (pen, w, h) => {
    const size = w * 0.108;
    pen.textAlign = "left";
    write(pen, name, w * 0.09, h * 0.165, w * 0.1, 600);
    write(pen, "", 0, 0, size, 500, -0.01);
    let line = "", y = h * 0.36;
    const end = () => { write(pen, line, w * 0.09, y, size, 500, -0.01); y += size * 1.26; };
    for (const word of fact.split(" ")) {
      const longer = line ? `${line} ${word}` : word;
      if (pen.measureText(longer).width > w * 0.84) { end(); line = word; } else line = longer;
    }
    end();
  },
});

/** A class in the week: the subject's two letters, and its name where there is room to read it. */
export const lessonFace = (symbol: string, name?: string): Face => ({
  big: (pen, w, h) => { pen.textAlign = name ? "left" : "center"; write(pen, symbol, w * (name ? 0.085 : 0.48), h * (name ? 0.58 : 0.67), w * (name ? 0.48 : 0.56), 600, -0.045); },
  small: (pen, w, h) => { if (name) write(pen, name, w * 0.1, h * 0.885, w * 0.135, 500); },
});
