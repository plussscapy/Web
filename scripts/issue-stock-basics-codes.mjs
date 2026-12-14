import { createHash, randomBytes } from "node:crypto";
import { mkdir, rmdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

const [countArg, outputDir] = process.argv.slice(2);
const count = Number(countArg);
if (!/^\d+$/.test(countArg ?? "") || !Number.isInteger(count) || count < 1 || count > 1000 || !outputDir) {
  console.error("用法：node scripts/issue-stock-basics-codes.mjs <数量 1–1000> <新建输出目录>");
  process.exit(1);
}

const codes = new Map();
while (codes.size < count) {
  const code = randomBytes(16).toString("hex");
  codes.set(code, createHash("sha256").update(code).digest("hex"));
}

const plaintext = Array.from(codes.keys(), (code) => code.toUpperCase().match(/.{8}/g).join("-")).join("\n");
const values = Array.from(codes.values(), (hash) => `('${hash}')`).join(",\n  ");
const sql = `INSERT INTO stock_basics_activation_codes (code_hash) VALUES\n  ${values};\n`;

await mkdir(outputDir, { mode: 0o700 });
const codesFile = join(outputDir, "codes.txt");
const importFile = join(outputDir, "import.sql");
try {
  await writeFile(codesFile, `${plaintext}\n`, { mode: 0o600, flag: "wx" });
  await writeFile(importFile, sql, { mode: 0o600, flag: "wx" });
} catch (error) {
  await Promise.allSettled([unlink(codesFile), unlink(importFile)]);
  await rmdir(outputDir).catch(() => {});
  throw error;
}
console.log(`已生成 ${count} 个激活码。请在 D1 导入 import.sql 后，将 codes.txt 录入第三方平台库存。`);
