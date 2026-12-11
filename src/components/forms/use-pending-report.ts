"use client";

import { useEffect } from "react";

/**
 * Tells the component that hosts a form (usually a dialog) whether the form's submission is running, so Escape, a click
 * on the overlay or the X cannot close the dialog while the action is in flight.
 */
export function usePendingReport(pending: boolean, onPendingChange: (pending: boolean) => void) {
  useEffect(() => {
    onPendingChange(pending);
    return () => onPendingChange(false);
  }, [pending, onPendingChange]);
}
