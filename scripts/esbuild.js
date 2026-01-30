const esbuild = require("esbuild");
const path = require("path");
const fs = require("fs");

const distDir = path.join(__dirname, "..", "dist");

function ensureDir(p) {
  if (!fs.existsSync(p)) {
    fs.mkdirSync(p, { recursive: true });
  }
}

async function buildMain() {
  await esbuild.build({
    entryPoints: [
      path.join(__dirname, "..", "src", "main", "main.ts"),
      path.join(__dirname, "..", "src", "main", "preload.ts")
    ],
    outdir: path.join(distDir, "main"),
    bundle: true,
    platform: "node",
    target: "node18",
    sourcemap: true,
    external: ["electron", "better-sqlite3"],
  });
}

async function buildRenderer() {
  await esbuild.build({
    entryPoints: [path.join(__dirname, "..", "src", "renderer", "index.tsx")],
    outfile: path.join(distDir, "renderer", "bundle.js"),
    bundle: true,
    platform: "browser",
    target: "es2020",
    sourcemap: true,
    loader: {
      ".ts": "ts",
      ".tsx": "tsx"
    }
  });

  // copy index.html
  const srcHtml = path.join(__dirname, "..", "src", "renderer", "index.html");
  const outHtml = path.join(distDir, "renderer", "index.html");
  ensureDir(path.dirname(outHtml));
  fs.copyFileSync(srcHtml, outHtml);
}

async function run() {
  ensureDir(distDir);
  await buildMain();
  await buildRenderer();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});

