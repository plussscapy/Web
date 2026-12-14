import { existsSync } from "node:fs";

const modes = ["development", "production", "test"];
const envFiles = [".env", ".env.local", ...modes.flatMap((mode) => [`.env.${mode}`, `.env.${mode}.local`])];
const bundledFiles = envFiles.filter((file) => existsSync(file));

if (bundledFiles.length) {
  console.error(`OpenNext embeds these files in the Worker bundle: ${bundledFiles.join(", ")}.`);
  console.error("Build the Cloudflare Worker from a checkout without local dotenv files.");
  process.exitCode = 1;
}
