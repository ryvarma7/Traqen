"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** Inline form error that blur-fades in via the shared CSS motion token. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className={cn("blur-in text-xs font-medium text-danger")}
    >
      {message}
    </p>
  );
}
