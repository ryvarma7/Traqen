"use client";

import * as React from "react";
import Link from "next/link";
import { usePrefetchOnIntent } from "@/lib/use-prefetch-on-intent";

type PrefetchLinkProps = React.ComponentProps<typeof Link>;

/** A Link that prefetches its dynamic route when the user shows intent. */
export function PrefetchLink({ href, ...props }: PrefetchLinkProps) {
  const intent = usePrefetchOnIntent(String(href));
  return <Link href={href} {...intent} {...props} />;
}
