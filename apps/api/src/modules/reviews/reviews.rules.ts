export const MIN_REVIEW_LENGTH = 20;
export const MAX_REVIEW_LENGTH = 2000;

export type ReviewSort = "newest" | "oldest" | "highest" | "lowest";

export class ReviewValidationError extends Error {
  constructor(
    message: string,
    readonly code = "INVALID_REVIEW",
  ) {
    super(message);
  }
}

export function parseReviewSort(value: unknown): ReviewSort | null {
  if (value === undefined) return "newest";
  return value === "newest" || value === "oldest" || value === "highest" || value === "lowest"
    ? value
    : null;
}

export function validateReviewInput(
  rating: unknown,
  comment: unknown,
): { rating: number; comment: string } {
  if (!Number.isInteger(rating) || (rating as number) < 1 || (rating as number) > 5)
    throw new ReviewValidationError("Rating must be a whole number from 1 to 5.", "INVALID_RATING");
  if (typeof comment !== "string") throw new ReviewValidationError("Written feedback is required.");
  const clean = comment.trim();
  if (clean.length < MIN_REVIEW_LENGTH || clean.length > MAX_REVIEW_LENGTH)
    throw new ReviewValidationError(
      `Review text must be between ${MIN_REVIEW_LENGTH} and ${MAX_REVIEW_LENGTH} characters.`,
    );
  return { rating: rating as number, comment: clean };
}

export function calculateRatingSummary(ratings: readonly number[]) {
  const distribution = [1, 2, 3, 4, 5].map((rating) => ({
    rating,
    count: ratings.filter((value) => value === rating).length,
  }));
  return {
    averageRating: ratings.length
      ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
      : null,
    totalReviews: ratings.length,
    distribution,
  };
}

export function buildRatingSummary(
  sum: number,
  totalReviews: number,
  distribution: readonly { rating: number; count: number }[],
) {
  return {
    averageRating: totalReviews ? sum / totalReviews : null,
    totalReviews,
    distribution: [1, 2, 3, 4, 5].map((rating) => ({
      rating,
      count: distribution.find((row) => row.rating === rating)?.count ?? 0,
    })),
  };
}
