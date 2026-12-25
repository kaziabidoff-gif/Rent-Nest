import test from "node:test";
import assert from "node:assert/strict";
import {
  ReviewValidationError,
  buildRatingSummary,
  calculateRatingSummary,
  parseReviewSort,
  validateReviewInput,
} from "./reviews.rules";

test("review sorting accepts supported orders and defaults to newest", () => {
  assert.equal(parseReviewSort(undefined), "newest");
  for (const sort of ["newest", "oldest", "highest", "lowest"])
    assert.equal(parseReviewSort(sort), sort);
  for (const sort of ["rating", "", ["newest"]]) assert.equal(parseReviewSort(sort), null);
});

test("valid review text is trimmed and rating is preserved", () => {
  assert.deepEqual(
    validateReviewInput(5, "  A useful review with more than twenty characters.  "),
    { rating: 5, comment: "A useful review with more than twenty characters." },
  );
});

test("ratings outside the integer range 1 through 5 are rejected", () => {
  for (const rating of [0, 6, 2.5, "5", NaN])
    assert.throws(
      () => validateReviewInput(rating, "A sufficiently long review message."),
      ReviewValidationError,
    );
});

test("empty, short and oversized review text is rejected", () => {
  for (const comment of ["", "   ", "Too short", "x".repeat(2001)])
    assert.throws(() => validateReviewInput(4, comment), ReviewValidationError);
});

test("rating summary computes average and full 1-to-5 distribution", () => {
  assert.deepEqual(calculateRatingSummary([5, 4, 3, 4]), {
    averageRating: 4,
    totalReviews: 4,
    distribution: [
      { rating: 1, count: 0 },
      { rating: 2, count: 0 },
      { rating: 3, count: 1 },
      { rating: 4, count: 2 },
      { rating: 5, count: 1 },
    ],
  });
});

test("rating summary changes after an edited or deleted rating", () => {
  const original = buildRatingSummary(16, 4, [
    { rating: 3, count: 1 },
    { rating: 4, count: 2 },
    { rating: 5, count: 1 },
  ]);
  assert.equal(original.averageRating, 4);
  const edited = buildRatingSummary(14, 4, [
    { rating: 3, count: 1 },
    { rating: 4, count: 1 },
    { rating: 5, count: 2 },
  ]);
  assert.equal(edited.averageRating, 3.5);
  const deleted = buildRatingSummary(10, 3, [
    { rating: 3, count: 1 },
    { rating: 4, count: 1 },
    { rating: 5, count: 1 },
  ]);
  assert.equal(deleted.averageRating, 10 / 3);
  assert.equal(deleted.totalReviews, 3);
  assert.equal(buildRatingSummary(0, 0, []).averageRating, null);
});
