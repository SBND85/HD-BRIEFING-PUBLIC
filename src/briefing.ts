export type PageType = "image" | "text" | "video" | "youtube" | "html";

export interface BriefingPage {
  type: PageType;
  src: string;
  text: string;
  html: string;
  videoId: string;
  caption: string;
}

export interface Briefing {
  title: string;
  pages: BriefingPage[];
}

export interface OpenedBriefing {
  issues: Briefing[];
  revoke: string[];
}

export type ParseResult =
  | { ok: true; issues: Briefing[] }
  | { ok: false; message: string };

const EMPTY_PAGE: BriefingPage = {
  type: "image",
  src: "",
  text: "",
  html: "",
  videoId: "",
  caption: "",
};

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

const readString = (value: unknown) => (typeof value === "string" ? value.trim() : "");

const asRecord = (value: unknown): Record<string, unknown> | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
};

const pageList = (record: Record<string, unknown>): unknown[] | null => {
  if (Array.isArray(record.pages)) return record.pages;
  if (Array.isArray(record.slides)) return record.slides;
  return null;
};

const mediaSrc = (record: Record<string, unknown>) => {
  const direct = readString(record.src) || readString(record.sourceUrl);
  if (direct) return direct;
  const videoMeta = asRecord(record.videoMeta);
  return readString(videoMeta?.streamUrl) || readString(videoMeta?.posterUrl);
};

const youtubeId = (record: Record<string, unknown>) => {
  const direct = readString(record.videoId);
  if (YOUTUBE_ID.test(direct)) return direct;
  const meta = asRecord(record.youtubeMeta);
  const fromMeta = readString(meta?.videoId);
  if (YOUTUBE_ID.test(fromMeta)) return fromMeta;
  const src = mediaSrc(record);
  const match = src.match(/(?:youtu\.be\/|v=|embed\/)([A-Za-z0-9_-]{11})/);
  return match?.[1] ?? "";
};

const looksLikeMarkup = (value: string) => value.includes("<") && value.includes(">");

export function isRemoteHttp(src: string) {
  try {
    const url = new URL(src);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function isSafeMediaSrc(src: string) {
  const value = src.trim();
  if (!value) return false;
  if (value.startsWith("blob:")) return true;
  if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(value)) return true;
  if (/^data:video\/[a-z0-9.+-]+;base64,/i.test(value)) return true;
  return isRemoteHttp(value);
}

const toPage = (value: unknown): BriefingPage | null => {
  const record = asRecord(value);
  if (!record) return null;
  const type = readString(record.type).toLowerCase();
  const caption = readString(record.caption);
  const text = readString(record.text) || readString(record.detailedText);
  const html = readString(record.html);
  const src = mediaSrc(record);
  const video = youtubeId(record);

  if (type === "youtube" || (video && !src)) {
    if (!video) return null;
    return { ...EMPTY_PAGE, type: "youtube", videoId: video, caption };
  }
  if (type === "text") {
    const body = text || caption;
    if (!body) return null;
    return { ...EMPTY_PAGE, type: "text", text: body, caption: text ? caption : "" };
  }
  if (type === "html" || html || (type === "html" && looksLikeMarkup(src))) {
    const markup = html || (looksLikeMarkup(src) ? src : "");
    const remote = !markup && isRemoteHttp(src) ? src : "";
    if (!markup && !remote) return null;
    return { ...EMPTY_PAGE, type: "html", html: markup, src: remote, caption };
  }
  if (type === "video") {
    if (!src) return null;
    return { ...EMPTY_PAGE, type: "video", src, caption };
  }
  if (type === "image" || (!type && src)) {
    if (!src && !text) return null;
    if (!src && text) return { ...EMPTY_PAGE, type: "text", text, caption: "" };
    return { ...EMPTY_PAGE, type: "image", src, caption, text };
  }
  return null;
};

const toBriefing = (value: unknown, fallbackTitle: string): Briefing | null => {
  const record = asRecord(value);
  if (!record) return null;
  const pages = pageList(record);
  if (!pages) return null;
  const built = pages.map(toPage).filter((page): page is BriefingPage => page !== null);
  if (built.length === 0) return null;
  const title =
    readString(record.title) ||
    readString(asRecord(record.currentCollection)?.title) ||
    fallbackTitle;
  return { title, pages: built };
};

export function parseBriefingJson(raw: string): ParseResult {
  const text = raw.replace(/^\uFEFF/, "").trim();
  if (!text) return { ok: false, message: "이 파일에서 읽을 페이지를 찾지 못했습니다." };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, message: "JSON 형식이 아닙니다." };
  }

  const root = asRecord(value);
  const data = asRecord(root?.data);
  const source = data ?? root;
  if (!source) return { ok: false, message: "이 파일에서 읽을 페이지를 찾지 못했습니다." };

  const issueValues = Array.isArray(source.issues) ? source.issues : null;
  if (issueValues) {
    const issues = issueValues
      .map((issue, index) => toBriefing(issue, `브리핑 ${index + 1}`))
      .filter((issue): issue is Briefing => issue !== null);
    if (issues.length === 0) {
      return { ok: false, message: "이 파일에서 읽을 페이지를 찾지 못했습니다." };
    }
    return { ok: true, issues };
  }

  const one = toBriefing(source, "브리핑");
  if (!one) return { ok: false, message: "이 파일에서 읽을 페이지를 찾지 못했습니다." };
  return { ok: true, issues: [one] };
}

