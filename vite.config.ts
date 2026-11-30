import { cp } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  plugins: [{
    name: "copy-classic-curriculum",
    apply: "build",
    async closeBundle() {
      await cp(join(root, "js"), join(root, "dist", "js"), { recursive: true });
    },
  }],
});
