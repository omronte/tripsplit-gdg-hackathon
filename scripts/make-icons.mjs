// Generates the app icons (favicon, PWA, Apple touch) from one SVG. Run: node scripts/make-icons.mjs
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";

/** The TripKhata sticker: tilted tangerine tile, ink outline + offset shadow, paper-plane arrow. */
function svg({ size, padding, background }) {
  const s = 100;
  const p = padding; // safe-zone padding (maskable icons need ~10%+)
  const tile = s - p * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${s} ${s}">
  ${background ? `<rect width="100" height="100" fill="${background}"/>` : ""}
  <g transform="rotate(-6 50 50)">
    <rect x="${p + 4}" y="${p + 4}" width="${tile - 4}" height="${tile - 4}" rx="${tile * 0.24}" fill="#111111"/>
    <rect x="${p}" y="${p}" width="${tile - 4}" height="${tile - 4}" rx="${tile * 0.24}" fill="#ff7a1a" stroke="#111111" stroke-width="${tile * 0.05}"/>
    <g transform="translate(${p + (tile - 4) / 2 - tile * 0.25} ${p + (tile - 4) / 2 - tile * 0.25}) scale(${(tile * 0.5) / 24})">
      <path d="M3 11l18-8-8 18-2-8z" fill="none" stroke="#111111" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
  </g>
</svg>`;
}

mkdirSync("public/icons", { recursive: true });
const out = [
  ["public/icons/icon-192.png", 192, 6, null],
  ["public/icons/icon-512.png", 512, 6, null],
  ["public/icons/maskable-512.png", 512, 18, "#fff6e9"],
  ["src/app/apple-icon.png", 180, 12, "#fff6e9"],
];
for (const [file, size, padding, background] of out) {
  await sharp(Buffer.from(svg({ size, padding, background })))
    .png()
    .toFile(file);
}
writeFileSync("src/app/icon.svg", svg({ size: 64, padding: 4, background: null }));
console.log("icons written");
