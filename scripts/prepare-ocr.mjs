import { copyFile, mkdir } from "node:fs/promises";
const dir = "public/ocr";
await mkdir(dir, { recursive: true });
for (const file of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  ...["eng", "chi_sim"].map((lang) => `@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`),
]) {
  await copyFile("node_modules/" + file, dir + "/" + file.split("/").pop());
}
