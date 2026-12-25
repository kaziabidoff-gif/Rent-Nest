import { rateLimit } from "../../core/rate-limit";

// Each generation spends Gemini quota. The description and price coach addresses share this one
// limiter: giving each its own would silently double the limit.
export function createGenerationLimit() {
  return rateLimit({ windowMs: 60_000, max: 10 });
}

export const generationLimit = createGenerationLimit();
