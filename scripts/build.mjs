// Copie le site dans dist/ et ajoute le bouton de notifications à index.html.
// Le fichier index.html exporté depuis l'éditeur n'a pas besoin d'être modifié :
// l'ajout est refait automatiquement à chaque déploiement.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, rmSync, statSync } from "node:fs";

const OUT = "dist";
const SKIP = new Set(["package.json", "package-lock.json", "drizzle.config.ts", "netlify.toml", "tsconfig.json"]);
const STATIC = /\.(html?|js|json|webmanifest|css|png|jpe?g|gif|svg|ico|webp|txt|xml|mp3|mp4|woff2?)$/i;

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT);

for (const f of readdirSync(".")) {
  if (SKIP.has(f) || f.startsWith(".") || !STATIC.test(f) || !statSync(f).isFile()) continue;
  copyFileSync(f, `${OUT}/${f}`);
}
copyFileSync("notifications/sw.js", `${OUT}/sw.js`);
copyFileSync("notifications/notify.js", `${OUT}/notify.js`);

function addSources(csp, directive, sources) {
  const parts = csp.split(";").map((p) => p.trim()).filter(Boolean);
  const i = parts.findIndex((p) => p.split(/\s+/)[0].toLowerCase() === directive);
  if (i === -1) parts.push(`${directive} ${sources.join(" ")}`);
  else {
    let p = parts[i].replace(/\s'none'/g, "");
    for (const s of sources) if (!p.split(/\s+/).includes(s)) p += ` ${s}`;
    parts[i] = p;
  }
  return parts.join("; ");
}

let html = readFileSync("index.html", "utf8");

html = html.replace(
  /(<meta\s+http-equiv="Content-Security-Policy"\s+content=")([^"]*)(")/i,
  (_, a, csp, b) => {
    for (const d of ["script-src", "connect-src", "worker-src", "manifest-src"]) csp = addSources(csp, d, ["'self'"]);
    return a + csp + b;
  },
);

let head = "";
if (!/rel="manifest"/i.test(html)) head += '<link rel="manifest" href="/manifest.json">';
if (head) html = html.replace(/<\/head>/i, head + "</head>");
if (!html.includes('src="/notify.js"')) html = html.replace(/<\/body>(?![\s\S]*<\/body>)/i, '<script src="/notify.js" defer></script></body>');

writeFileSync(`${OUT}/index.html`, html);
console.log("Site copied to dist/ with the notification button");
