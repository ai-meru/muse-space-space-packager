import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim, fileToBase64 } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Run = State["runs"][number];
type SpaceEntry = State["spaces"][number];
type Lang = "jp" | "en";

// ---------------------------------------------------------------------------
// UI strings. The Japanese text is the established source wording, kept
// verbatim; the English is its translation, written as natural English
// (sentence order and breaks may differ) without changing the meaning,
// conditions, or steps. Proper data — space names, slugs, file names —
// is never translated.
// ---------------------------------------------------------------------------

const STR = {
  jp: {
    kindLabel: { list: "一覧取得", export: "パッケージ化", install: "インストール" } as Record<Run["kind"], string>,
    statusLabel: {
      running: "実行中",
      succeeded: "完了",
      stopped: "停止（報告あり）",
      failed: "失敗",
      lost: "結果未受信",
      ready: "作成待ち",
    } as Record<Run["status"], string>,
    languageLabel: "言語：日本語",
    taskFailureAlert: (taskLabel: string, time: string) =>
      `${taskLabel}が結果を保存せずに終了しました（${time}に検出）。履歴に「結果未受信」として残っています。`,
    busyText: {
      list: "スペース一覧を取得しています…",
      export: "パッケージ化を実行しています…",
      install: "インストールを実行しています…",
    } as Record<Run["kind"], string>,
    busyStarted: (time: string, elapsed: string) => `（${time}開始・${elapsed}）`,
    busyElapsed: (min: number) => (min < 1 ? "1分未満" : `${min}分経過`),
    exportHeading: "パッケージ化",
    exportDesc1: "対象のスペースを配布用 ZIP にします。",
    exportDesc2:
      "ライブラリは ZIP ファイルを表示しない仕様です。ダウンロードするには、実行履歴の「ダウンロード依頼文をコピー」をチャットに貼ってください。",
    targetSpace: "対象スペース",
    refreshList: "一覧を更新",
    lastFetched: "最終取得",
    loading: "読み込み中…",
    noSpaceList: "まだ一覧がありません。「一覧を更新」を押すと、裏でエージェントがスペースの一覧を取得します。",
    kindFullstack: "フルスタック",
    kindStatic: "静的",
    dataHandling: "データ（DB の中身）の扱い",
    dataExclude: "初期化する（データを含めない）",
    dataExcludeNote: "インストール先は空のデータで始まります",
    dataInclude: "データを含める",
    dataIncludeNote: "現在の DB の中身ごとパッケージに入ります",
    packageButton: "パッケージ化",
    exportNote: "実行前にソースコードを走査し、個人情報・認証情報が見つかったら ZIP 化を止めて報告します。",
    exportTimeNote: "パッケージ化には数分かかる場合があります。",
    installHeading: "インストール",
    installDesc:
      "パッケージからソースコードを取り込み、スペースを導入します。不審なソースコードを発見した場合はインストールを中断します。検査と照合が終わると「作成待ち」になり、スペースの作成はチャット側の Muse が仕上げます。",
    inputMethod: "入力方法",
    tabZip: "ZIP ファイル",
    tabGithub: "GitHub リポジトリ",
    chooseZip: "ZIP ファイルを選ぶ",
    uploading: "アップロード中…",
    uploadedLabel: "アップロード済み",
    noUpload: "まだ ZIP がアップロードされていません。",
    githubUrlLabel: "GitHub リポジトリ URL",
    githubPlaceholder: "https://github.com/ユーザー名/リポジトリ名",
    githubError: "GitHub リポジトリの URL（https://github.com/ユーザー名/リポジトリ名）を入力してください。",
    githubNote: "対応するのは GitHub リポジトリのみです（ZIP の直リンクはファイル選択側で扱います）。",
    installButton: "インストール",
    pkgContentsLabel: "パッケージの内容",
    pkgFiles: (n: number) => `ファイル ${n} 件`,
    pkgSize: (size: string) => `展開後の合計 ${size}`,
    pkgDataIncluded: "データを含みます",
    pkgDataExcluded: "データは含まれていません（初期化されます）",
    historyHeading: "実行履歴",
    historyNote: "履歴の項目は、実行したときの言語で表示されます。",
    noRuns: "まだ実行履歴はありません。",
    runStarted: (time: string) => `${time}開始`,
    runFinished: (time: string) => ` ・ ${time}終了`,
    savedTo: "保存先",
    dataLineIncluded: "含めたパッケージです",
    dataLineExcluded: "含めていません（初期化）",
    dataLabel: "データ",
    replacementsTitle: (n: number) => `自動で置換した箇所（${n}件）`,
    replacementsNote: "環境固有のパス参照が見つかったので、パッケージ側のコピーだけを置換して続行しました。",
    newSpace: "新しいスペース",
    hashCheck: "ハッシュ照合",
    cronCheck: "定期ジョブ確認",
    readyNote:
      "検査と照合は完了しています。スペースの作成はチャット側の Muse が行います。「作成依頼文をコピー」をチャットに貼ってください。",
    readySpace: "作成するスペース",
    appFolder: "展開した app/ フォルダ",
    cronDeclared: "宣言あり",
    cronNoneDeclared: "宣言なし",
    copyCreation: "作成依頼文をコピー",
    creationAria: (target: string) => `インストール（${target}）の作成依頼文をコピー`,
    creationCopiedInline: "作成依頼文をコピーしました。どのチャットに貼っても作成を依頼できます。",
    creationManual:
      "自動でコピーできませんでした。下の作成依頼文を手動でコピーしてください。どのチャットに貼っても作成を依頼できます。",
    creationTextLabel: "作成依頼文",
    stoppedLead: "この実行は中止しています。",
    stoppedNoPackage: "パッケージ（ZIP）は作られていません。",
    stoppedNoSpace: "スペースは作られていません。",
    stoppedConsult: "続行するには、検出された内容をどう扱うかの判断が必要です。チャットに相談してください。",
    reasonLabel: "理由",
    findingsTitle: "検出された内容",
    reportedTitle: "報告された内容",
    copyConsult: "相談文をコピー",
    consultAria: (kindLabel: string, target: string) => `${kindLabel}（${target}）の相談文をコピー`,
    consultCopiedInline: "相談文をコピーしました。どのチャットに貼っても相談できます。",
    consultManual:
      "自動でコピーできませんでした。下の相談文を手動でコピーしてください。どのチャットに貼っても相談できます。",
    consultTextLabel: "相談文",
    copyDownload: "ダウンロード依頼文をコピー",
    downloadAria: (target: string) => `パッケージ化（${target}）のダウンロード依頼文をコピー`,
    downloadCopiedInline: "ダウンロード依頼文をコピーしました。どのチャットに貼っても依頼できます。",
    downloadManual:
      "自動でコピーできませんでした。下の依頼文を手動でコピーしてください。どのチャットに貼っても依頼できます。",
    downloadTextLabel: "ダウンロード依頼文",
    noticeListFailed: "一覧の取得を開始できませんでした。",
    noticeExportFailed: "パッケージ化を開始できませんでした。",
    noticeInstallFailed: "インストールを開始できませんでした。",
    noticeUploaded: (filename: string, size: string) => `「${filename}」（${size}）をアップロードしました。`,
    noticeUploadFailed: "ZIP のアップロードに失敗しました。ファイルサイズを確認してください。",
    noticeConsultCopied: "相談文をコピーしました。どのチャットに貼っても相談できます。",
    noticeConsultManual:
      "相談文を自動でコピーできませんでした。実行履歴の項目に表示した相談文を手動でコピーしてください。",
    noticeDownloadCopied: "ダウンロード依頼文をコピーしました。どのチャットに貼っても依頼できます。",
    noticeDownloadManual:
      "ダウンロード依頼文を自動でコピーできませんでした。実行履歴の項目に表示した依頼文を手動でコピーしてください。",
    noticeCreationCopied: "作成依頼文をコピーしました。どのチャットに貼っても作成を依頼できます。",
    noticeCreationManual:
      "作成依頼文を自動でコピーできませんでした。実行履歴の項目に表示した依頼文を手動でコピーしてください。",
    noticeStateFailed: "状態を取得できませんでした。時間をおいて再読み込みしてください。",
    noticeLangSaveFailed: "言語設定を保存できませんでした。",
  },
  en: {
    kindLabel: { list: "Space list retrieval", export: "Packaging", install: "Installation" } as Record<Run["kind"], string>,
    statusLabel: {
      running: "Running",
      succeeded: "Completed",
      stopped: "Stopped (report available)",
      failed: "Failed",
      lost: "No result received",
      ready: "Ready to create",
    } as Record<Run["status"], string>,
    languageLabel: "Language: English",
    taskFailureAlert: (taskLabel: string, time: string) =>
      `The ${taskLabel} ended without saving its result (detected at ${time}). It is recorded in the history as “No result received”.`,
    busyText: {
      list: "Fetching space list…",
      export: "Packaging…",
      install: "Installing…",
    } as Record<Run["kind"], string>,
    busyStarted: (time: string, elapsed: string) => `(started ${time}, ${elapsed})`,
    busyElapsed: (min: number) => (min < 1 ? "under 1 min elapsed" : `${min} min elapsed`),
    exportHeading: "Packaging",
    exportDesc1: "Turn the target space into a ZIP for distribution.",
    exportDesc2:
      "The Library does not display ZIP files. To download a package, select \"Copy download request\" in the run history, then paste the copied request into a chat.",
    targetSpace: "Target space",
    refreshList: "Fetch space list",
    lastFetched: "Last fetched",
    loading: "Loading…",
    noSpaceList: "There is no list yet. Press “Fetch space list” and an agent will fetch the list of spaces in the background.",
    kindFullstack: "Full-stack",
    kindStatic: "Static",
    dataHandling: "How to handle the data (the database contents)",
    dataExclude: "Start empty (exclude data)",
    dataExcludeNote: "The installed space starts with an empty database.",
    dataInclude: "Include the data",
    dataIncludeNote: "The package includes the current database contents.",
    packageButton: "Package",
    exportNote:
      "Before packaging, the source code is scanned. If personal information or credentials are found, packaging stops and the findings are reported instead of creating the ZIP.",
    exportTimeNote: "Packaging may take a few minutes.",
    installHeading: "Install",
    installDesc:
      "Import the source code from a package and install it as a space. If suspicious source code is found, the installation will be stopped. Once the checks and verification pass, the run becomes “Ready to create”, and Muse in chat finishes the job by creating the space.",
    inputMethod: "Input method",
    tabZip: "ZIP file",
    tabGithub: "GitHub repository",
    chooseZip: "Choose a ZIP file",
    uploading: "Uploading…",
    uploadedLabel: "Uploaded",
    noUpload: "No ZIP has been uploaded yet.",
    githubUrlLabel: "GitHub repository URL",
    githubPlaceholder: "https://github.com/username/repository",
    githubError: "Enter a GitHub repository URL (https://github.com/username/repository).",
    githubNote: "This option supports GitHub repositories only. For a direct ZIP link, use the ZIP file option instead.",
    installButton: "Install",
    pkgContentsLabel: "Package contents",
    pkgFiles: (n: number) => `${n} file${n === 1 ? "" : "s"}`,
    pkgSize: (size: string) => `${size} uncompressed in total`,
    pkgDataIncluded: "Data is included.",
    pkgDataExcluded: "Data is not included (the space starts empty).",
    historyHeading: "Run history",
    historyNote: "Run history entries are shown in the language used when the run was executed.",
    noRuns: "There are no runs yet.",
    runStarted: (time: string) => `Started ${time}`,
    runFinished: (time: string) => ` · Finished ${time}`,
    savedTo: "Saved to",
    dataLineIncluded: "Data is included in the package.",
    dataLineExcluded: "No data included. The installed space starts empty.",
    dataLabel: "Data",
    replacementsTitle: (n: number) => `Automatic replacements (${n})`,
    replacementsNote:
      "Environment-specific path references were found. The references were replaced only in the copy being packaged, and packaging continued.",
    newSpace: "New space",
    hashCheck: "Hash verification",
    cronCheck: "Scheduled job check",
    readyNote:
      "Inspection and hash verification are complete. The space itself is created by Muse in chat — copy the creation request and paste it into a chat.",
    readySpace: "Space to create",
    appFolder: "Extracted app/ folder",
    cronDeclared: "Declared",
    cronNoneDeclared: "None declared",
    copyCreation: "Copy creation request",
    creationAria: (target: string) => `Copy the creation request for installation (${target})`,
    creationCopiedInline: "Creation request copied. Paste it into any chat to have the space created.",
    creationManual:
      "It could not be copied automatically. Please copy the creation request below manually. Paste it into any chat to have the space created.",
    creationTextLabel: "Creation request",
    stoppedLead: "This run has been stopped.",
    stoppedNoPackage: "No package (ZIP) has been created.",
    stoppedNoSpace: "No space has been created.",
    stoppedConsult: "To continue, a decision is needed on how to handle the findings. Please discuss in chat.",
    reasonLabel: "Reason",
    findingsTitle: "Findings",
    reportedTitle: "Reported details",
    copyConsult: "Copy consultation message",
    consultAria: (kindLabel: string, target: string) => `Copy the consultation message for ${kindLabel} (${target})`,
    consultCopiedInline: "Consultation message copied. Paste it into any chat to discuss how to proceed.",
    consultManual:
      "It could not be copied automatically. Please copy the consultation message below manually. Paste it into any chat to discuss how to proceed.",
    consultTextLabel: "Consultation message",
    copyDownload: "Copy download request",
    downloadAria: (target: string) => `Copy the download request for packaging (${target})`,
    downloadCopiedInline: "Download request copied. Paste it into any chat to request the file.",
    downloadManual:
      "Could not copy the download request automatically. Copy the request below manually and paste it into any chat to request the file.",
    downloadTextLabel: "Download request",
    noticeListFailed: "Could not start fetching the list.",
    noticeExportFailed: "Could not start packaging.",
    noticeInstallFailed: "Could not start the installation.",
    noticeUploaded: (filename: string, size: string) => `Uploaded “${filename}” (${size}).`,
    noticeUploadFailed: "The ZIP upload failed. Please check the file size.",
    noticeConsultCopied: "Consultation message copied. Paste it into any chat to discuss how to proceed.",
    noticeConsultManual:
      "The consultation message could not be copied automatically. Please copy it manually from the text shown in that run's history entry.",
    noticeDownloadCopied: "Download request copied. Paste it into any chat to request the file.",
    noticeDownloadManual:
      "The download request could not be copied automatically. Please copy it manually from the text shown in that run's history entry.",
    noticeCreationCopied: "Creation request copied. Paste it into any chat to have the space created.",
    noticeCreationManual:
      "The creation request could not be copied automatically. Please copy it manually from the text shown in that run's history entry.",
    noticeStateFailed: "Could not load the current state. Please reload after a while.",
    noticeLangSaveFailed: "Could not save the language setting.",
  },
};

