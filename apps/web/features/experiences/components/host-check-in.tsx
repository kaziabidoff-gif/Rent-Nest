"use client";

import { CheckInForm } from "./check-in-form";

/** Check-in on a page that has nothing to reload afterwards. */
export function HostCheckIn() {
  return <CheckInForm onLetIn={() => undefined} />;
}
