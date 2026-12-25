import type { NextFunction, Request, Response } from "express";
import { screenText, type TextPlace, type Writer } from "./screen-text";

function writerOf(res: Response): Writer {
  const user = res.locals.bookingUser as { id: string } | undefined;
  return user ? { id: user.id } : { clerkUserId: res.locals.clerkUserId as string };
}

/** Hides contact details in the named body fields before the route sees them. Use after sign-in. */
export function screenFields(place: TextPlace, ...fields: string[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const body = req.body as Record<string, unknown> | undefined;
    for (const field of fields) {
      const value = body?.[field];
      if (typeof value === "string")
        body![field] = (await screenText(writerOf(res), place, value)).text;
    }
    next();
  };
}
