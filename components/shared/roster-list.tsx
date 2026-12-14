"use client";

import { AnimatePresence, motion } from "motion/react";
import { Avatar } from "@/components/ui/avatar";
import { highlightRow, listItem } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { Person } from "./attendee-stack";

export type RosterPerson = Person & { context?: string | null; me?: boolean };

/** Avatar, name and one line of context per person. Your own row is highlighted and animates in. */
export function RosterList({ people, className, emptyLabel }: { people: RosterPerson[]; className?: string; emptyLabel?: string }) {
  return (
    <ul className={cn("flex flex-col", className)}>
      <AnimatePresence initial={false}>
        {people.map((p) => (
          <motion.li
            key={p.id}
            layout
            variants={p.me ? highlightRow : listItem}
            initial="hidden"
            animate="show"
            exit="exit"
            className={cn("-mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5", p.me && "bg-primary/8")}
          >
            <Avatar name={p.name} src={p.avatarUrl} hue={p.hue} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">
                {p.me ? "You" : p.name}
              </p>
              {p.context && <p className="truncate text-xs text-muted-foreground">{p.context}</p>}
            </div>
          </motion.li>
        ))}
      </AnimatePresence>
      {people.length === 0 && emptyLabel && <li className="py-3 text-sm text-muted-foreground">{emptyLabel}</li>}
    </ul>
  );
}
