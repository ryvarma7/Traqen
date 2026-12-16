"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { ArrowRight, Briefcase, CalendarDays, ClipboardList, GraduationCap, StickyNote } from "lucide-react";
import Link from "next/link";
import { haptics } from "@/lib/haptics";
import { useMotionPreferences } from "@/components/shared/motion-provider";
import { blurIn, itemVariants, listVariants } from "@/lib/motion";

export type HubCard = {
  href: string;
  title: string;
  description: string;
  count: number;
  countLabel: string;
  icon: "briefcase" | "tasks" | "notes" | "tracks" | "calendar";
};

const icons = {
  briefcase: Briefcase,
  tasks: ClipboardList,
  notes: StickyNote,
  tracks: GraduationCap,
  calendar: CalendarDays,
};

export function NavCards({ cards }: { cards: HubCard[] }) {
  const reducedMotion = useMotionPreferences();
  return (
    <motion.div
      variants={listVariants}
      initial={reducedMotion ? false : "hidden"}
      animate="visible"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4"
    >
      {cards.map(({ href, title, description, count, countLabel, icon }, index) => {
        const Icon = icons[icon];

        return (
          <motion.div key={href} custom={index} variants={itemVariants} animate={reducedMotion ? blurIn.animate : undefined}>
            <motion.div
              whileTap={{ scale: 0.98 }}
              onTap={() => haptics.tap()}
              className="h-full"
            >
              <Link
                href={href}
                className="group flex h-full min-h-36 flex-col justify-between rounded-card glass-tile glass-tile-hover p-5 md:min-h-44"
              >
                <div className="flex items-start justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-field border border-border bg-surface">
                    <Icon className="h-4 w-4 text-foreground" strokeWidth={1.75} />
                  </span>

                  <ArrowRight className="h-4 w-4 text-muted-foreground transition-colors group-hover:text-foreground" strokeWidth={1.75} />
                </div>

                <div className="mt-5">
                  <h2 className="text-base font-semibold tracking-tight text-foreground">
                    {title}
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {description}
                  </p>

                  <p className="mt-3 text-xs text-muted-foreground tabular-nums">
                    <span className={count > 0 ? "text-foreground font-medium" : ""}>{count}</span>
                    {" "}{countLabel}
                  </p>
                </div>
              </Link>
            </motion.div>
          </motion.div>
        );
      })}
    </motion.div>
  );
}
