import test from "node:test";
import assert from "node:assert/strict";
import { auditReviewContent } from "./reviews.content-audit";

function fakeFetch(body: unknown, status = 200) {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.match(String(input), /models\/gemini-test:generateContent$/);
    assert.equal((init?.headers as Record<string, string>)["x-goog-api-key"], "test-key");
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  };
}

test("review audit returns a clean decision and sends the review as user content", async () => {
  const captured: { requestBody?: Record<string, unknown> } = {};
  const fetcher = async (_input: RequestInfo | URL, init?: RequestInit) => {
    captured.requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: '{"flagged":false,"reason":null}' }] } }],
      }),
      { status: 200 },
    );
  };
  const result = await auditReviewContent("A helpful review with enough detail.", {
    apiKey: "test-key",
    model: "gemini-test",
    fetcher,
  });
  assert.deepEqual(result, { flagged: false, reason: null });
  assert.deepEqual(
    (captured.requestBody?.contents as Array<{ parts: Array<{ text: string }> }>)[0].parts[0],
    { text: "A helpful review with enough detail." },
  );
  assert.ok(captured.requestBody?.systemInstruction);
});

test("flagged review results keep a bounded moderation reason", async () => {
  const result = await auditReviewContent("review text", {
    apiKey: "test-key",
    model: "gemini-test",
    fetcher: fakeFetch({
      candidates: [
        {
          content: {
            parts: [{ text: JSON.stringify({ flagged: true, reason: "  personal data  " }) }],
          },
        },
      ],
    }),
  });
  assert.deepEqual(result, { flagged: true, reason: "personal data" });
});

test("HTTP errors and malformed Gemini decisions fail closed to the caller", async () => {
  await assert.rejects(
    auditReviewContent("text", {
      apiKey: "test-key",
      model: "gemini-test",
      fetcher: fakeFetch({}, 403),
    }),
    /HTTP 403/,
  );
  await assert.rejects(
    auditReviewContent("text", {
      apiKey: "test-key",
      model: "gemini-test",
      fetcher: fakeFetch({ candidates: [{ content: { parts: [{ text: "not json" }] } }] }),
    }),
    /invalid JSON/,
  );
  await assert.rejects(
    auditReviewContent("text", {
      apiKey: "test-key",
      model: "gemini-test",
      fetcher: fakeFetch({
        candidates: [{ content: { parts: [{ text: '{"flagged":"false"}' }] } }],
      }),
    }),
    /invalid decision/,
  );
});
