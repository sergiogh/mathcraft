/** Generate PWA icons from the Mascot SVG. Run: npm run icons */
import fs from "node:fs";
import sharp from "sharp";
import { renderToStaticMarkup } from "react-dom/server";
import { Mascot } from "../src/ui/brand/Mascot";

const BG = "#fdf8ee";
const mascot = renderToStaticMarkup(<Mascot size={120} />).replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");

/** Maskable icons keep the art inside the 80% safe zone; "any" icons use a rounded tile. */
function svg(maskable: boolean) {
  const scale = maskable ? 0.62 : 0.8;
  const off = (120 - 120 * scale) / 2;
  const tile = maskable ? `<rect width="120" height="120" fill="${BG}"/>` : `<rect width="120" height="120" rx="26" fill="${BG}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${tile}<g transform="translate(${off} ${off}) scale(${scale})">${mascot}</g></svg>`;
}

async function main() {
  fs.mkdirSync("public/icons", { recursive: true });
  const out: [string, number, boolean][] = [["icon-192.png", 192, false], ["icon-512.png", 512, false], ["maskable-192.png", 192, true], ["maskable-512.png", 512, true], ["apple-touch-icon.png", 180, true]];
  for (const [name, size, mask] of out) await sharp(Buffer.from(svg(mask))).resize(size, size).png().toFile(`public/icons/${name}`);
  fs.writeFileSync("public/icons/icon.svg", svg(false));
  console.log(`wrote ${out.length + 1} icons`);
}
main().catch((e) => { console.error(e); process.exit(1); });
