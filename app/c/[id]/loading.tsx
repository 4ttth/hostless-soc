import { Skeleton } from "@/components/ui/skeleton";

/** Chat skeleton: a few message rows shaped like the real ones, and the composer. */
export default function ChatLoading() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 px-4 pt-6 sm:px-8">
        <div className="mx-auto flex w-full max-w-[680px] flex-col gap-5">
          <Skeleton className="aspect-[12/5] w-full rounded-2xl" />
          {[60, 80, 45, 70].map((w, i) => (
            <div key={i} className="flex gap-3">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <div className="flex flex-1 flex-col gap-1.5">
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-4" style={{ width: `${w}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="px-4 pb-5 sm:px-8">
        <Skeleton className="mx-auto h-[52px] w-full max-w-[680px] rounded-full" />
      </div>
    </div>
  );
}
