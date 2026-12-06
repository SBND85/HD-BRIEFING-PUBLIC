import { useEffect, useRef, useState } from "react";
import {
  openBriefingFiles,
  releaseOpened,
  type Briefing,
  type BriefingPage,
} from "./briefing";
import "./viewer.css";

const ACCEPT = "application/json,.json,image/*,video/*,text/html,.html";

function pageLabel(page: BriefingPage, index: number, total: number) {
  const caption = page.caption.trim();
  const position = `${index + 1} / ${total}`;
  return caption ? `${position}. ${caption}` : position;
}

function MediaPage({ page, active }: { page: BriefingPage; active: boolean }) {
  if (page.type === "text") {
    return <article className="bv-text">{page.text}</article>;
  }
  if (page.type === "html" && page.html) {
    return (
      <iframe
        className="bv-frame"
        title={page.caption || "html"}
        sandbox=""
        srcDoc={page.html}
      />
    );
  }
  if (page.type === "html" && page.src) {
    return <iframe className="bv-frame" title={page.caption || "html"} sandbox="" src={page.src} />;
  }
  if (page.type === "youtube") {
    const src = `https://www.youtube-nocookie.com/embed/${page.videoId}`;
    return active ? (
      <iframe
        className="bv-frame"
        title={page.caption || "video"}
        src={src}
        allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    ) : (
      <div className="bv-hold" />
    );
  }
  if (page.type === "video") {
    return <video className="bv-media" src={page.src} controls playsInline preload={active ? "auto" : "metadata"} />;
  }
  return (
    <>
      <div className="bv-blur" style={{ backgroundImage: `url("${page.src.replaceAll('"', "")}")` }} />
      <img className="bv-media" src={page.src} alt={page.caption} draggable={false} />
    </>
  );
}

export default function BriefingViewer() {
  const inputRef = useRef<HTMLInputElement>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  const revokeRef = useRef<string[]>([]);
  const [issues, setIssues] = useState<Briefing[] | null>(null);
  const [issueIndex, setIssueIndex] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);

  const briefing = issues?.[issueIndex] ?? null;

  useEffect(() => {
    return () => releaseOpened(revokeRef.current);
  }, []);

  useEffect(() => {
    const feed = feedRef.current;
    if (!feed || !briefing) return;
    const nodes = [...feed.querySelectorAll<HTMLElement>("[data-index]")];
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.6)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!visible) return;
        const next = Number((visible.target as HTMLElement).dataset.index);
        if (Number.isFinite(next)) setPageIndex(next);
      },
      { root: feed, threshold: [0.6, 0.85] },
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [briefing]);

  const scrollToPage = (index: number) => {
    const feed = feedRef.current;
    const page = feed?.querySelector<HTMLElement>(`[data-index="${index}"]`);
    page?.scrollIntoView({ block: "start" });
  };

  const loadFiles = async (files: File[]) => {
    const opened = await openBriefingFiles(files);
    if ("error" in opened) {
      setError(opened.error);
      return;
    }
    releaseOpened(revokeRef.current);
    revokeRef.current = opened.revoke;
    setIssues(opened.issues);
    setIssueIndex(0);
    setPageIndex(0);
    setListOpen(false);
    setError(null);
    requestAnimationFrame(() => {
      feedRef.current?.scrollTo({ top: 0 });
    });
  };

  const onPick = (list: FileList | null) => {
    const files = list ? [...list] : [];
    if (inputRef.current) inputRef.current.value = "";
    if (files.length === 0) return;
    void loadFiles(files);
  };

  useEffect(() => {
    if (!briefing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "PageDown" && event.key !== "PageUp" && event.key !== "Home" && event.key !== "End") {
        return;
      }
      event.preventDefault();
      const last = briefing.pages.length - 1;
      const next =
        event.key === "Home" ? 0 :
        event.key === "End" ? last :
        event.key === "ArrowDown" || event.key === "PageDown" ? Math.min(last, pageIndex + 1) :
        Math.max(0, pageIndex - 1);
      scrollToPage(next);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [briefing, pageIndex]);

  const openPicker = () => inputRef.current?.click();

  return (
    <div
      className={briefing ? "bv-root" : "bv-root is-empty"}
      onDragOver={(event) => {
        event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        onPick(event.dataTransfer.files);
      }}
    >
      <input
        ref={inputRef}
        className="bv-file"
        type="file"
        accept={ACCEPT}
        multiple
        onChange={(event) => onPick(event.target.files)}
      />

      {!briefing ? (
        <div className="bv-empty">
          <h1>읽을 브리핑을 열어 주세요</h1>
          <p>JSON, 이미지, 영상을 고르면 이 화면에서 넘기며 읽습니다.</p>
          <button type="button" className="bv-open" onClick={openPicker}>
            브리핑 열기
          </button>
          {error ? <p className="bv-error" role="alert">{error}</p> : null}
        </div>
      ) : (
        <>
          <header className="bv-top">
            <div className="bv-title">
              <h1>{briefing.title || "브리핑"}</h1>
              <span aria-live="polite">
                {pageLabel(briefing.pages[pageIndex] ?? briefing.pages[0], pageIndex, briefing.pages.length)}
              </span>
            </div>
            <div className="bv-actions">
              {issues && issues.length > 1 ? (
                <button type="button" className="bv-chip" aria-expanded={listOpen} onClick={() => setListOpen((open) => !open)}>
                  목록
                </button>
              ) : null}
              <button type="button" className="bv-chip" onClick={openPicker}>
                열기
              </button>
            </div>
          </header>

          {listOpen && issues ? (
            <ul className="bv-list">
              {issues.map((issue, index) => (
                <li key={`${issue.title}-${index}`}>
                  <button
                    type="button"
                    className={index === issueIndex ? "is-current" : ""}
                    onClick={() => {
                      setIssueIndex(index);
                      setPageIndex(0);
                      setListOpen(false);
                      requestAnimationFrame(() => feedRef.current?.scrollTo({ top: 0 }));
                    }}
                  >
                    {issue.title || `브리핑 ${index + 1}`}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="bv-feed" ref={feedRef}>
            {briefing.pages.map((page, index) => (
              <section
                key={`${issueIndex}-${index}`}
                className={`bv-page is-${page.type}`}
                data-index={index}
                aria-label={pageLabel(page, index, briefing.pages.length)}
              >
                <div className="bv-stage">
                  <MediaPage page={page} active={index === pageIndex} />
                </div>
                {page.caption && page.type !== "text" ? <p className="bv-caption">{page.caption}</p> : null}
              </section>
            ))}
          </div>
          {error ? <p className="bv-toast" role="alert">{error}</p> : null}
        </>
      )}
    </div>
  );
}
