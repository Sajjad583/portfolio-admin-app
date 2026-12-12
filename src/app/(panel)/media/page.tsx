"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Copy, FileText, ImageIcon, RefreshCw, Trash2, Upload } from "lucide-react";
import {
  deleteMedia,
  errorMessage,
  getHealth,
  listMedia,
  MEDIA_ACCEPT,
  uploadMedia,
  type MediaItem,
} from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useFeedback } from "@/components/Feedback";

const FOLDERS = ["uploads", "projects", "logos", "services", "portrait", "certificates"] as const;
const IMAGE_FORMATS = new Set(["jpg", "jpeg", "png", "webp", "gif", "avif", "svg"]);

function formatBytes(n: number): string {
  if (!n) return "0 B";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const fileName = (m: MediaItem) => {
  const base = m.publicId.split("/").pop() || m.publicId;
  return m.format && !base.toLowerCase().endsWith(`.${m.format.toLowerCase()}`) ? `${base}.${m.format}` : base;
};
const folderOf = (m: MediaItem) => m.publicId.split("/").slice(1, -1).join("/") || "—";

type UploadState = { name: string; index: number; total: number; pct: number };

export default function MediaPage() {
  const { toast, confirm } = useFeedback();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [next, setNext] = useState<string | undefined>();
  const [listError, setListError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [folder, setFolder] = useState<(typeof FOLDERS)[number]>("uploads");
  const [upload, setUpload] = useState<UploadState | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  /* Is Cloudinary configured? Then the first page of files. */
  useEffect(() => {
    const ctrl = new AbortController();
    (async () => {
      let checked = false;
      try {
        const h = await getHealth(ctrl.signal);
        checked = true;
        setHealthError(null);
        setEnabled(Boolean(h.media));
        if (!h.media) return;
        const page = await listMedia(undefined, ctrl.signal);
        setItems(page.items ?? []);
        setNext(page.next);
        setListError(null);
      } catch (e) {
        if ((e as Error)?.name === "AbortError") return;
        if (checked) setListError(errorMessage(e));
        else setHealthError(errorMessage(e));
      }
    })();
    return () => ctrl.abort();
  }, [reloadKey]);

  async function loadMore() {
    if (!next) return;
    setLoadingMore(true);
    try {
      const page = await listMedia(next);
      setItems((cur) => {
        const seen = new Set((cur ?? []).map((m) => m.publicId));
        return [...(cur ?? []), ...(page.items ?? []).filter((m) => !seen.has(m.publicId))];
      });
      setNext(page.next);
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setLoadingMore(false);
    }
  }

  async function uploadFiles(files: File[]) {
    if (!files.length || upload) return;
    setUploadError(null);
    const errors: string[] = [];
    let done = 0;
    for (const [i, file] of files.entries()) {
      setUpload({ name: file.name, index: i + 1, total: files.length, pct: 0 });
      try {
        const item = await uploadMedia(file, folder, {
          onProgress: (pct) => setUpload((u) => (u ? { ...u, pct } : u)),
        });
        setItems((cur) => [item, ...(cur ?? []).filter((m) => m.publicId !== item.publicId)]);
        done++;
      } catch (e) {
        errors.push(`${file.name}: ${errorMessage(e)}`);
      }
    }
    setUpload(null);
    if (done) toast(done === 1 ? "Uploaded." : `Uploaded ${done} files.`);
    if (errors.length) {
      setUploadError(errors.join(" · "));
      toast(errors.length === 1 ? errors[0] : `${errors.length} files failed to upload.`, "error");
    }
  }

  async function copyUrl(m: MediaItem) {
    try {
      await navigator.clipboard.writeText(m.url);
      toast("URL copied.");
    } catch {
      toast("Couldn't copy. Open the file and copy its address instead.", "error");
    }
  }

  async function remove(m: MediaItem) {
    const ok = await confirm({
      title: "Delete this file?",
      body: `${fileName(m)} will be removed from Cloudinary. Any page still using its URL will show a broken image. This can't be undone.`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    setDeleting(m.publicId);
    try {
      await deleteMedia(m.publicId);
      setItems((cur) => (cur ?? []).filter((x) => x.publicId !== m.publicId));
      toast("File deleted.");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setDeleting(null);
    }
  }

  const busy = upload !== null;

  return (
    <>
      <div className="page-head">
        <div>
          <span className="kicker">Cloudinary · images &amp; PDFs</span>
          <h1>Media</h1>
          <p>Upload images and PDFs, then paste their URL into any content field (or use the Upload button in the editor).</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-icon" aria-label="Refresh" title="Refresh" onClick={reload}>
            <RefreshCw />
          </button>
        </div>
      </div>

      <div className="media-stack">
        {healthError && <div className="error-box">{healthError}</div>}

        {enabled === false && (
          <div className="notice bad" role="alert">
            <AlertTriangle />
            <div>
              <strong>Uploads are not configured.</strong> Set <code>CLOUDINARY_CLOUD_NAME</code>,{" "}
              <code>CLOUDINARY_API_KEY</code> and <code>CLOUDINARY_API_SECRET</code> in the backend env, then restart the
              API.
            </div>
          </div>
        )}

        {enabled === null && !healthError && <div className="skeleton" style={{ height: 132 }} />}

        {enabled && (
          <>
            <div
              className={`dropzone ${dragging ? "over" : ""} ${busy ? "busy" : ""}`}
              onDragEnter={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = busy ? "none" : "copy";
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                uploadFiles(Array.from(e.dataTransfer.files));
              }}
            >
              <input
                ref={fileInput}
                type="file"
                accept={MEDIA_ACCEPT}
                multiple
                hidden
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  uploadFiles(files);
                }}
              />
              <Upload className="dropzone-icon" />
              {busy ? (
                <div className="dropzone-progress">
                  <span className="kicker">
                    Uploading {upload.total > 1 ? `${upload.index} / ${upload.total} · ` : ""}
                    {upload.pct}%
                  </span>
                  <span className="dropzone-name">{upload.name}</span>
                  <span className="progress">
                    <span style={{ width: `${upload.pct}%` }} />
                  </span>
                </div>
              ) : (
                <div className="dropzone-text">
                  <strong>Drop files here</strong>
                  <span className="muted">JPG, PNG, WebP, GIF, AVIF, SVG or PDF · up to 10 MB each</span>
                </div>
              )}
              <div className="dropzone-actions">
                <label className="kicker" htmlFor="media-folder">
                  Folder
                </label>
                <select
                  id="media-folder"
                  className="select"
                  value={folder}
                  disabled={busy}
                  onChange={(e) => setFolder(e.target.value as (typeof FOLDERS)[number])}
                >
                  {FOLDERS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
                <button className="btn" disabled={busy} onClick={() => fileInput.current?.click()}>
                  {busy ? <span className="spinner" style={{ borderTopColor: "#efeee9" }} /> : <Upload />}
                  {busy ? "Uploading…" : "Choose files"}
                </button>
              </div>
            </div>
            {uploadError && <div className="error-box">{uploadError}</div>}

            {listError && <div className="error-box">{listError}</div>}

            {!items && !listError && (
              <div className="media-grid">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="media-card skeleton" style={{ height: 248 }} />
                ))}
              </div>
            )}

            {items && items.length === 0 && (
              <div className="empty panel">
                <ImageIcon />
                <div>No files yet. Upload one above.</div>
              </div>
            )}

            {items && items.length > 0 && (
              <div className="media-grid">
                {items.map((m) => {
                  const isImage = IMAGE_FORMATS.has(m.format.toLowerCase());
                  return (
                    <div key={m.publicId} className="media-card">
                      <a className="media-thumb" href={m.url} target="_blank" rel="noreferrer" title="Open full size">
                        {isImage ? (
                          // eslint-disable-next-line @next/next/no-img-element -- Cloudinary file, shown as-is
                          <img src={m.url} alt="" loading="lazy" />
                        ) : (
                          <FileText />
                        )}
                      </a>
                      <div className="media-meta">
                        <span className="media-name" title={m.publicId}>
                          {fileName(m)}
                        </span>
                        <span className="media-sub">
                          {formatBytes(m.bytes)}
                          {m.width && m.height ? ` · ${m.width}×${m.height}` : ""}
                          {m.format ? ` · ${m.format.toUpperCase()}` : ""}
                        </span>
                        <span className="media-sub" title={formatDate(m.createdAt)}>
                          {folderOf(m)}
                        </span>
                      </div>
                      <div className="media-actions">
                        <button className="btn btn-ghost btn-sm" onClick={() => copyUrl(m)}>
                          <Copy /> Copy URL
                        </button>
                        <button
                          className="btn btn-danger btn-sm"
                          disabled={deleting === m.publicId}
                          aria-label={`Delete ${fileName(m)}`}
                          onClick={() => remove(m)}
                        >
                          {deleting === m.publicId ? <span className="spinner" /> : <Trash2 />} Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {next && items && (
              <div className="media-more">
                <button className="btn btn-ghost" disabled={loadingMore} onClick={loadMore}>
                  {loadingMore ? <span className="spinner" /> : null}
                  {loadingMore ? "Loading…" : "Load more"}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
