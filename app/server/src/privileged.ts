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

import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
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
  // Writes an uploaded blob's bytes to a real file in a fixed
  // subfolder of the OS temp dir (space-packager-uploads/) so an
  // install task can copy it from a local path instead of fetching a
  // blob URL (which a task cannot resolve). The temp dir is used
  // because the space folder itself is read-only for the privileged
  // process in production (mkdir under it failed with EROFS), while
  // the temp dir is writable — the copy-based blob read already relies
  // on it. The bytes are loaded exactly like inspectZip loads them: an absolute
  // blob URL is fetched first, and any failure falls back to the disk
  // blob store, so an environment where only the URL route reaches the
  // bytes still materializes. On failure, diag carries a compact trace
  // of the stages that were reached (null on success) so a failed
  // install start can be told apart by stage: sanitize, URL fetch,
  // disk read, or file write. The disk stage also carries a per-root
  // breakdown (root path, index presence, sqlite open result, row
  // lookup, object read) so a disk miss can be localized to the root
  // and step where it happened.
  materializeUpload: {
    request: z.object({
      url: z.string(),
      key: z.string().min(1),
      runId: z.number().int(),
      filename: z.string().min(1),
    }),
    response: z.object({
      ok: z.boolean(),
      path: z.string().nullable(),
      diag: z.string().nullable(),
    }),
  },
  // Removes the materialized upload copies for one install run (files
  // named "<runId>-…" in the temp-dir subfolder, plus any an older
  // build left under the space's uploads/ folder) once the run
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

// Opens one blob index database at the given path and returns the
// object id the key maps to, plus whether the key's row existed at all.
// Throws when the database cannot be opened or queried; the caller
// decides whether to fall back.
function queryObjectId(
  dbPath: string,
  readonly: boolean,
  key: string,
): { found: boolean; objectId: string | null } {
  const db = new Database(dbPath, readonly ? { readonly: true } : {});
  try {
    const row = db.query("SELECT object_id FROM blobs WHERE key = ?").get(key) as {
      object_id: string | null;
    } | null;
    return { found: row !== null, objectId: row?.object_id ?? null };
  } finally {
    db.close();
  }
}

// Reads one blob's bytes from the blob store under one root directory:
// the index maps the key to an object id stored at
// blobs/objects/<id[0:2]>/<id> (older rows may instead sit at the legacy
// blobs/objects/<key> path). When a diag array is passed, a per-root
// breakdown is appended (root path, whether blobs/index.sqlite exists,
// whether sqlite opened — with the head of the error when it did not —,
// how the index was opened ("via:direct" / "via:copy"), whether the
// key's row was found, and whether the object file read).
// The breakdown is observational only: it never changes the result, and
// a failure while recording it never fails the read.
//
// The index runs in WAL mode, and a read-only open needs to create the
// -shm file next to it. The privileged process cannot write into the
// live space folder, so the direct read-only open can fail with
// "unable to open database file" whenever the daemon has not yet
// checkpointed the WAL away (a timing-dependent failure confirmed in
// production). When the direct open fails, the index and its -wal file
// are copied into a fresh temp folder and the copy is opened normally,
// which applies the WAL contents; the temp folder is removed
// best-effort afterwards.
async function readBlobBytes(root: string, key: string, diag?: string[]): Promise<Buffer | null> {
  const blobsRoot = join(root, "blobs");
  if (diag) diag.push(`root:${root}`);
  // The key reaches the filesystem only through the object id the index
  // maps it to (a parameterized lookup) and, for the legacy layout, as a
  // path component. Refuse anything that could climb out of the store:
  // a ".." path segment and backslashes are rejected outright, and a key
  // containing "/" (every upload key has an "uploads/" prefix) is never
  // used as a filesystem path. The ".." check is per path segment, so a
  // file name that merely contains ".." inside one segment (such as
  // "backup..2027.zip") is not rejected.
  if (key.split("/").includes("..") || key.includes("\\")) return null;
  if (diag) {
    try {
      const s = await stat(join(blobsRoot, "index.sqlite"));
      diag.push(s.isFile() ? "idx:yes" : "idx:no");
    } catch {
      diag.push("idx:no");
    }
  }
  const indexPath = join(blobsRoot, "index.sqlite");
  let objectId: string | null = null;
  let resolved = false;
  try {
    const result = queryObjectId(indexPath, true, key);
    objectId = result.objectId;
    resolved = true;
    if (diag) {
      diag.push("via:direct");
      diag.push(result.found ? "row:yes" : "row:no");
    }
  } catch (e) {
    if (diag) {
      const message = (e instanceof Error ? e.message : String(e)).slice(0, 80);
      diag.push(`err:${message}`);
    }
    // Direct open failed (typically the WAL/-shm problem described
    // above): copy the index and its WAL into a temp folder and open
    // the copy normally. Any failure here leaves the read unresolved,
    // exactly as the old direct-only failure did.
    let tmpDir: string | null = null;
    try {
      tmpDir = await mkdtemp(join(tmpdir(), "blob-index-"));
      const copyPath = join(tmpDir, "index.sqlite");
      try {
        await copyFile(indexPath, copyPath);
        // The -wal copy is best-effort: when no WAL exists there is
        // nothing to apply, and a WAL that cannot be copied must not
        // mask the main file's copy.
        try {
          await copyFile(`${indexPath}-wal`, `${copyPath}-wal`);
        } catch {
          // no WAL to carry over
        }
      } catch (copyError) {
        if (diag) {
          const message = (copyError instanceof Error ? copyError.message : String(copyError)).slice(0, 80);
          diag.push(`copy:err:${message}`);
        }
        throw copyError;
      }
      try {
        const result = queryObjectId(copyPath, false, key);
        objectId = result.objectId;
        resolved = true;
        if (diag) {
          diag.push("via:copy");
          diag.push(result.found ? "row:yes" : "row:no");
        }
      } catch (openError) {
        if (diag) {
          const message = (openError instanceof Error ? openError.message : String(openError)).slice(0, 80);
          diag.push(`copyopen:err:${message}`);
        }
      }
    } catch (e) {
      // mkdtemp itself failed, or the copy step already recorded its
      // own token above; either way the read stays unresolved.
      if (diag && tmpDir === null) {
        const message = (e instanceof Error ? e.message : String(e)).slice(0, 80);
        diag.push(`copy:err:${message}`);
      }
    } finally {
      if (tmpDir) {
        try {
          await rm(tmpDir, { recursive: true, force: true });
        } catch {
          // best-effort cleanup only
        }
      }
    }
  }
  if (!resolved) return null;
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
      const bytes = await readFile(path);
      if (diag) diag.push("obj:yes");
      return bytes;
    } catch {
      // try the next layout
    }
  }
  if (diag) diag.push("obj:no");
  return null;
}

