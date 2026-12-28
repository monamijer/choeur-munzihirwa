import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { defineConfig } from "vite";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));

const listFiles = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? listFiles(path) : [path];
});

// Single source of truth for the backend address.
const API_ORIGIN = "https://munzihirwa.pythonanywhere.com";

const CSP = `default-src 'self'; img-src 'self' data: https://i.ytimg.com; connect-src 'self' ${API_ORIGIN} http://127.0.0.1:8000; object-src 'none'; frame-src https://www.youtube-nocookie.com; base-uri 'self'`;

function appShell() {
  return {
    name: "app-shell",
    apply: "build",
    transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: CSP }, injectTo: "head-prepend" }],
    closeBundle() {
      const files = listFiles("dist").filter((file) => !file.endsWith("sw.js"));
      const hash = createHash("sha256");
      files.forEach((file) => hash.update(readFileSync(file)));
      const assets = files.map((file) => `./${relative("dist", file)}`);
      const worker = readFileSync("src/sw.js", "utf8")
        .replace('"shell-__VERSION__"', `"shell-${hash.digest("hex").slice(0, 8)}"`)
        .replace("= __ASSETS__", `= ${JSON.stringify(assets)}`);
      writeFileSync("dist/sw.js", worker);
    },
  };
}

export default defineConfig({ base: "./", build: { assetsInlineLimit: 0 }, server: { proxy: { "/api": "http://127.0.0.1:8000" }, fs: { allow: [".", "../LICENSE"] } }, define: { __API_ORIGIN__: JSON.stringify(API_ORIGIN), __APP_VERSION__: JSON.stringify(version) }, plugins: [appShell()] });
