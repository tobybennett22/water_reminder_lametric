import { cp, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dest = join(root, "functions", "src");

await mkdir(dest, { recursive: true });
for (const file of ["reminder.js", "icons.js", "http.js", "store.js", "hydration.js", "auth.js", "request.js", "notify.js"]) {
  await cp(join(root, "src", file), join(dest, file));
}
console.log("Synced src modules into functions/src");
