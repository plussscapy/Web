import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const requireFromChart = createRequire(require.resolve("lightweight-charts/package.json"));
const canvasPackage = dirname(requireFromChart.resolve("fancy-canvas"));

const original = `        var canvasRects = this._canvasElement.getClientRects();
        var newSize =\x20
        // eslint-disable-next-line no-negated-condition
        canvasRects[0] !== undefined ?
            predictedBitmapSize(canvasRects[0], ratio) :`;

const patched = `        // A rotated canvas has a transformed DOMRect. Its bitmap still uses the layout axes.
        var canvasRect = this._canvasElement.getClientRects()[0];
        var clientSize = this._canvasElementClientSize;
        var rectMatchesLayout = canvasRect !== undefined &&
            Math.abs(canvasRect.width - clientSize.width) < 1 &&
            Math.abs(canvasRect.height - clientSize.height) < 1;
        var newSize = rectMatchesLayout ?
            predictedBitmapSize(canvasRect, ratio) :`;

for (const filename of ["canvas-element-bitmap-size.js", "canvas-element-bitmap-size.mjs"]) {
  const path = join(canvasPackage, filename);
  const source = readFileSync(path, "utf8");
  if (source.includes(patched)) continue;
  if (!source.includes(original)) {
    throw new Error(`Cannot apply the fullscreen canvas fix to ${filename}. Check the installed fancy-canvas version.`);
  }
  writeFileSync(path, source.replace(original, patched));
}
