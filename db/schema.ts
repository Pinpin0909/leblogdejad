import { pgTable, serial, text, timestamp, integer } from "drizzle-orm/pg-core";

// Abonnements aux notifications push des lecteurs
export const pushSubscriptions = pgTable("push_subscriptions", {
  id: serial().primaryKey(),
  endpoint: text().notNull().unique(),
  p256dh: text().notNull(),
  auth: text().notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// Clés VAPID (générées automatiquement au premier usage)
export const vapidKeys = pgTable("vapid_keys", {
  id: integer().primaryKey(),
  publicKey: text("public_key").notNull(),
  privateKey: text("private_key").notNull(),
});

// Articles (fenêtres) déjà vus, pour annoncer le titre des nouveaux
export const knownArticles = pgTable("known_articles", {
  sectionId: text("section_id").primaryKey(),
  title: text().notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});
