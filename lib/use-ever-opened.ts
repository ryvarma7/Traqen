"use client";

import * as React from "react";

/** True once `open` has been true at least once. Lets lazy modals/sheets stay
 *  unmounted (and their chunks undownloaded) until the user opens them, while
 *  keeping them mounted afterwards so their exit animation can play. */
export function useEverOpened(open: boolean): boolean {
  const [opened, setOpened] = React.useState(open);
  React.useEffect(() => {
    if (open) setOpened(true);
  }, [open]);
  return opened;
}
