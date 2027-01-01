import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// One row per run started from the screen: the space-list fetch, an export
// (パッケージ化), or an install (インストール). The start action inserts the
// row in status "running" and hands its id to the agent task; the matching
// save action (called by the task via expectsAction) completes the row.
// A row whose task ends without its save action is flipped to "lost" by
// the getState watchdog.
export const runs = sqliteTable("runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind", { enum: ["list", "export", "install"] }).notNull(),
  // What the run is about: the target slug for export, the ZIP filename or
  // GitHub URL for install, "" for the list fetch.
  target: text("target").notNull(),
  status: text("status", {
    enum: ["running", "succeeded", "stopped", "failed", "lost", "ready"],
  }).notNull(),
  summary: text("summary").notNull().default(""),
  // UI language ("jp" / "en") selected when this run was started; the agent
  // task wrote its summary/findings in that language. Null on rows saved
  // before language switching existed (those are Japanese).
  lang: text("lang", { enum: ["jp", "en"] }),
  // JSON detail bag whose shape depends on kind/status: export carries
  // targetName/zipPath/zipFilename/zipSize/zipSha256/includeData/findings/
  // replacements (auto-replaced path references, static targets only);
  // install carries sourceName/sourceSlug/newName/newSlug/hashResult/
  // cronResult/findings, and a "ready" (creation-pending) install run also
  // carries extractedAppPath/kind/includesData/cronJobs for the chat-side
  // Muse that performs the actual space creation.
  detail: text("detail"),
  startedAt: integer("started_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
});

// Key/value store for the busy flag, the watched task handle, the last
// task-failure notice, the cached space list, and the latest uploaded ZIP
// reference ({ blobKey, filename, size } — the bytes live in ctx.blobs).
export const meta = sqliteTable("meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
