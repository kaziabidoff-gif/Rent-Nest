const EMBED_MODEL = "embed-v4.0";
const RERANK_MODEL = "rerank-v4.0-fast";
const API = "https://api.cohere.com/v2";

async function post(path: string, body: unknown) {
  const key = process.env.COHERE_API_KEY;
  if (!key) throw new Error("COHERE_NOT_CONFIGURED");
  const response = await fetch(`${API}/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(response.status === 429 ? "COHERE_RATE_LIMIT" : "COHERE_UNAVAILABLE");
  return response.json() as Promise<Record<string, unknown>>;
}

export async function embedTexts(texts: string[]) {
  const result = await post("embed", { model: EMBED_MODEL, input_type: "search_document", texts, embedding_types: ["float"] });
  const embeddings = (result.embeddings as { float?: number[][] } | undefined)?.float;
  if (!embeddings || embeddings.length !== texts.length) throw new Error("COHERE_INVALID_RESPONSE");
  return embeddings;
}

export async function rerank(query: string, documents: string[]) {
  const result = await post("rerank", { model: RERANK_MODEL, query, documents, top_n: documents.length });
  return result.results as Array<{ index: number; relevance_score: number }>;
}
