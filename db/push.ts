import * as webpush from "web-push";
import { eq, inArray } from "drizzle-orm";
import { db } from "./index.js";
import { pushSubscriptions, vapidKeys } from "./schema.js";

const SUBJECT = "https://leblogdejad.netlify.app";

export async function getVapidKeys() {
  const [existing] = await db.select().from(vapidKeys).where(eq(vapidKeys.id, 1));
  if (existing) return existing;
  const generated = webpush.generateVAPIDKeys();
  await db
    .insert(vapidKeys)
    .values({ id: 1, publicKey: generated.publicKey, privateKey: generated.privateKey })
    .onConflictDoNothing();
  const [row] = await db.select().from(vapidKeys).where(eq(vapidKeys.id, 1));
  return row;
}

export async function sendToAll(payload: { title: string; body: string; url: string }) {
  const keys = await getVapidKeys();
  const subs = await db.select().from(pushSubscriptions);
  const message = JSON.stringify(payload);
  const expired: number[] = [];
  let sent = 0;

  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          message,
          {
            TTL: 60 * 60 * 24 * 3,
            vapidDetails: { subject: SUBJECT, publicKey: keys.publicKey, privateKey: keys.privateKey },
          },
        );
        sent++;
      } catch (err: any) {
        if (err?.statusCode === 404 || err?.statusCode === 410) expired.push(s.id);
        else console.error("Push failed", err?.statusCode ?? err?.message, err?.body ?? "");
      }
    }),
  );

  if (expired.length) {
    await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, expired));
  }
  return { total: subs.length, sent, removed: expired.length };
}
