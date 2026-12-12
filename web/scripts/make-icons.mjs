// Renders icons/logo-icon.svg to the PNG icons the phone and the browser use (in public/).
// Run after changing the logo:  node scripts/make-icons.mjs   (then commit the PNGs)
import { Resvg } from "@resvg/resvg-js";
import { readFileSync, writeFileSync } from "node:fs";

const svg = readFileSync(new URL("../icons/logo-icon.svg", import.meta.url), "utf8");
const sizes = { "apple-touch-icon.png": 180, "icon-192.png": 192, "icon-512.png": 512, "favicon-32.png": 32 };
for (const [name, size] of Object.entries(sizes)) {
  const png = new Resvg(svg, { fitTo: { mode: "width", value: size }, font: { loadSystemFonts: true, defaultFontFamily: "Georgia" } })
    .render().asPng();
  writeFileSync(new URL(`../public/${name}`, import.meta.url), png);
  console.log(name, size, png.length, "bytes");
}

// the registration form's header image, uploaded by hand in the Forms editor (forms/README.md)
const header = readFileSync(new URL("../icons/form-header.svg", import.meta.url), "utf8");
writeFileSync(new URL("../../forms/form-header.png", import.meta.url),
  new Resvg(header, { fitTo: { mode: "width", value: 1600 }, font: { loadSystemFonts: true, defaultFontFamily: "Georgia" } }).render().asPng());