// Upper bound for a package this reader will hold in memory.
const MAX_ZIP_BYTES = 512 * 1024 * 1024;

// Loads one blob's bytes: an absolute (http/https) URL is fetched
// first and any failure falls back to the disk blob store. When a diag
// array is passed, each stage appends a short token describing what
// happened (URL shape, fetch outcome, disk outcome, and the per-root
// disk breakdown from loadBlobBytes); callers that pass no diag
// (inspectZip) get exactly the previous behavior.
async function loadZipBytes(url: string, key: string, diag?: string[]): Promise<Buffer | null> {
  if (diag) {
    diag.push(
      url === ""
        ? "url:empty"
        : url.startsWith("http://") || url.startsWith("https://")
          ? "url:http"
          : "url:other",
    );
  }
  if (url.startsWith("http://") || url.startsWith("https://")) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (res.ok) {
        const declared = Number(res.headers.get("content-length") ?? "");
        if (Number.isFinite(declared) && declared > MAX_ZIP_BYTES) {
          diag?.push("fetch:toolarge");
          return null;
        }
        const bytes = Buffer.from(await res.arrayBuffer());
        if (bytes.byteLength > MAX_ZIP_BYTES) {
          diag?.push("fetch:toolarge");
          return null;
        }
        diag?.push("fetch:ok");
        return bytes;
      }
      diag?.push(`fetch:status${res.status}`);
    } catch {
      diag?.push("fetch:error");
      // fall through to the disk read
    }
  }
  const bytes = await loadBlobBytes(key, diag);
  diag?.push(bytes ? "disk:ok" : "disk:null");
  return bytes;
}

// Reads one blob's bytes from this space's blob store on disk (the live
// store first, then staged audit/build stores as a fallback). Roots are
// tried in a fixed order — HATCH_SPACE_DIR itself, then process.cwd(),
// then each staged fallback folder — and when a diag array is passed
// each root tried appends its own breakdown via readBlobBytes.
async function loadBlobBytes(key: string, diag?: string[]): Promise<Buffer | null> {
  const roots: string[] = [];
  const spaceDir = process.env["HATCH_SPACE_DIR"];
  if (spaceDir) roots.push(spaceDir);
  if (!roots.includes(process.cwd())) roots.push(process.cwd());
  for (const root of roots) {
    const bytes = await readBlobBytes(root, key, diag);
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
        const bytes = await readBlobBytes(dir.path, key, diag);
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
    const diag: string[] = [];
    try {
      const safe = sanitizeUploadName(filename);
      if (!safe) return { ok: false, path: null, diag: "stage:sanitize" };
      const bytes = await loadZipBytes(url, key, diag);
      if (!bytes) {
        diag.push("bytes:none");
        return { ok: false, path: null, diag: diag.join(";") };
      }
      diag.push("bytes:ok");
      // The space folder is read-only for the privileged process
      // (production evidence: mkdir under it failed with EROFS), so the
      // materialized copy lives in a fixed subfolder of the OS temp
      // dir, which the copy-based blob read already proved writable.
      // The folder and file modes keep the copy readable by the
      // separate install-task process.
      const dir = join(tmpdir(), "space-packager-uploads");
      try {
        await mkdir(dir, { recursive: true, mode: 0o755 });
        const path = join(dir, `${runId}-${safe}`);
        await writeFile(path, bytes, { mode: 0o644 });
        return { ok: true, path, diag: null };
      } catch (e) {
        const message = (e instanceof Error ? e.message : String(e)).slice(0, 120);
        diag.push(
          "stage:write",
          `dir:${dir}`,
          process.env["HATCH_SPACE_DIR"] ? "env:set" : "env:unset",
          `err:${message}`,
        );
        return { ok: false, path: null, diag: diag.join(";") };
      }
    } catch (e) {
      const message = (e instanceof Error ? e.message : String(e)).slice(0, 120);
      diag.push("stage:error", `err:${message}`);
      return { ok: false, path: null, diag: diag.join(";") };
    }
  },
  cleanupMaterialized: async ({ runId }) => {
    // Best-effort: sweep the temp-folder copies (the current write
    // target) and any copies an older build left under the space's
    // uploads/ folder. A missing folder or a failed removal never
    // changes the caller's outcome.
    const prefix = `${runId}-`;
    const dirs = [join(tmpdir(), "space-packager-uploads"), join(spaceDir(), "uploads")];
    for (const dir of dirs) {
      let entries: string[];
      try {
        entries = await readdir(dir);
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (entry.startsWith(prefix)) {
          try {
            await rm(join(dir, entry), { force: true });
          } catch {
            // best-effort only
          }
        }
      }
    }
    return { ok: true };
  },
});