const fileKey = (name: string) => name.trim().toLowerCase().replaceAll("\\", "/");

const baseName = (name: string) => {
  const normalized = fileKey(name);
  const slash = normalized.lastIndexOf("/");
  return slash >= 0 ? normalized.slice(slash + 1) : normalized;
};

export function resolvePageSrc(src: string, assets: Map<string, string>) {
  const value = src.trim();
  if (!value) return "";
  if (isSafeMediaSrc(value)) return value;
  if (/^[a-z]+:/i.test(value)) return "";
  const key = fileKey(value);
  const direct = assets.get(key) || assets.get(baseName(key));
  return direct || "";
}

const compareNames = (a: File, b: File) =>
  a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });

const isHtmlFile = (file: File) =>
  file.type === "text/html" || file.name.toLowerCase().endsWith(".html");

const isImageFile = (file: File) => file.type.startsWith("image/");

const isVideoFile = (file: File) => file.type.startsWith("video/");

const isJsonFile = (file: File) =>
  file.type === "application/json" || file.name.toLowerCase().endsWith(".json");

export async function openBriefingFiles(files: File[]): Promise<OpenedBriefing | { error: string }> {
  const list = files.filter((file) => file.size >= 0);
  if (list.length === 0) return { error: "이 파일에서 읽을 페이지를 찾지 못했습니다." };

  const jsonFiles = list.filter(isJsonFile);
  if (jsonFiles.length > 1) return { error: "JSON 파일은 하나만 열어 주세요." };

  const revoke: string[] = [];
  const assets = new Map<string, string>();
  const remember = (file: File) => {
    const url = URL.createObjectURL(file);
    revoke.push(url);
    assets.set(fileKey(file.name), url);
    const base = baseName(file.name);
    if (!assets.has(base)) assets.set(base, url);
    return url;
  };

  if (jsonFiles.length === 1) {
    for (const file of list) {
      if (file === jsonFiles[0]) continue;
      if (isImageFile(file) || isVideoFile(file) || isHtmlFile(file)) remember(file);
    }
    const parsed = parseBriefingJson(await jsonFiles[0].text());
    if (!parsed.ok) {
      revoke.forEach((url) => URL.revokeObjectURL(url));
      return { error: parsed.message };
    }
    const issues = parsed.issues.map((issue) => ({
      ...issue,
      pages: issue.pages.map((page) => {
        if (page.type !== "image" && page.type !== "video" && !(page.type === "html" && page.src)) {
          return page;
        }
        const src = resolvePageSrc(page.src, assets);
        return { ...page, src };
      }).filter((page) => {
        if (page.type === "image" || page.type === "video") return isSafeMediaSrc(page.src);
        if (page.type === "html" && page.src) return isSafeMediaSrc(page.src);
        if (page.type === "html") return page.html.length > 0;
        if (page.type === "youtube") return YOUTUBE_ID.test(page.videoId);
        return page.text.length > 0;
      }),
    })).filter((issue) => issue.pages.length > 0);
    if (issues.length === 0) {
      revoke.forEach((url) => URL.revokeObjectURL(url));
      return { error: "이 파일에서 읽을 페이지를 찾지 못했습니다." };
    }
    return { issues, revoke };
  }

  const media = list.filter((file) => isImageFile(file) || isVideoFile(file) || isHtmlFile(file)).sort(compareNames);
  if (media.length === 0) return { error: "이 파일에서 읽을 페이지를 찾지 못했습니다." };

  const pages: BriefingPage[] = [];
  for (const file of media) {
    if (isHtmlFile(file)) {
      pages.push({ ...EMPTY_PAGE, type: "html", html: await file.text() });
      continue;
    }
    const url = remember(file);
    pages.push({
      ...EMPTY_PAGE,
      type: isVideoFile(file) ? "video" : "image",
      src: url,
    });
  }
  return { issues: [{ title: "브리핑", pages }], revoke };
}

export function releaseOpened(revoke: string[]) {
  revoke.forEach((url) => URL.revokeObjectURL(url));
}
