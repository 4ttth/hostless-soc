"use client";

import { ImagePlus, LoaderCircle, Siren } from "lucide-react";
import { useState, useTransition } from "react";
import { sendInScammer } from "@/app/actions/demo";
import { demoSamplePhoto } from "@/app/actions/photos";
import type { UploadResult } from "@/lib/photos/pipeline";
import { PhotoDialog } from "./photo-dialog";
import { SimulationToggle } from "./simulation-toggle";

const pill =
  "flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-seam bg-raised py-1.5 pr-3.5 pl-2.5 text-xs text-ink-2 transition-colors hover:border-seam-strong hover:text-ink disabled:opacity-60";

/** Demo director controls, shown only to the owner of a demo sandbox. */
export function DemoControls({
  communityId,
  simulationEnabled,
  viewerId,
  members,
}: {
  communityId: string;
  simulationEnabled: boolean;
  viewerId: string;
  members: { id: string; name: string }[];
}) {
  const [pending, start] = useTransition();
  const [photoPending, startPhoto] = useTransition();
  const [note, setNote] = useState<string | null>(null);
  const [sample, setSample] = useState<UploadResult | null>(null);

  return (
    <div
      role="group"
      aria-label="Demo controls"
      className="mx-auto flex w-full max-w-[calc(680px+4rem)] shrink-0 items-center gap-2 overflow-x-auto px-4 pb-3 sm:px-8 min-[1500px]:absolute min-[1500px]:mx-0 min-[1500px]:w-auto min-[1500px]:bottom-28 min-[1500px]:left-6 min-[1500px]:max-w-none min-[1500px]:flex-col min-[1500px]:items-start min-[1500px]:overflow-visible min-[1500px]:px-0! min-[1500px]:pb-0!"
    >
      <p className="hidden text-xs text-ink-3 min-[1500px]:block">Demo</p>
      <SimulationToggle communityId={communityId} enabled={simulationEnabled} className={pill} />
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setNote(null);
            const res = await sendInScammer(communityId);
            setNote(res.error ?? "A scammer joined. Watch the host.");
          })
        }
        title="A scammer persona joins and posts a scam. See how the host handles it."
        className={`${pill} hover:text-guard-ink`}
      >
        {pending ? (
          <LoaderCircle className="size-4 animate-spin" strokeWidth={1.75} aria-hidden />
        ) : (
          <Siren className="size-4 text-guard-ink" strokeWidth={1.75} aria-hidden />
        )}
        {pending ? "Sending…" : (
          <>
            <span className="sm:hidden">Scammer</span>
            <span className="hidden sm:inline">Send in a scammer</span>
          </>
        )}
      </button>
      <button
        type="button"
        disabled={photoPending}
        onClick={() =>
          startPhoto(async () => {
            setNote(null);
            const res = await demoSamplePhoto(communityId);
            if ("error" in res) setNote(res.error);
            else setSample(res);
          })
        }
        title="Share an AI-generated group photo (no real people) and see faces blurred for members who opted out."
        className={pill}
      >
        {photoPending ? (
          <LoaderCircle className="size-4 animate-spin" strokeWidth={1.75} aria-hidden />
        ) : (
          <ImagePlus className="size-4 text-ink-2" strokeWidth={1.75} aria-hidden />
        )}
        {photoPending ? "Finding faces…" : "Sample photo"}
      </button>
      {note && (
        <p role="status" className="shrink-0 text-xs text-ink-2 min-[1500px]:max-w-44">
          {note}
        </p>
      )}
      <PhotoDialog
        communityId={communityId}
        viewerId={viewerId}
        members={members}
        initial={sample}
        open={!!sample}
        onClose={() => setSample(null)}
      />
    </div>
  );
}
