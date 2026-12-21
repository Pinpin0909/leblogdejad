import type { DeploySucceededEvent } from "@netlify/functions";
import { db } from "../../db/index.js";
import { knownArticles } from "../../db/schema.js";
import { sendToAll } from "../../db/push.js";

function decode(s: string) {
  return s
    .replace(/<[^>]*>/g, "")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .trim();
}

// Récupère les fenêtres (articles) de la page : id de section + titre
async function readArticles(url: string) {
  try {
    const res = await fetch(url);
    if (!res.ok) return [];
    const html = await res.text();
    const out: { sectionId: string; title: string }[] = [];
    const re = /<section[^>]*\bid="([^"]+)"[^>]*>\s*<header class="bar"><span class="t">([\s\S]*?)<\/span>/g;
    for (const m of html.matchAll(re)) out.push({ sectionId: m[1], title: decode(m[2]) || "Sans titre" });
    return out;
  } catch (err) {
    console.error("Could not read articles", err);
    return [];
  }
}

export default {
  async deploySucceeded(event: DeploySucceededEvent) {
    // Uniquement les mises en ligne du site public, pas les aperçus
    if (event.deploy.context !== "production") return;

    const siteUrl = event.site?.url || process.env.URL || "https://leblogdejad.netlify.app";
    const siteHttps = siteUrl.replace(/^http:\/\//, "https://");
    const articles = await readArticles((event.deploy.permalinkUrl || siteHttps).replace(/^http:\/\//, "https://"));

    const known = new Set((await db.select({ id: knownArticles.sectionId }).from(knownArticles)).map((r) => r.id));
    // Au tout premier passage, on mémorise les articles existants sans les annoncer un par un
    const firstRun = known.size === 0;
    const fresh = articles.filter((a) => !known.has(a.sectionId));
    if (fresh.length) await db.insert(knownArticles).values(fresh).onConflictDoNothing();

    const body = fresh.length && !firstRun
      ? fresh.length === 1
        ? `Nouvel article : ${fresh[0].title}`
        : `Nouveaux articles : ${fresh.map((a) => a.title).join(", ")}`.slice(0, 180)
      : "Le blog vient d'être mis à jour, viens voir !";

    const result = await sendToAll({ title: "Le blog de Jad", body, url: siteHttps + "/" });
    console.log("Notifications sent", result);
  },
};
