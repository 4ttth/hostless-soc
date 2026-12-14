"use client";

import { Eye, EyeOff, ImagePlus, LoaderCircle, ScanFace, Send, Tags, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { sharePhoto } from "@/app/actions/photos";
import type { UploadResult } from "@/lib/photos/pipeline";
import { fetchRoster } from "@/app/actions/chat";

type Member = { id: string; name: string };

/** Resize in the browser before upload: smaller request, and canvas re-encoding drops EXIF/GPS. */
async function prepare(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", 0.9),
  );
}

export function PhotoDialog({
  communityId,
  viewerId,
  members,
  initial,
  open,
  onClose,
  onShared,
}: {
  communityId: string;
  viewerId: string;
  members: Member[];
  initial?: UploadResult | null;
  open: boolean;
  onClose: () => void;
  /** Called with the photo once it's shared (e.g. to use it as an icebreaker answer). */
  onShared?: (photoId: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [uploaded, setUploaded] = useState<UploadResult | null>(null);
  // A demo-provided photo (from the parent) or one the user just uploaded here.
  const upload = uploaded ?? initial ?? null;
  const [tags, setTags] = useState<Record<string, string>>({});
  const [optOut, setOptOut] = useState<Set<string>>(new Set());
  const [roster, setRoster] = useState<Member[]>(members);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sharing, startSharing] = useTransition();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // Fresh roster on open (people may have joined since the page loaded), with photo preferences.
  useEffect(() => {
    if (!open) return;
    fetchRoster(communityId).then((rows) => {
      if (!rows) return;
      setRoster(
        rows
          .map((m) => ({ id: m.id, name: m.name }))
          .sort((a, b) => Number(b.id === viewerId) - Number(a.id === viewerId) || a.name.localeCompare(b.name)),
      );
      setOptOut(new Set(rows.filter((m) => m.photo_opt_out).map((m) => m.id)));
    });
  }, [open, communityId, viewerId]);

  function reset() {
    setUploaded(null);
    setTags({});
    setError(null);
    onClose();
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const body = new FormData();
      body.append("file", new File([await prepare(file)], "photo.jpg", { type: "image/jpeg" }));
      const res = await fetch(`/api/communities/${communityId}/photos`, { method: "POST", body });
      const json = (await res.json()) as UploadResult & { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Upload failed");
      setUploaded(json as UploadResult);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  const willBlur = (faceId: string) => {
    const who = tags[faceId];
    return !who || optOut.has(who);
  };
  const nameOf = (id: string) => (id === viewerId ? "You" : (roster.find((m) => m.id === id)?.name ?? "Member"));

  const blurCount = upload ? upload.faces.filter((f) => willBlur(f.id)).length : 0;

  return (
    <dialog
      ref={ref}
      onClose={reset}
      aria-labelledby="photo-dialog-title"
      className="m-auto w-[min(96vw,1000px)] rounded-3xl border border-seam bg-ground p-0 text-ink backdrop:bg-black/55"
    >
      <div className="flex items-center justify-between border-b border-seam px-5 py-3.5">
        <h2 id="photo-dialog-title" className="flex items-center gap-2 font-semibold">
          <ScanFace className="size-5 text-host-ink" strokeWidth={1.75} aria-hidden /> Share a photo
        </h2>
        <button type="button" onClick={reset} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-ink-2 hover:text-ink">
          <X className="size-4" strokeWidth={1.75} aria-hidden /> Close
        </button>
      </div>

      {!upload ? (
        <div className="flex flex-col items-center gap-6 px-6 py-12 text-center">
          <ol className="grid w-full max-w-2xl grid-cols-1 gap-5 text-left sm:grid-cols-3">
            {[
              { icon: ScanFace, title: "SAM 3.1 finds faces", text: "Every face in the photo is outlined." },
              { icon: Tags, title: "You say who's who", text: "Tag group members; leave strangers untagged." },
              { icon: EyeOff, title: "Faces get blurred", text: "Opted-out and untagged faces are blurred. Location data is removed." },
            ].map((s) => (
              <li key={s.title} className="flex gap-3">
                <s.icon className="mt-0.5 size-5 shrink-0 text-host-ink" strokeWidth={1.75} aria-hidden />
                <span>
                  <span className="block text-sm font-semibold">{s.title}</span>
                  <span className="block text-sm text-ink-2">{s.text}</span>
                </span>
              </li>
            ))}
          </ol>
          <label
            className={`flex cursor-pointer items-center gap-2 rounded-full bg-host px-5 py-2.5 font-semibold text-on-host transition-opacity has-focus-visible:outline-2 has-focus-visible:outline-host-ink ${busy ? "opacity-70" : "hover:opacity-90"}`}
          >
            {busy ? (
              <LoaderCircle className="size-4 animate-spin" strokeWidth={2} aria-hidden />
            ) : (
              <ImagePlus className="size-4" strokeWidth={2} aria-hidden />
            )}
            {busy ? "Finding faces…" : "Choose a photo"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={busy}
              onChange={(e) => onFile(e.target.files?.[0])}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-guard-ink">
              {error}
            </p>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-5 p-5 md:flex-row">
          <div className="relative w-full self-start md:w-[62%]">
            {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL for the uploader only */}
            <img src={upload.previewUrl} alt="Your photo, before privacy blurring" className="w-full rounded-2xl" />
            {upload.faces.map((f, i) => {
              const blur = willBlur(f.id);
              return (
                <div
                  key={f.id}
                  className={`absolute min-h-3.5 min-w-3.5 rounded-[40%] border-2 transition-colors duration-500 ${
                    blur ? "border-guard backdrop-blur-md" : "border-host"
                  }`}
                  style={{
                    left: `${(f.box.left / upload.width) * 100}%`,
                    top: `${(f.box.top / upload.height) * 100}%`,
                    width: `${((f.box.right - f.box.left) / upload.width) * 100}%`,
                    height: `${((f.box.bottom - f.box.top) / upload.height) * 100}%`,
                  }}
                >
                  <span
                    className={`tabular absolute bottom-full left-1/2 mb-1 flex size-6 -translate-x-1/2 items-center justify-center rounded-full text-xs font-bold ${
                      blur ? "bg-guard text-white" : "bg-host text-on-host"
                    }`}
                  >
                    {i + 1}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex w-full flex-col gap-4 md:w-[38%]">
            <p className="flex items-center gap-2 text-sm text-ink-2">
              <ScanFace className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
              {upload.faces.length === 0
                ? "No faces found, so nothing needs blurring."
                : `SAM 3.1 found ${upload.faces.length} face${upload.faces.length === 1 ? "" : "s"}. Who is who?`}
            </p>
            <ol className="flex flex-col">
              {upload.faces.map((f, i) => {
                const who = tags[f.id];
                const blur = willBlur(f.id);
                return (
                  <li key={f.id} className="flex flex-col gap-1.5 border-b border-seam py-3 first:pt-0">
                    <label className="flex items-center gap-2.5 text-sm">
                      <span
                        className={`tabular flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          blur ? "bg-guard text-white" : "bg-host text-on-host"
                        }`}
                      >
                        {i + 1}
                      </span>
                      <span className="sr-only">Face {i + 1}</span>
                      <select
                        value={who ?? ""}
                        onChange={(e) => setTags((t) => ({ ...t, [f.id]: e.target.value }))}
                        className="min-w-0 flex-1 rounded-xl border border-seam bg-raised px-3 py-2"
                      >
                        <option value="">Not in the group / not sure</option>
                        {roster.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.id === viewerId ? `${m.name} (you)` : m.name}
                            {optOut.has(m.id) ? " · prefers no photos" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <span className={`flex items-center gap-1.5 pl-8 text-xs ${blur ? "text-guard-ink" : "text-ok-ink"}`}>
                      {blur ? <EyeOff className="size-3.5" strokeWidth={1.75} aria-hidden /> : <Eye className="size-3.5" strokeWidth={1.75} aria-hidden />}
                      {!who ? "Blurred: not a tagged member" : optOut.has(who) ? `Blurred: ${nameOf(who)} opted out` : "Visible"}
                    </span>
                  </li>
                );
              })}
            </ol>
            {error && (
              <p role="alert" className="text-sm text-guard-ink">
                {error}
              </p>
            )}
            <div className="sticky bottom-0 mt-auto bg-ground pt-3 pb-1">
            <button
              type="button"
              disabled={sharing}
              onClick={() =>
                startSharing(async () => {
                  setError(null);
                  const res = await sharePhoto(
                    upload.photoId,
                    Object.fromEntries(upload.faces.map((f) => [f.id, tags[f.id] || null])),
                  );
                  if (res.error) setError(res.error);
                  else {
                    onShared?.(upload.photoId);
                    reset();
                  }
                })
              }
              className="flex w-full items-center justify-center gap-2 rounded-full bg-host px-5 py-2.5 font-semibold text-on-host transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {sharing ? (
                <LoaderCircle className="size-4 animate-spin" strokeWidth={2} aria-hidden />
              ) : (
                <Send className="size-4" strokeWidth={2} aria-hidden />
              )}
              {sharing ? "Blurring & sharing…" : blurCount > 0 ? `Blur ${blurCount} & share` : "Share with the group"}
            </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
