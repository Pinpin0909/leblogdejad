import type { Config } from "@netlify/functions";
import { eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { pushSubscriptions } from "../../db/schema.js";
import { getVapidKeys } from "../../db/push.js";

export default async (req: Request) => {
  const action = new URL(req.url).pathname.split("/").pop();

  if (action === "key" && req.method === "GET") {
    const keys = await getVapidKeys();
    return Response.json({ publicKey: keys.publicKey });
  }

  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  let body: any;
  try {
    body = await req.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  const endpoint = typeof body?.endpoint === "string" ? body.endpoint : "";
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 2000) {
    return new Response("Invalid subscription", { status: 400 });
  }

  if (action === "subscribe") {
    const p256dh = body?.keys?.p256dh;
    const auth = body?.keys?.auth;
    if (typeof p256dh !== "string" || typeof auth !== "string" || p256dh.length > 200 || auth.length > 100) {
      return new Response("Invalid subscription", { status: 400 });
    }
    await db
      .insert(pushSubscriptions)
      .values({ endpoint, p256dh, auth })
      .onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { p256dh, auth } });
    return Response.json({ ok: true }, { status: 201 });
  }

  if (action === "unsubscribe") {
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
    return Response.json({ ok: true });
  }

  return new Response("Not found", { status: 404 });
};

export const config: Config = {
  path: ["/api/push/key", "/api/push/subscribe", "/api/push/unsubscribe"],
};
