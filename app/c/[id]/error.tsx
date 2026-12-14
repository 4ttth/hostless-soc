"use client";

import { ErrorState } from "@/components/shared/states";

export default function GroupError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex flex-1 items-center justify-center">
      <ErrorState title="Couldn't load this group" body="Check your connection and try again." onRetry={reset} />
    </div>
  );
}
