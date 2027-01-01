// Host-side privileged functions for the Space Packager.
//
// The portable action code cannot read ZIP bytes itself (no host APIs),
// so opening the uploaded package lives here: the getUploadInfo action
// hands this function the uploaded blob's URL and key, and it reads the
// bytes, walks the ZIP central directory, and reads manifest.json.
// Read-only: nothing is extracted to disk and nothing is installed.
//
// Byte access: ctx.blobs.getUrl returns a document-relative URL
// ("./blobs/<token>") meant for the page, which a host process cannot
// fetch. Absolute URLs are fetched directly; otherwise the bytes are
// read from this space's own blob store on disk (blobs/index.sqlite
// maps the key to its object file under blobs/objects/), anchored at
// HATCH_SPACE_DIR, which the daemon sets for privileged processes.
// Staged copies of the space (audit / build sandboxes) keep their blob
// store under .space-build/data-workspaces/ instead; those are searched
// as a fallback when the live store does not hold the key.

import { mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { Database } from "bun:sqlite";
import { definePrivilegedContracts, definePrivilegedHandlers, z } from "@hatch/space-sdk";

export const Privileged = definePrivilegedContracts({
  inspectZip: {
    request: z.object({ url: z.string().min(1), key: z.string().min(1) }),
    response: z.object({
      ok: z.boolean(),
      fileCount: z.number().nullable(),
      totalSize: z.number().nullable(),
      spaceName: z.string().nullable(),
      spaceSlug: z.string().nullable(),
      includesData: z.boolean().nullable(),
    }),
  },
  // Reads this space's own slug from its space.json, so the packager's
  // task prompts can address their save actions at whatever slug the
  // packager itself was installed under. Null when unreadable.
  readOwnSlug: {
    request: z.object({}),
    response: z.object({ slug: z.string().nullable() }),
  },
  // Writes an uploaded blob's bytes to a real file under the space's
  // uploads/ folder so an install task can copy it from a local path
  // instead of fetching a blob URL (which a task cannot resolve). The
  // bytes are loaded exactly like inspectZip loads them: an absolute
  // blob URL is fetched first, and any failure falls back to the disk
  // blob store, so an environment where only the URL route reaches the
  // bytes still materializes.
  materializeUpload: {
    request: z.object({
      url: z.string(),
      key: z.string().min(1),
      runId: z.number().int(),
      filename: z.string().min(1),
    }),
    response: z.object({ ok: z.boolean(), path: z.string().nullable() }),
  },
  // Removes the materialized upload copies for one install run (files
  // named "<runId>-…" under the space's uploads/ folder) once the run
  // completes, so extracted ZIPs do not accumulate on disk. A run with
  // no materialized files is a no-op.
  cleanupMaterialized: {
    request: z.object({ runId: z.number().int() }),
    response: z.object({ ok: z.boolean() }),
  },
});

// This space's own folder on the host.
function spaceDir(): string {
  return process.env["HATCH_SPACE_DIR"] ?? process.cwd();
}

type ZipSummary = {
  ok: boolean;
  fileCount: number | null;
  totalSize: number | null;
  spaceName: string | null;
  spaceSlug: string | null;
  includesData: boolean | null;
};

const EMPTY: ZipSummary = {
  ok: false,
  fileCount: null,
  totalSize: null,
  spaceName: null,
  spaceSlug: null,
  includesData: null,
};

// Reads one blob's bytes from a blob store directory: the index maps
// the key to an object id stored at objects/<id[0:2]>/<id> (older rows
// may instead sit at the legacy objects/<key> path).
async function readBlobBytes(blobsRoot: string, key: string): Promise<Buffer | null> {
  // The key reaches the filesystem only through the object id the index
  // maps it to (a parameterized lookup) and, for the legacy layout, as a
  // path component. Refuse anything that could climb out of the store:
  // a ".." path segment and backslashes are rejected outright, and a key
  // containing "/" (every upload key has an "uploads/" prefix) is never
  // used as a filesystem path. The ".." check is per path segment, so a
  // file name that merely contains ".." inside one segment (such as
  // "backup..2027.zip") is not rejected.
  if (key.split("/").includes("..") || key.includes("\\")) return null;
  let objectId: string | null = null;
  try {
    const db = new Database(join(blobsRoot, "index.sqlite"), { readonly: true });
    try {
      const row = db.query("SELECT object_id FROM blobs WHERE key = ?").get(key) as {
        object_id: string | null;
      } | null;
      objectId = row?.object_id ?? null;
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
  const candidates: string[] = [];
  if (
    objectId &&
    !objectId.includes("/") &&
    !objectId.includes("\\") &&
    !objectId.includes("..")
  ) {
    candidates.push(join(blobsRoot, "objects", objectId.slice(0, 2), objectId));
  }
  if (!key.includes("/")) {
    candidates.push(join(blobsRoot, "objects", key));
  }
  for (const path of candidates) {
    try {
      return await readFile(path);
    } catch {
      // try the next layout
    }
  }
  return null;
}

// Upper bound for a package this reader will hold in memory.
const MAX_ZIP_BYTES = 512 * 1024 * 1024;

async function loadZipBytes(url: string, key: string): Promise<Buffer | null> {
  if (url.startsWith("http://") || url.startsWith("https://")) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (res.ok) {
        const declared = Number(res.headers.get("content-length") ?? "");
        if (Number.isFinite(declared) && declared > MAX_ZIP_BYTES) return null;
        const bytes = Buffer.from(await res.arrayBuffer());
        if (bytes.byteLength > MAX_ZIP_BYTES) return null;
        return bytes;
      }
    } catch {
      // fall through to the disk read
    }
  }
  return loadBlobBytes(key);
}

// Reads one blob's bytes from this space's blob store on disk (the live
// store first, then staged audit/build stores as a fallback).
async function loadBlobBytes(key: string): Promise<Buffer | null> {
  const roots = new Set<string>();
  const spaceDir = process.env["HATCH_SPACE_DIR"];
  if (spaceDir) roots.add(spaceDir);
  roots.add(process.cwd());
  for (const root of roots) {
    const bytes = await readBlobBytes(join(root, "blobs"), key);
    if (bytes) return bytes;
  }
  // Staged copies of this space (the audit / build sandboxes) keep their
  // own blob store under .space-build/data-workspaces/<id>/blobs while
  // the privileged process is anchored at the real space dir. When the
  // live store does not hold the key, fall back to those stores, newest
  // first. Upload keys embed a millisecond timestamp, so a key found in
  // a staged store is the same upload, never a different file.
  for (const root of roots) {
    try {
      const workspacesDir = join(root, ".space-build", "data-workspaces");
      const entries = await readdir(workspacesDir);
      const dirs: { path: string; mtimeMs: number }[] = [];
      for (const entry of entries) {
        const path = join(workspacesDir, entry);
        try {
          const s = await stat(path);
          if (s.isDirectory()) dirs.push({ path, mtimeMs: s.mtimeMs });
        } catch {
          // ignore unstattable entries
        }
      }
      dirs.sort((a, b) => b.mtimeMs - a.mtimeMs);
      for (const dir of dirs.slice(0, 8)) {
        const bytes = await readBlobBytes(join(dir.path, "blobs"), key);
        if (bytes) return bytes;
      }
    } catch {
      // no staged stores under this root
    }
  }
  return null;
}

// Minimal read-only ZIP reader: counts the files and sums their
// uncompressed sizes from the central directory, then inflates the one
// manifest.json entry. The manifest is read in the spec 5.1 format
// (space-authoring-spec.md): the space's name is space.name (falling
// back to space.default_name for duplication packages) and its slug is
// space.slug (or space.default_slug). Spec 5.1 has no data flag, so
// whether the package carries data is judged by the presence of
// app/app.db in the ZIP. Only when the 5.1 keys yield no value does the
// reader fall back to the legacy keys (sourceSpace.name /
// sourceSpace.slug / includesData) so older packages keep reading as
// before. Any structural surprise yields EMPTY so the caller can fall
// back to showing just the uploaded file's name and size.
function summarizeZip(buf: Buffer): ZipSummary {
  const minEocd = 22;
  if (buf.length < minEocd) return EMPTY;
  // Find the End Of Central Directory record (signature 0x06054b50),
  // scanning backwards over the trailing comment window. A candidate is
  // only accepted when its declared comment length lands exactly on the
  // end of the buffer, so a signature embedded in file data or a comment
  // is never mistaken for the real record.
  let eocd = -1;
  const scanStart = Math.max(0, buf.length - minEocd - 0xffff);
  for (let i = buf.length - minEocd; i >= scanStart; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      const commentLen = buf.readUInt16LE(i + 20);
      if (i + minEocd + commentLen === buf.length) {
        eocd = i;
        break;
      }
    }
  }
  if (eocd < 0) return EMPTY;
  const totalEntries = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  let offset = buf.readUInt32LE(eocd + 16);
  // ZIP64 archives park their real values in a separate record and leave
  // sentinel values (0xffff / 0xffffffff) in these fields; this reader
  // does not follow them, so it reports nothing rather than wrong data.
  if (totalEntries === 0xffff || cdSize === 0xffffffff || offset === 0xffffffff) {
    return EMPTY;
  }
  let fileCount = 0;
  let totalSize = 0;
  let hasAppDb = false;
  let manifest: { localOffset: number; method: number; compSize: number; rawSize: number } | null = null;
  let manifestDepth = Number.POSITIVE_INFINITY;
  for (let n = 0; n < totalEntries; n++) {
    if (offset + 46 > buf.length) return EMPTY;
    if (buf.readUInt32LE(offset) !== 0x02014b50) return EMPTY;
    const method = buf.readUInt16LE(offset + 10);
    const compSize = buf.readUInt32LE(offset + 20);
    const rawSize = buf.readUInt32LE(offset + 24);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const localOffset = buf.readUInt32LE(offset + 42);
    // Per-entry ZIP64 sentinels: the real values live in an extra field
    // this reader does not parse, so bail out instead of trusting them.
    if (compSize === 0xffffffff || rawSize === 0xffffffff || localOffset === 0xffffffff) {
      return EMPTY;
    }
    const nameStart = offset + 46;
    if (nameStart + nameLen > buf.length) return EMPTY;
    // Entry names are compared with Windows-style separators normalized
    // to "/", so a backslash-spelled app\app.db is still recognized.
    const name = buf.toString("utf8", nameStart, nameStart + nameLen).replace(/\\/g, "/");
    if (!name.endsWith("/")) {
      fileCount += 1;
      totalSize += rawSize;
      // The package's database, when data is included, sits at
      // app/app.db (a leading "./" or a wrapping folder is tolerated).
      const normalized = name.replace(/^\.\//, "");
      if (normalized === "app/app.db" || normalized.endsWith("/app/app.db")) {
        hasAppDb = true;
      }
      const base = name.split("/").pop() ?? "";
      if (base === "manifest.json") {
        const depth = name.split("/").length;
        if (depth < manifestDepth) {
          manifestDepth = depth;
          manifest = { localOffset, method, compSize, rawSize };
        }
      }
    }
    offset = nameStart + nameLen + extraLen + commentLen;
  }

  let spaceName: string | null = null;
  let spaceSlug: string | null = null;
  let includesData: boolean | null = null;
  if (manifest) {
    try {
      const lo = manifest.localOffset;
      if (lo + 30 <= buf.length && buf.readUInt32LE(lo) === 0x04034b50) {
        const localNameLen = buf.readUInt16LE(lo + 26);
        const localExtraLen = buf.readUInt16LE(lo + 28);
        const dataStart = lo + 30 + localNameLen + localExtraLen;
        // A compressed size running past the end of the buffer means the
        // entry is truncated or corrupt: treat the manifest as absent
        // rather than inflating a partial slice.
        const data =
          dataStart + manifest.compSize <= buf.length
            ? buf.subarray(dataStart, dataStart + manifest.compSize)
            : null;
        let text: string | null = null;
        if (data && manifest.method === 0) {
          // Stored (uncompressed) entries get the same size cap as
          // inflated ones, checked against both the declared size and
          // the byte count actually sliced out of the archive: a
          // manifest exceeding 4MB by either measure is treated as
          // absent.
          if (manifest.rawSize <= 4 * 1024 * 1024 && data.byteLength <= 4 * 1024 * 1024) {
            text = data.toString("utf8");
          }
        } else if (data && manifest.method === 8) {
          // Cap the inflated size so a ZIP bomb cannot expand without
          // bound in memory; an over-cap manifest throws and is treated
          // as unreadable below.
          text = inflateRawSync(data, { maxOutputLength: 4 * 1024 * 1024 }).toString("utf8");
        }
        if (text) {
          const parsed: unknown = JSON.parse(text);
          if (typeof parsed === "object" && parsed !== null) {
            const rec = parsed as Record<string, unknown>;
            // Spec 5.1 keys first: space.name / space.slug, with the
            // duplication-package spellings space.default_name /
            // space.default_slug as the in-format fallback.
            const space = rec["space"];
            if (typeof space === "object" && space !== null) {
              const spaceRec = space as Record<string, unknown>;
              if (typeof spaceRec["name"] === "string") spaceName = spaceRec["name"];
              else if (typeof spaceRec["default_name"] === "string") spaceName = spaceRec["default_name"];
              if (typeof spaceRec["slug"] === "string") spaceSlug = spaceRec["slug"];
              else if (typeof spaceRec["default_slug"] === "string") spaceSlug = spaceRec["default_slug"];
            }
            // Legacy fallback, only for values the 5.1 keys did not give.
            if (spaceName === null || spaceSlug === null) {
              const source = rec["sourceSpace"];
              if (typeof source === "object" && source !== null) {
                const sourceRec = source as Record<string, unknown>;
                if (spaceName === null && typeof sourceRec["name"] === "string") spaceName = sourceRec["name"];
                if (spaceSlug === null && typeof sourceRec["slug"] === "string") spaceSlug = sourceRec["slug"];
              }
            }
            // Data presence: the app.db check above is authoritative
            // for 5.1 packages; the legacy includesData flag is only a
            // fallback for older packages whose database the path check
            // did not find.
            if (!hasAppDb && typeof rec["includesData"] === "boolean") {
              includesData = rec["includesData"];
            }
          }
        }
      }
    } catch {
      // An unreadable manifest leaves the fields null; the counts stand.
    }
  }
  // The data flag no longer depends on the manifest being readable:
  // app.db presence decides, the legacy flag only fills in when it
  // claims data the path check did not find, and a package with
  // neither reads as "no data included".
  return {
    ok: true,
    fileCount,
    totalSize,
    spaceName,
    spaceSlug,
    includesData: hasAppDb ? true : (includesData ?? false),
  };
}

// Basename of an uploaded file name with control characters blanked
// out; null when nothing usable remains.
function sanitizeUploadName(filename: string): string | null {
  const base = filename.split(/[\\/]/).pop() ?? "";
  const safe = base.replace(/[\x00-\x1f\x7f]/g, "_");
  if (!safe || safe === "." || safe === "..") return null;
  return safe;
}

export const PrivilegedHandlers = definePrivilegedHandlers(Privileged, {
  inspectZip: async ({ url, key }) => {
    try {
      const buf = await loadZipBytes(url, key);
      if (!buf) return EMPTY;
      return summarizeZip(buf);
    } catch {
      return EMPTY;
    }
  },
  readOwnSlug: async () => {
    try {
      const text = await readFile(join(spaceDir(), "space.json"), "utf8");
      const parsed: unknown = JSON.parse(text);
      if (typeof parsed === "object" && parsed !== null) {
        const slug = (parsed as Record<string, unknown>)["slug"];
        if (typeof slug === "string" && slug.length > 0) return { slug };
      }
      return { slug: null };
    } catch {
      return { slug: null };
    }
  },
  materializeUpload: async ({ url, key, runId, filename }) => {
    try {
      const safe = sanitizeUploadName(filename);
      if (!safe) return { ok: false, path: null };
      const bytes = await loadZipBytes(url, key);
      if (!bytes) return { ok: false, path: null };
      const dir = join(spaceDir(), "uploads");
      await mkdir(dir, { recursive: true });
      const path = join(dir, `${runId}-${safe}`);
      await writeFile(path, bytes);
      return { ok: true, path };
    } catch {
      return { ok: false, path: null };
    }
  },
  cleanupMaterialized: async ({ runId }) => {
    try {
      const dir = join(spaceDir(), "uploads");
      const prefix = `${runId}-`;
      let entries: string[];
      try {
        entries = await readdir(dir);
      } catch {
        return { ok: true };
      }
      for (const entry of entries) {
        if (entry.startsWith(prefix)) {
          await rm(join(dir, entry), { force: true });
        }
      }
      return { ok: true };
    } catch {
      return { ok: false };
    }
  },
});