type Strings = (typeof STR)["jp"];

function statusClass(status: Run["status"]): string {
  switch (status) {
    case "running":
      return "bg-[var(--accent)] text-[var(--on-accent)]";
    case "succeeded":
      return "bg-emerald-700 text-white dark:bg-emerald-600";
    case "ready":
      return "bg-sky-700 text-white dark:bg-sky-600";
    case "stopped":
      return "bg-amber-600 text-white dark:bg-amber-500 dark:text-black";
    default:
      return "bg-red-700 text-white dark:bg-red-600";
  }
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function localeOf(lang: Lang): string {
  return lang === "en" ? "en-US" : "ja-JP";
}

// Times render in the user's timezone as held by Muse (saved into the
// space by agent tasks and returned by getState). Until one is saved,
// they fall back to the device's local timezone.
function formatInZone(
  iso: string,
  lang: Lang,
  tz: string | null,
  options: Intl.DateTimeFormatOptions,
): string {
  const date = new Date(iso);
  if (tz) {
    try {
      return date.toLocaleString(localeOf(lang), { ...options, timeZone: tz });
    } catch {
      // Unusable zone name: fall through to the device-local rendering.
    }
  }
  return date.toLocaleString(localeOf(lang), options);
}

function formatTime(iso: string, lang: Lang, tz: string | null): string {
  return formatInZone(iso, lang, tz, {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateTime(iso: string, lang: Lang, tz: string | null): string {
  return formatInZone(iso, lang, tz, {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await Promise.race([
        navigator.clipboard.writeText(text),
        new Promise<never>((_resolve, reject) => {
          setTimeout(() => reject(new Error("clipboard timeout")), 2000);
        }),
      ]);
      return true;
    }
  } catch {
    // fall through to the execCommand fallback
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

// Display-only wording pass for run text written by agent tasks. Older
// saved summaries can carry internal terms (the internal name for the
// import method, raw manifest field names like "includesData: false");
// the stored records are never rewritten — the plain wording is applied
// only when rendering (and when building the consultation text, which
// is copied from what the user sees). Both languages are handled: the
// Japanese replacements apply to Japanese text, the English ones to
// English text, so a record reads correctly whichever language the UI
// is currently showing.
function plainWording(text: string): string {
  if (isJapaneseText(text)) {
    return text
      .replace(/方法\s*A/g, "ソースをそのまま取り込む方法")
      .replace(/includesData\s*[:：]\s*false/gi, "データを含めない設定")
      .replace(/includesData\s*[:：]\s*true/gi, "データを含める設定")
      .replace(/includesData/gi, "データの扱い");
  }
  return text
    .replace(/Method\s*A\b/g, "the approach that imports the source as-is")
    .replace(/includesData\s*[:：]\s*false/gi, "the option to exclude data")
    .replace(/includesData\s*[:：]\s*true/gi, "the option to include data")
    .replace(/includesData/gi, "how the data is handled");
}

// Display-only completion line for a succeeded export, built in the
// currently selected language. Stored summaries for export runs tend to
// run long — pre-check results, manifest / INSTALL.md / SHA256SUMS
// details, hash-check results, excluded-file lists — but all of that is
// either shown in its own field below (saved location, SHA-256, data)
// or is package-internal detail the reader does not need. The
// completion line is therefore rebuilt from the structured record
// (target name, slug, includeData) into a single sentence, and the
// stored summary is not rewritten. Falls back to the plain stored
// summary only when there is no target to name.
function exportSuccessSummary(run: Run, targetName: string | null, lang: Lang): string | null {
  if (run.kind !== "export" || run.status !== "succeeded") return null;
  const name = targetName ?? (run.target || null);
  if (!name) return null;
  const includeData = run.detail?.["includeData"];
  if (lang === "en") {
    const enSlugPart = targetName && run.target && targetName !== run.target ? ` (${run.target})` : "";
    const dataPart = includeData === true ? " with data" : includeData === false ? " without data" : "";
    return `Packaged “${name}”${enSlugPart}${dataPart}.`;
  }
  const slugPart = targetName && run.target && targetName !== run.target ? `（${run.target}）` : "";
  const dataPart = includeData === true ? "データを含めて" : includeData === false ? "データなしで" : "";
  return `「${name}」${slugPart}を${dataPart}パッケージ化しました。`;
}

// Whether a stored text is Japanese (older records predate language
// switching and are Japanese; a record's own language decides how the
// shortening below treats it, not the current UI language).
function isJapaneseText(text: string): boolean {
  return /[぀-ヿ一-鿿]/.test(text);
}

// Shortened reason for a stopped run, display-only (stored records are
// never rewritten). Agent summaries for stopped runs tend to repeat, in
// prose, details that are already listed under the findings. When
// findings exist, the reason shown here is cut back to the cause alone
// — in Japanese, up to the first 〜ため clause, otherwise the first
// sentence; in English, the first sentence — followed by a pointer to
// the findings list, in the record's own language. Without findings
// there is nowhere to point, so the summary is shown in full.
function stoppedReason(summary: string, hasFindings: boolean): string {
  const raw = plainWording(summary).trim();
  // Older English records end with the previous phrasing of the pointer
  // to the findings; normalize it to the current wording on display.
  const text = raw.replace(/See the detected findings for details\./g, "See \"Findings\" for details.");
  if (!text || !hasFindings) return text;
  if (text.includes("詳細は検出された内容") || text.includes("See \"Findings\" for details.")) return text;
  if (isJapaneseText(text)) {
    const note = "詳細は検出された内容を確認してください。";
    const tameIdx = text.indexOf("ため");
    if (tameIdx >= 0 && text.length > tameIdx + 3) {
      return `${text.slice(0, tameIdx + 2)}。${note}`;
    }
    const firstEnd = text.indexOf("。");
    if (firstEnd >= 0 && text.length > firstEnd + 1) {
      return `${text.slice(0, firstEnd + 1)}${note}`;
    }
    return text.endsWith("。") ? `${text}${note}` : `${text}。${note}`;
  }
  const note = "See \"Findings\" for details.";
  const firstEnd = text.indexOf(". ");
  if (firstEnd >= 0 && text.length > firstEnd + 2) {
    return `${text.slice(0, firstEnd + 1)} ${note}`;
  }
  return text.endsWith(".") ? `${text} ${note}` : `${text}. ${note}`;
}

function strDetail(detail: Run["detail"], key: string): string | null {
  const v = detail?.[key];
  return typeof v === "string" && v.length > 0 ? v : null;
}

function boolDetail(detail: Run["detail"], key: string): boolean | null {
  const v = detail?.[key];
  return typeof v === "boolean" ? v : null;
}

// Declared scheduled jobs recorded on a "ready" install run: an array of
// short descriptions, or null when the record carries none.
function cronJobsOf(detail: Run["detail"]): string[] | null {
  const v = detail?.["cronJobs"];
  if (!Array.isArray(v)) return null;
  return v.filter((x): x is string => typeof x === "string");
}

function findingsOf(detail: Run["detail"]): string[] {
  const v = detail?.["findings"];
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string");
}

type Replacement = { file: string; original: string; replacement: string };

function replacementsOf(detail: Run["detail"]): Replacement[] {
  const v = detail?.["replacements"];
  if (!Array.isArray(v)) return [];
  const out: Replacement[] = [];
  for (const item of v) {
    if (typeof item !== "object" || item === null) continue;
    const rec = item as Record<string, unknown>;
    if (
      typeof rec["file"] === "string" &&
      typeof rec["original"] === "string" &&
      typeof rec["replacement"] === "string"
    ) {
      out.push({ file: rec["file"], original: rec["original"], replacement: rec["replacement"] });
    }
  }
  return out;
}

// 相談文 (consultation text) for a stopped run, built in the currently
// selected language. Self-contained: it can be pasted into ANY chat and
// the consultation can proceed from the text alone. It opens by naming
// this packager and which operation stopped, then gives what happened
// (target space name/slug, run date/time), the detected findings, the
// current situation (stopped; a decision is needed before anything
// continues), and what the receiving side is asked to decide with the
// user. Read-only: building or copying this text never touches any
// record.
function buildConsultationText(run: Run, targetName: string | null, lang: Lang, savedTz: string | null): string {
  // The run times are formatted in the same zone the screen uses — the
  // saved user timezone when present, otherwise the device's local zone —
  // and the zone actually used is named on the run-times line.
  const tz = savedTz ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const isExport = run.kind === "export";
  const findings = findingsOf(run.detail);
  const sourceName = strDetail(run.detail, "sourceName");
  const sourceSlug = strDetail(run.detail, "sourceSlug");
  if (lang === "en") {
    const kindLabel = isExport ? "packaging" : "installation";
    const targetLine = isExport
      ? `Target space: ${targetName ?? run.target} (slug: ${run.target})`
      : sourceName || sourceSlug
        ? `Target package: ${sourceName ?? sourceSlug} (original slug: ${sourceSlug ?? "unknown"}, input: ${run.target})`
        : `Target package: ${run.target}`;
    return [
      `${isExport ? "A packaging run" : "An installation run"} in Space Packager has been stopped. Please review the findings below and discuss how to proceed with the user.`,
      "",
      "What happened:",
      targetLine,
      `Run times: started ${formatDateTime(run.startedAt, lang, tz)}${run.finishedAt ? `, stopped ${formatDateTime(run.finishedAt, lang, tz)}` : ""} (time zone: ${tz})`,
      run.summary
        ? `Reason it stopped: ${stoppedReason(run.summary, findings.length > 0)}`
        : "Reason it stopped: (not recorded)",
      "",
      "Findings:",
      ...(findings.length > 0 ? findings.map((f) => `- ${plainWording(f)}`) : ["- (not recorded)"]),
      "",
      `Current situation: The ${kindLabel} has been stopped, and ${isExport ? "no package (ZIP) has been created" : "no space has been created"}. It cannot continue as it stands; a decision is needed on how to handle the findings.`,
      "",
      "What needs deciding: Please discuss with the user how to handle the findings — for example, fix the target side and try again, judge it acceptable and continue, or cancel — and decide how to proceed from here.",
    ].join("\n");
  }
  const kindLabel = isExport ? "パッケージ化" : "インストール";
  const targetLine = isExport
    ? `対象スペース：${targetName ?? run.target}（スラッグ：${run.target}）`
    : sourceName || sourceSlug
      ? `対象パッケージ：${sourceName ?? sourceSlug}（元のスラッグ：${sourceSlug ?? "不明"}、入力：${run.target}）`
      : `対象パッケージ：${run.target}`;
  return [
    `これは、スペース・パッケージャーの${kindLabel}が停止した件についての相談文です。`,
    "",
    "内容を読んで、ユーザーと相談して進め方を決めてください。",
    "",
    "何が起きたか：",
    targetLine,
    `実行日時：${formatDateTime(run.startedAt, lang, tz)}開始${run.finishedAt ? `、${formatDateTime(run.finishedAt, lang, tz)}に停止` : ""}（タイムゾーン: ${tz}）`,
    run.summary ? `停止の理由：${stoppedReason(run.summary, findings.length > 0)}` : "停止の理由：（記録なし）",
    "",
    "検出された内容：",
    ...(findings.length > 0 ? findings.map((f) => `- ${plainWording(f)}`) : ["- （記録なし）"]),
    "",
    `現在の状況：${kindLabel}は停止していて、${isExport ? "パッケージ（ZIP）は作られていません" : "スペースは作られていません"}。このままでは続行できず、検出された内容をどう扱うか、判断が必要です。`,
    "",
    "決めてほしいこと：検出された内容の扱い（対象側を直してからやり直す、問題ないと判断して続行する、取りやめる、など）と、今後の進め方をユーザーと相談して決めてください。",
  ].join("\n");
}

// ダウンロード依頼文 (download request text) for a succeeded export,
// built in the currently selected language. Self-contained: pasted into
// any chat, it identifies the package as one created by this packager,
// names the target space (name + slug), the ZIP filename and its saved
// path, and asks for the file to be attached to that chat. Read-only:
// building or copying this text never touches any record.
function buildDownloadRequestText(run: Run, targetName: string | null, lang: Lang): string | null {
  if (run.kind !== "export" || run.status !== "succeeded") return null;
  const zipPath = strDetail(run.detail, "zipPath");
  if (!zipPath) return null;
  const zipFilename = strDetail(run.detail, "zipFilename") ?? zipPath.split("/").filter(Boolean).pop() ?? zipPath;
  const name = targetName ?? strDetail(run.detail, "targetName") ?? run.target;
  const slug = run.target;
  if (lang === "en") {
    return `Please attach the package ‘${zipFilename}’ created with the Space Packager (target: ${name} / ${slug}, saved at: ${zipPath}) to this chat.`;
  }
  return `スペース・パッケージャーで作成したパッケージ『${zipFilename}』（対象: ${name}／${slug}、保存先: ${zipPath}）を、このチャットに添付してください。`;
}

type ConsultState = { copied: boolean; text: string } | null;
type DownloadState = { copied: boolean; text: string } | null;
type CreationState = { copied: boolean; text: string } | null;

// 作成依頼文 (creation request text) for a "ready" install run, built in
// the currently selected language. Self-contained: pasted into any chat,
// it gives Muse in that chat everything needed to finish the install —
// the target space's name and slug, the extracted app/ folder's absolute
// path, the space kind, whether data is included, and whether scheduled
// jobs are declared — and asks for the source to be imported as-is, with
// only the established allowances, a post-creation hash check against
// SHA256SUMS.txt, and a report (not a re-registration) when scheduled
// jobs are declared. Read-only: building or copying this text never
// touches any record.
function buildCreationRequestText(run: Run, lang: Lang): string | null {
  if (run.kind !== "install" || run.status !== "ready") return null;
  const d = run.detail;
  const newName = strDetail(d, "newName") ?? strDetail(d, "sourceName");
  const newSlug = strDetail(d, "newSlug") ?? strDetail(d, "sourceSlug");
  const appPath = strDetail(d, "extractedAppPath");
  if (!newName || !newSlug || !appPath) return null;
  const kind = strDetail(d, "kind");
  const includesData = boolDetail(d, "includesData");
  const cronJobs = cronJobsOf(d);
  const cronList = cronJobs ?? [];
  const hasCron: boolean | null = cronJobs === null ? null : cronJobs.length > 0;
  if (lang === "en") {
    return [
      "In Space Packager, an installation run has passed inspection and hash verification and is ready to be created. Please create the space from the package.",
      "",
      `Space to create: ${newName} (slug: ${newSlug})`,
      `Extracted app/ folder: ${appPath}`,
      `Kind: ${kind === "static" ? "Static" : kind === "fullstack" ? "Full-stack" : "Unknown"}`,
      `Data: ${includesData === true ? "Included" : includesData === false ? "Not included (the space starts with an empty database)" : "Unknown"}`,
      `Scheduled job declarations: ${hasCron === true ? `Yes (${cronList.length})` : hasCron === false ? "None" : "Unknown"}`,
      ...(hasCron === true ? cronList.map((j) => `- ${j}`) : []),
      "",
      "Please create the space by importing the source in this folder exactly as it is. Do not reimplement or regenerate it.",
      "The only permitted changes are the name, slug, description, and title, the name field in package.json, and the automatic platformVersion update. Treat icon.webp as outside the scope of hash verification, since it is regenerated on registration.",
      "After creating the space, verify the created files against the entries in the package's SHA256SUMS.txt.",
      "If scheduled jobs are declared, do not re-register them; just report that they are declared.",
    ].join("\n");
  }
  return [
    "スペース・パッケージャーで、インストールの検査と照合が完了し、作成待ちになっているパッケージがあります。スペースの作成をお願いします。",
    "",
    `作成するスペース：${newName}（スラッグ：${newSlug}）`,
    `展開した app/ フォルダ：${appPath}`,
    `種別：${kind === "static" ? "静的" : kind === "fullstack" ? "フルスタック" : "不明"}`,
    `データ：${includesData === true ? "含みます" : includesData === false ? "含まれていません（空のデータベースで初期化してください）" : "不明"}`,
    `定期ジョブの宣言：${hasCron === true ? `あり（${cronList.length}件）` : hasCron === false ? "なし" : "不明"}`,
    ...(hasCron === true ? cronList.map((j) => `- ${j}`) : []),
    "",
    "このフォルダのソースをそのまま取り込んでスペースを作成してください。再実装・再生成はしないでください。",
    "変更は名前・スラッグ・説明・タイトル・package.json の name と platformVersion の自動更新のみとし、icon.webp は照合対象外としてください（登録時に再生成されるため）。",
    "作成後に、パッケージの SHA256SUMS.txt の記載と照合してください。",
    "定期ジョブの宣言がある場合は、再登録はせず、その旨を報告してください。",
  ].join("\n");
}

function RunDetail({
  run,
  targetName,
  consultState,
  onConsult,
  t,
  lang,
}: {
  run: Run;
  targetName: string | null;
  consultState: ConsultState;
  onConsult: (run: Run) => void;
  t: Strings;
  lang: Lang;
}) {
  const d = run.detail;
  const findings = findingsOf(d);
  const replacements = replacementsOf(d);
  const zipPath = strDetail(d, "zipPath");
  const zipSize = typeof d?.["zipSize"] === "number" ? (d["zipSize"] as number) : null;
  const zipSha = strDetail(d, "zipSha256");
  const newSlug = strDetail(d, "newSlug");
  const newName = strDetail(d, "newName");
  const extractedAppPath = strDetail(d, "extractedAppPath");
  const readyKind = strDetail(d, "kind");
  const readyIncludesData = boolDetail(d, "includesData");
  const readyCronJobs = cronJobsOf(d);
  const ready = run.kind === "install" && run.status === "ready";
  const hashResult = strDetail(d, "hashResult");
  const cronResult = strDetail(d, "cronResult");
  const stopped = run.status === "stopped";
  const exportDone = exportSuccessSummary(run, targetName, lang);
  return (
    <div className="mt-2 space-y-1.5 text-sm text-[var(--dim)]">
      {exportDone && !stopped ? (
        <p className="text-[var(--text)]">{exportDone}</p>
      ) : (
        run.summary && !stopped && <p className="text-[var(--text)]">{plainWording(run.summary)}</p>
      )}
      {run.kind === "export" && zipPath && (
        <p>
          {t.savedTo}: <span className="font-mono text-[13px] break-all text-[var(--text)]">{zipPath}</span>
          {zipSize !== null && <span>{lang === "en" ? ` (${formatBytes(zipSize)})` : `（${formatBytes(zipSize)}）`}</span>}
        </p>
      )}
      {run.kind === "export" && zipSha && (
        <p>
          SHA-256: <span className="font-mono text-[12px] break-all">{zipSha}</span>
        </p>
      )}
      {run.kind === "export" && d?.["includeData"] !== null && d?.["includeData"] !== undefined && (
        <p>
          {t.dataLabel}: {d["includeData"] === true ? t.dataLineIncluded : t.dataLineExcluded}
        </p>
      )}
      {run.kind === "export" && replacements.length > 0 && (
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] p-3">
          <p className="font-medium text-[var(--text)]">{t.replacementsTitle(replacements.length)}</p>
          <p className="mt-0.5 text-xs">{t.replacementsNote}</p>
          <ul className="mt-2 space-y-2">
            {replacements.map((r, i) => (
              <li key={i}>
                <span className="block font-mono text-[13px] text-[var(--text)]">{r.file}</span>
                <span className="block font-mono text-[12px] break-all">
                  {r.original} → <span className="text-[var(--text)]">{r.replacement}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {run.kind === "install" && newSlug && run.status !== "ready" && (
        <p>
          {t.newSpace}: <span className="text-[var(--text)]">{newName ?? newSlug}</span>
          {lang === "en" ? (
            <>
              {" ("}
              <span className="font-mono text-[13px]">{newSlug}</span>
              {") "}
            </>
          ) : (
            <>
              （<span className="font-mono text-[13px]">{newSlug}</span>）
              {"　"}
            </>
          )}
          <a className="text-[var(--accent)] underline" href={`hatch://s/${newSlug}`}>
            hatch://s/{newSlug}
          </a>
        </p>
      )}
      {ready && (
        <div className="rounded-[var(--radius)] border border-sky-700/50 bg-sky-50 p-3 dark:bg-sky-950/40">
          <p className="text-sky-900 dark:text-sky-200">{t.readyNote}</p>
          {(newName || newSlug) && (
            <p className="mt-1 text-sky-900 dark:text-sky-200">
              {t.readySpace}: <span className="text-[var(--text)]">{newName ?? newSlug}</span>
              {newSlug &&
                (lang === "en" ? (
                  <>
                    {" ("}
                    <span className="font-mono text-[13px]">{newSlug}</span>
                    {")"}
                  </>
                ) : (
                  <>
                    （<span className="font-mono text-[13px]">{newSlug}</span>）
                  </>
                ))}
              {readyKind && (
                <span> · {readyKind === "static" ? t.kindStatic : t.kindFullstack}</span>
              )}
            </p>
          )}
          {extractedAppPath && (
            <p className="text-sky-900 dark:text-sky-200">
              {t.appFolder}:{" "}
              <span className="font-mono text-[13px] break-all text-[var(--text)]">{extractedAppPath}</span>
            </p>
          )}
          {readyIncludesData !== null && (
            <p className="text-sky-900 dark:text-sky-200">
              {t.dataLabel}: {readyIncludesData ? t.pkgDataIncluded : t.pkgDataExcluded}
            </p>
          )}
          {readyCronJobs !== null && (
            <p className="text-sky-900 dark:text-sky-200">
              {t.cronCheck}: {readyCronJobs.length > 0 ? t.cronDeclared : t.cronNoneDeclared}
            </p>
          )}
        </div>
      )}
      {run.kind === "install" && hashResult && (
        <p>
          {t.hashCheck}: {plainWording(hashResult)}
        </p>
      )}
      {run.kind === "install" && cronResult && (
        <p>
          {t.cronCheck}: {plainWording(cronResult)}
        </p>
      )}
      {stopped ? (
        <div className="rounded-[var(--radius)] border border-amber-600/50 bg-amber-50 p-3 dark:bg-amber-950/40">
          <p className="text-amber-900 dark:text-amber-200">
            <span className="block">
              {t.stoppedLead}
              {run.kind === "export" ? t.stoppedNoPackage : t.stoppedNoSpace}
            </span>
            <span className="block">{t.stoppedConsult}</span>
          </p>
          {run.summary && (
            <p className="mt-1 text-amber-900 dark:text-amber-200">
              {t.reasonLabel}: {stoppedReason(run.summary, findings.length > 0)}
            </p>
          )}
          {findings.length > 0 && (
            <>
              <p className="mt-2 font-medium text-amber-800 dark:text-amber-300">{t.findingsTitle}</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-amber-900 dark:text-amber-200">
                {findings.map((f, i) => (
                  <li key={i}>{plainWording(f)}</li>
                ))}
              </ul>
            </>
          )}
          <button
            type="button"
            aria-label={t.consultAria(t.kindLabel[run.kind], run.target)}
            onClick={() => onConsult(run)}
            className="mt-3 rounded-[var(--radius)] border border-amber-700 px-3 py-2 text-sm font-medium text-amber-900 dark:border-amber-500 dark:text-amber-200"
          >
            {t.copyConsult}
          </button>
          {consultState &&
            (consultState.copied ? (
              <p role="status" className="mt-2 text-amber-900 dark:text-amber-200">
                {t.consultCopiedInline}
              </p>
            ) : (
              <div className="mt-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium text-amber-800 dark:text-amber-300">{t.consultManual}</p>
                </div>
                <textarea
                  readOnly
                  aria-label={t.consultTextLabel}
                  value={consultState.text}
                  rows={12}
                  className="mt-2 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs leading-5 text-[var(--text)]"
                />
              </div>
            ))}
        </div>
      ) : (
        findings.length > 0 && (
          <div className="rounded-[var(--radius)] border border-amber-600/50 bg-amber-50 p-3 dark:bg-amber-950/40">
            <p className="font-medium text-amber-800 dark:text-amber-300">{t.reportedTitle}</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-amber-900 dark:text-amber-200">
              {findings.map((f, i) => (
                <li key={i}>{plainWording(f)}</li>
              ))}
            </ul>
          </div>
        )
      )}
    </div>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({
    queryKey: ["state"],
    queryFn: () => api.getState({}),
    refetchInterval: (query) => (query.state.data?.busy ? 3000 : 15000),
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const data = state.data;
  const busy = data?.busy ?? false;

  // Language: the saved selection comes from the server (meta); a local
  // override applies the moment the user taps the switch, before the
  // refetch lands. JP is the default.
  const [langOverride, setLangOverride] = useState<Lang | null>(null);
  const lang: Lang = langOverride ?? data?.lang ?? "jp";
  const t: Strings = STR[lang];

  // The user's timezone saved by agent tasks (null until one runs); all
  // on-screen times use it, falling back to the device's local zone.
  const tz: string | null = data?.timezone ?? null;

  const [notice, setNotice] = useState("");
  const [selectedSlug, setSelectedSlug] = useState<string>("");
  const [includeData, setIncludeData] = useState(false);
  const [installSource, setInstallSource] = useState<"zip" | "github">("zip");
  const [githubUrl, setGithubUrl] = useState("");
  const [githubError, setGithubError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const setLanguage = useMutation({
    mutationFn: async (l: Lang) => await api.setLanguage({ lang: l }),
    onError: () => {
      setLangOverride(null);
      setNotice(t.noticeLangSaveFailed);
    },
    onSettled: invalidate,
  });
  const onSelectLang = (l: Lang) => {
    if (l === lang) return;
    setLangOverride(l);
    setLanguage.mutate(l);
  };

  // 「相談文をコピー」: read-only. Copies a self-contained consultation
  // text for a stopped run, in the currently selected language; the
  // feedback (confirmation, or the text itself for manual copying)
  // renders inline in that run's card.
  const [consultByRun, setConsultByRun] = useState<Record<number, { copied: boolean; text: string }>>({});
  const onConsult = async (run: Run) => {
    const targetName =
      strDetail(run.detail, "targetName") ??
      (run.kind === "export" ? (data?.spaces.find((s) => s.slug === run.target)?.name ?? null) : null);
    const text = buildConsultationText(run, targetName, lang, tz);
    const copied = await copyTextToClipboard(text);
    setConsultByRun((prev) => ({ ...prev, [run.id]: { copied, text } }));
    setNotice(copied ? t.noticeConsultCopied : t.noticeConsultManual);
  };

  // 「ダウンロード依頼文をコピー」: read-only, same pattern as the
  // consultation copy above. Copies a self-contained download request
  // for a succeeded export, in the currently selected language; the
  // feedback (confirmation, or the text itself for manual copying)
  // renders inline in that run's card.
  const [downloadByRun, setDownloadByRun] = useState<Record<number, { copied: boolean; text: string }>>({});
  const onDownloadRequest = async (run: Run) => {
    const targetName =
      strDetail(run.detail, "targetName") ??
      (run.kind === "export" ? (data?.spaces.find((s) => s.slug === run.target)?.name ?? null) : null);
    const text = buildDownloadRequestText(run, targetName, lang);
    if (!text) return;
    const copied = await copyTextToClipboard(text);
    setDownloadByRun((prev) => ({ ...prev, [run.id]: { copied, text } }));
    setNotice(copied ? t.noticeDownloadCopied : t.noticeDownloadManual);
  };

  // 「作成依頼文をコピー」: read-only, same pattern as the copies above.
  // Copies a self-contained creation request for a "ready" install run,
  // in the currently selected language; Muse in the chat it is pasted
  // into performs the actual space creation. The feedback renders
  // inline in that run's card.
  const [creationByRun, setCreationByRun] = useState<Record<number, { copied: boolean; text: string }>>({});
  const onCreationRequest = async (run: Run) => {
    const text = buildCreationRequestText(run, lang);
    if (!text) return;
    const copied = await copyTextToClipboard(text);
    setCreationByRun((prev) => ({ ...prev, [run.id]: { copied, text } }));
    setNotice(copied ? t.noticeCreationCopied : t.noticeCreationManual);
  };

  // Keep a valid selection as the list arrives (local input state only;
  // the list itself always renders straight from the query).
  useEffect(() => {
    const spaces = data?.spaces ?? [];
    if (spaces.length > 0 && !spaces.some((s) => s.slug === selectedSlug)) {
      setSelectedSlug(spaces[0]!.slug);
    }
  }, [data?.spaces, selectedSlug]);

  const startList = useMutation({
    mutationFn: async () => await api.startListSpaces({}),
    onSuccess: (r) => setNotice(r.message),
    onError: () => setNotice(t.noticeListFailed),
    onSettled: invalidate,
  });
  const startExport = useMutation({
    mutationFn: async () => await api.startExport({ slug: selectedSlug, includeData }),
    onSuccess: (r) => setNotice(r.message),
    onError: () => setNotice(t.noticeExportFailed),
    onSettled: invalidate,
  });
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const { dataBase64, mimeType } = await fileToBase64(file);
      return api.uploadZip({ filename: file.name, dataBase64, mimeType });
    },
    onSuccess: (r) => setNotice(t.noticeUploaded(r.filename, formatBytes(r.size))),
    onError: () => setNotice(t.noticeUploadFailed),
    onSettled: () => {
      invalidate();
      // A re-upload may share the previous file's name and size; drop
      // the cached contents summary so it is re-read for the new ZIP.
      void queryClient.invalidateQueries({ queryKey: ["uploadInfo"] });
    },
  });
  const startInstall = useMutation({
    mutationFn: async () =>
      installSource === "github"
        ? await api.startInstall({ sourceType: "github", githubUrl: githubUrl.trim() })
        : await api.startInstall({ sourceType: "zip" }),
    onSuccess: (r) => setNotice(r.message),
    onError: () => setNotice(t.noticeInstallFailed),
    onSettled: invalidate,
  });

  const onPickFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) upload.mutate(file);
  };

  const onInstall = () => {
    if (installSource === "github") {
      const url = githubUrl.trim();
      let ok = false;
      try {
        const parsed = new URL(url);
        ok = parsed.protocol === "https:" && parsed.hostname === "github.com" && parsed.pathname.split("/").filter(Boolean).length >= 2;
      } catch {
        ok = false;
      }
      if (!ok) {
        setGithubError(t.githubError);
        return;
      }
      setGithubError("");
    }
    startInstall.mutate();
  };

  const spaces: SpaceEntry[] = data?.spaces ?? [];
  const runs: Run[] = data?.runs ?? [];

  // Elapsed-time clock for the busy banner: ticks while a task runs so
  // the "minutes elapsed" figure advances between state refetches.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!busy) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, [busy, data?.busyStartedAt]);
  const busyElapsedMin = data?.busyStartedAt
    ? Math.max(0, Math.floor((nowMs - new Date(data.busyStartedAt).getTime()) / 60000))
    : 0;

  // Contents summary of the latest uploaded ZIP (ZIP install only),
  // fetched read-only before installing. The query is keyed by the
  // upload's own identity — its blob key when the state carries one,
  // otherwise the filename / size / uploaded-at combination — so that
  // re-uploading a different ZIP under the same name and size does not
  // keep showing the previous upload's summary. When the read fails
  // the action reports unavailable and the section keeps showing name
  // + size only.
  const latestUpload = data?.latestUpload as
    | { filename: string; size: number; blobKey?: string; uploadedAt?: string }
    | null
    | undefined;
  const uploadIdentity = latestUpload
    ? (latestUpload.blobKey ??
      `${latestUpload.filename}:${latestUpload.size}:${latestUpload.uploadedAt ?? ""}`)
    : null;
  const uploadInfo = useQuery({
    queryKey: ["uploadInfo", uploadIdentity],
    queryFn: () => api.getUploadInfo({}),
    enabled: !!data?.latestUpload,
  });

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />

      <main className="mx-auto w-full max-w-3xl px-4 pb-10 text-[var(--text)]">
        <div className="mt-4 flex items-center justify-end gap-2">
          <span className="text-sm text-[var(--dim)]">{t.languageLabel}</span>
          <div className="flex gap-1" role="group" aria-label={lang === "en" ? "Language" : "言語"}>
            {(["jp", "en"] as Lang[]).map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={lang === l}
                onClick={() => onSelectLang(l)}
                className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${
                  lang === l
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "border border-[var(--border)] text-[var(--text)]"
                }`}
              >
                {l === "jp" ? "JP" : "EN"}
              </button>
            ))}
          </div>
        </div>
        {notice && (
          <p role="status" className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] px-4 py-3 text-sm">
            {notice}
          </p>
        )}
        {state.isError && (
          <p
            role="alert"
            className="mt-4 rounded-[var(--radius)] border border-red-600/40 bg-red-50 px-4 py-3 text-sm text-red-900 dark:bg-red-950/40 dark:text-red-200"
          >
            {t.noticeStateFailed}
          </p>
        )}
        {data?.taskFailure && (
          <p
            role="alert"
            className="mt-4 rounded-[var(--radius)] border border-red-600/40 bg-red-50 px-4 py-3 text-sm text-red-900 dark:bg-red-950/40 dark:text-red-200"
          >
            {t.taskFailureAlert(data.taskFailure.taskLabel, formatTime(data.taskFailure.detectedAt, lang, tz))}
          </p>
        )}
        {busy && (
          <p role="status" className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] px-4 py-3 text-sm">
            <span className="mr-2 inline-block h-2 w-2 animate-pulse rounded-full bg-[var(--accent)]" />
            {data?.busyKind && t.busyText[data.busyKind]}
            {data?.busyStartedAt && (
              <span className="text-[var(--dim)]">
                {t.busyStarted(formatTime(data.busyStartedAt, lang, tz), t.busyElapsed(busyElapsedMin))}
              </span>
            )}
          </p>
        )}

        {/* ---------------- パッケージ化 ---------------- */}
        <section aria-labelledby="export-heading" className="mt-6">
          <h2 id="export-heading" className="text-xl font-semibold">
            {t.exportHeading}
          </h2>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {t.exportDesc1}
            <span className="block">{t.exportDesc2}</span>
          </p>

          <div className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] p-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-medium">{t.targetSpace}</h3>
              <button
                type="button"
                onClick={() => startList.mutate()}
                disabled={busy || startList.isPending}
                className="rounded-full border border-[var(--border)] px-4 py-1.5 text-sm disabled:opacity-40"
              >
                {t.refreshList}
              </button>
            </div>
            {data?.spacesUpdatedAt && (
              <p className="mt-1 text-xs text-[var(--dim)]">
                {t.lastFetched}: {formatTime(data.spacesUpdatedAt, lang, tz)}
              </p>
            )}
            {state.isPending ? (
              <p className="mt-3 text-sm text-[var(--dim)]">{t.loading}</p>
            ) : state.isError ? null : spaces.length === 0 ? (
              <p className="mt-3 text-sm text-[var(--dim)]">{t.noSpaceList}</p>
            ) : (
              <ul className="mt-2 divide-y divide-[var(--border)]">
                {spaces.map((s) => (
                  <li key={s.slug}>
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2">
                      <input
                        type="radio"
                        name="target-space"
                        value={s.slug}
                        checked={selectedSlug === s.slug}
                        onChange={() => setSelectedSlug(s.slug)}
                        className="h-5 w-5 shrink-0 accent-[var(--accent)]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium [overflow-wrap:anywhere]">{s.name}</span>
                        <span className="block font-mono text-xs text-[var(--dim)] [overflow-wrap:anywhere]">{s.slug}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-[var(--bg)] px-2.5 py-1 text-xs text-[var(--dim)]">
                        {s.kind === "fullstack" ? t.kindFullstack : t.kindStatic}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}

            <h3 className="mt-5 font-medium">{t.dataHandling}</h3>
            <div className="mt-2 space-y-1">
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <input
                  type="radio"
                  name="include-data"
                  checked={!includeData}
                  onChange={() => setIncludeData(false)}
                  className="h-5 w-5 shrink-0 accent-[var(--accent)]"
                />
                <span>
                  {t.dataExclude}
                  <span className="block text-xs text-[var(--dim)]">{t.dataExcludeNote}</span>
                </span>
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <input
                  type="radio"
                  name="include-data"
                  checked={includeData}
                  onChange={() => setIncludeData(true)}
                  className="h-5 w-5 shrink-0 accent-[var(--accent)]"
                />
                <span>
                  {t.dataInclude}
                  <span className="block text-xs text-[var(--dim)]">{t.dataIncludeNote}</span>
                </span>
              </label>
            </div>

            <button
              type="button"
              onClick={() => startExport.mutate()}
              disabled={busy || startExport.isPending || !selectedSlug}
              className="mt-5 w-full rounded-[var(--radius)] bg-[var(--accent)] px-4 py-3 font-medium text-[var(--on-accent)] disabled:opacity-40"
            >
              {t.packageButton}
            </button>
            <p className="mt-2 text-xs text-[var(--dim)]">{t.exportNote}</p>
            <p className="mt-1 text-xs text-[var(--dim)]">{t.exportTimeNote}</p>
          </div>
        </section>

        {/* ---------------- インストール ---------------- */}
        <section aria-labelledby="install-heading" className="mt-10">
          <h2 id="install-heading" className="text-xl font-semibold">
            {t.installHeading}
          </h2>
          <p className="mt-1 text-sm text-[var(--dim)]">{t.installDesc}</p>

          <div className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] p-4">
            <div className="flex gap-2" role="tablist" aria-label={t.inputMethod}>
              <button
                type="button"
                role="tab"
                aria-selected={installSource === "zip"}
                onClick={() => setInstallSource("zip")}
                className={`flex-1 rounded-[var(--radius)] px-3 py-2 text-sm font-medium ${
                  installSource === "zip"
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "border border-[var(--border)]"
                }`}
              >
                {t.tabZip}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={installSource === "github"}
                onClick={() => setInstallSource("github")}
                className={`flex-1 rounded-[var(--radius)] px-3 py-2 text-sm font-medium ${
                  installSource === "github"
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "border border-[var(--border)]"
                }`}
              >
                {t.tabGithub}
              </button>
            </div>

            {installSource === "zip" ? (
              <div className="mt-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".zip,application/zip"
                  aria-label={t.chooseZip}
                  onChange={onPickFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={upload.isPending}
                  className="w-full rounded-[var(--radius)] border border-[var(--border)] px-4 py-3 disabled:opacity-40"
                >
                  {upload.isPending ? t.uploading : t.chooseZip}
                </button>
                {data?.latestUpload ? (
                  <>
                    <p className="mt-2 text-sm text-[var(--dim)]">
                      {t.uploadedLabel}: <span className="text-[var(--text)]">{data.latestUpload.filename}</span>
                      {lang === "en" ? ` (${formatBytes(data.latestUpload.size)})` : `（${formatBytes(data.latestUpload.size)}）`}
                    </p>
                    {uploadInfo.data?.available && (
                      <div className="mt-1 space-y-0.5 text-sm text-[var(--dim)]">
                        <p>
                          {t.pkgContentsLabel}:{" "}
                          {uploadInfo.data.fileCount !== null && <span>{t.pkgFiles(uploadInfo.data.fileCount)}</span>}
                          {uploadInfo.data.fileCount !== null && uploadInfo.data.totalSize !== null && (
                            <span>{lang === "en" ? ", " : "、"}</span>
                          )}
                          {uploadInfo.data.totalSize !== null && (
                            <span>{t.pkgSize(formatBytes(uploadInfo.data.totalSize))}</span>
                          )}
                        </p>
                        {uploadInfo.data.spaceName && (
                          <p>
                            {t.targetSpace}: <span className="text-[var(--text)]">{uploadInfo.data.spaceName}</span>
                            {uploadInfo.data.spaceSlug &&
                              (lang === "en" ? (
                                <span>
                                  {" "}
                                  (<span className="font-mono text-[13px]">{uploadInfo.data.spaceSlug}</span>)
                                </span>
                              ) : (
                                <span>
                                  （<span className="font-mono text-[13px]">{uploadInfo.data.spaceSlug}</span>）
                                </span>
                              ))}
                          </p>
                        )}
                        {uploadInfo.data.includesData !== null && (
                          <p>
                            {t.dataLabel}:{" "}
                            {uploadInfo.data.includesData ? t.pkgDataIncluded : t.pkgDataExcluded}
                          </p>
                        )}
                      </div>
                    )}
                  </>
                ) : state.isError ? null : (
                  <p className="mt-2 text-sm text-[var(--dim)]">{t.noUpload}</p>
                )}
              </div>
            ) : (
              <div className="mt-4">
                <label htmlFor="github-url" className="text-sm font-medium">
                  {t.githubUrlLabel}
                </label>
                <input
                  {...FIELDS.startInstall.githubUrl}
                  id="github-url"
                  type="url"
                  inputMode="url"
                  placeholder={t.githubPlaceholder}
                  value={githubUrl}
                  onChange={(event) => setGithubUrl(event.target.value)}
                  className="mt-1 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5"
                />
                {githubError && (
                  <p role="alert" className="mt-1 text-sm text-red-700 dark:text-red-400">
                    {githubError}
                  </p>
                )}
                <p className="mt-1 text-xs text-[var(--dim)]">{t.githubNote}</p>
              </div>
            )}

            <button
              type="button"
              onClick={onInstall}
              disabled={
                busy ||
                startInstall.isPending ||
                (installSource === "zip" && !data?.latestUpload) ||
                (installSource === "github" && !githubUrl.trim())
              }
              className="mt-5 w-full rounded-[var(--radius)] bg-[var(--accent)] px-4 py-3 font-medium text-[var(--on-accent)] disabled:opacity-40"
            >
              {t.installButton}
            </button>
          </div>
        </section>

        {/* ---------------- 実行履歴 ---------------- */}
        <section aria-labelledby="history-heading" className="mt-10">
          <h2 id="history-heading" className="text-xl font-semibold">
            {t.historyHeading}
          </h2>
          <p className="mt-1 text-sm text-[var(--dim)]">{t.historyNote}</p>
          {state.isError ? null : runs.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--dim)]">{t.noRuns}</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {runs.map((run) => {
                const downloadState = downloadByRun[run.id] ?? null;
                const showDownload =
                  run.kind === "export" && run.status === "succeeded" && strDetail(run.detail, "zipPath") !== null;
                const creationState: CreationState = creationByRun[run.id] ?? null;
                const showCreation =
                  run.kind === "install" && run.status === "ready" && buildCreationRequestText(run, lang) !== null;
                return (
                  <li key={run.id} className="rounded-[var(--radius)] bg-[var(--surface)] p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{t.kindLabel[run.kind]}</span>
                      {run.target && (
                        <span className="min-w-0 font-mono text-[13px] text-[var(--dim)] [overflow-wrap:anywhere]">
                          {run.target}
                        </span>
                      )}
                      <span
                        className={`ml-auto shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${statusClass(run.status)}`}
                      >
                        {t.statusLabel[run.status]}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--dim)]">
                      {t.runStarted(formatTime(run.startedAt, lang, tz))}
                      {run.finishedAt && t.runFinished(formatTime(run.finishedAt, lang, tz))}
                    </p>
                    {showDownload && (
                      <div className="mt-2">
                        <button
                          type="button"
                          aria-label={t.downloadAria(run.target)}
                          onClick={() => void onDownloadRequest(run)}
                          className="rounded-[var(--radius)] border border-[var(--border)] px-3 py-2 text-sm font-medium text-[var(--text)]"
                        >
                          {t.copyDownload}
                        </button>
                        {downloadState &&
                          (downloadState.copied ? (
                            <p role="status" className="mt-2 text-sm text-[var(--dim)]">
                              {t.downloadCopiedInline}
                            </p>
                          ) : (
                            <div className="mt-2">
                              <p className="text-sm font-medium text-[var(--text)]">{t.downloadManual}</p>
                              <textarea
                                readOnly
                                aria-label={t.downloadTextLabel}
                                value={downloadState.text}
                                rows={6}
                                className="mt-2 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs leading-5 text-[var(--text)]"
                              />
                            </div>
                          ))}
                      </div>
                    )}
                    {showCreation && (
                      <div className="mt-2">
                        <button
                          type="button"
                          aria-label={t.creationAria(run.target)}
                          onClick={() => void onCreationRequest(run)}
                          className="rounded-[var(--radius)] border border-[var(--border)] px-3 py-2 text-sm font-medium text-[var(--text)]"
                        >
                          {t.copyCreation}
                        </button>
                        {creationState &&
                          (creationState.copied ? (
                            <p role="status" className="mt-2 text-sm text-[var(--dim)]">
                              {t.creationCopiedInline}
                            </p>
                          ) : (
                            <div className="mt-2">
                              <p className="text-sm font-medium text-[var(--text)]">{t.creationManual}</p>
                              <textarea
                                readOnly
                                aria-label={t.creationTextLabel}
                                value={creationState.text}
                                rows={12}
                                className="mt-2 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs leading-5 text-[var(--text)]"
                              />
                            </div>
                          ))}
                      </div>
                    )}
                    <RunDetail
                      run={run}
                      targetName={
                        strDetail(run.detail, "targetName") ??
                        (run.kind === "export" ? (spaces.find((s) => s.slug === run.target)?.name ?? null) : null)
                      }
                      consultState={consultByRun[run.id] ?? null}
                      onConsult={(r) => void onConsult(r)}
                      t={t}
                      lang={lang}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
