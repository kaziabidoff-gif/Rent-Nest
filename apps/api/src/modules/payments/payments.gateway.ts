/**
 * SSLCommerz over plain HTTPS (API v4: https://developer.sslcommerz.com/doc/v4/).
 * What a browser or a notification says about a payment is only a hint; the answers of this file are the proof.
 */
export const GATEWAY = "SSLCOMMERZ";
const SANDBOX = "https://sandbox.sslcommerz.com";
const LIVE = "https://securepay.sslcommerz.com";
const LOCAL_STAND_INS = ["localhost", "127.0.0.1"];
const TIMEOUT_MS = 15_000;

export class GatewayError extends Error {}

export type GatewayConfig = {
  storeId: string;
  password: string;
  baseUrl: string;
  apiUrl: string;
  webUrl: string;
};
export const webUrl = () => (process.env.WEB_URL || "http://localhost:3000").replace(/\/+$/, "");

/** null = payments are not set up. */
export function gatewayConfig(): GatewayConfig | null {
  const storeId = process.env.SSLCOMMERZ_STORE_ID;
  const password = process.env.SSLCOMMERZ_STORE_PASSWORD;
  if (!storeId || !password) return null;
  const baseUrl = gatewayAddress();
  assertGatewayAddress(baseUrl);
  return {
    storeId,
    password,
    baseUrl,
    apiUrl: (process.env.API_PUBLIC_URL || "http://localhost:4000").replace(/\/+$/, ""),
    webUrl: webUrl(),
  };
}

const gatewayAddress = () => (process.env.SSLCOMMERZ_BASE_URL || SANDBOX).replace(/\/+$/, "");

/** Test money only, unless the live gateway is switched on by name. The server checks this before it starts. */
export function assertGatewayAddress(baseUrl = gatewayAddress()) {
  const isSandbox = baseUrl === SANDBOX;
  const isLocalStandIn =
    process.env.NODE_ENV !== "production" && LOCAL_STAND_INS.includes(new URL(baseUrl).hostname);
  const isAllowedLive = baseUrl === LIVE && process.env.SSLCOMMERZ_ALLOW_LIVE === "true";
  if (!isSandbox && !isLocalStandIn && !isAllowedLive)
    throw new Error(
      "SSLCOMMERZ_BASE_URL must be the SSLCommerz sandbox. The live address also needs SSLCOMMERZ_ALLOW_LIVE=true.",
    );
}

async function request(url: string, init?: RequestInit): Promise<Record<string, unknown>> {
  try {
    const response = await fetch(url, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body: unknown = await response.json();
    if (!response.ok || typeof body !== "object" || body === null)
      throw new Error(`HTTP ${response.status}`);
    return body as Record<string, unknown>;
  } catch (error) {
    // The URL holds the store password, so it never goes into the message.
    throw new GatewayError(
      `SSLCommerz did not answer: ${error instanceof Error ? error.message : "unknown error"}`,
    );
  }
}
const text = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

export type SessionInput = {
  transactionId: string;
  amount: string;
  description: string;
  items: number;
  customer: { name: string; email: string; phone: string | null };
};

/** Opens a payment page and returns its address. */
export async function openSession(
  config: GatewayConfig,
  input: SessionInput,
): Promise<{ url: string; sessionKey: string }> {
  const callback = `${config.apiUrl}/api/v1/payments/sslcommerz`;
  const missing = "Not provided";
  const form = new URLSearchParams({
    store_id: config.storeId,
    store_passwd: config.password,
    total_amount: input.amount,
    currency: "BDT",
    tran_id: input.transactionId,
    success_url: `${callback}/return`,
    fail_url: `${callback}/return`,
    cancel_url: `${callback}/return`,
    ipn_url: `${callback}/ipn`,
    product_name: input.description.slice(0, 255),
    product_category: "Booking",
    product_profile: "non-physical-goods",
    shipping_method: "NO",
    num_of_item: String(input.items),
    cus_name: input.customer.name.slice(0, 50) || missing,
    cus_email: input.customer.email.slice(0, 50),
    cus_phone: (input.customer.phone ?? missing).slice(0, 20),
    // We do not collect a guest's address; the gateway insists on the fields.
    cus_add1: missing,
    cus_city: "Dhaka",
    cus_postcode: "1000",
    cus_country: "Bangladesh",
  });
  const answer = await request(`${config.baseUrl}/gwprocess/v4/api.php`, {
    method: "POST",
    body: form,
  });
  const url = text(answer.GatewayPageURL);
  const sessionKey = text(answer.sessionkey);
  if (answer.status !== "SUCCESS" || !url)
    throw new GatewayError(
      `SSLCommerz refused the payment: ${text(answer.failedreason) || "no reason given"}`,
    );
  return { url, sessionKey };
}

export type GatewayPayment = {
  transactionId: string;
  validationId: string;
  bankTransactionId: string;
  amount: string;
  currency: string;
  highRisk: boolean;
  method: string;
};

function paidRecord(record: Record<string, unknown>): GatewayPayment | null {
  // VALIDATED is a success that someone already asked about.
  if (record.status !== "VALID" && record.status !== "VALIDATED") return null;
  return {
    transactionId: text(record.tran_id),
    validationId: text(record.val_id),
    bankTransactionId: text(record.bank_tran_id),
    // `amount` is always in taka; these two repeat what we asked for in the currency we asked for.
    amount: text(record.currency_amount) || text(record.amount),
    currency: text(record.currency_type) || text(record.currency),
    highRisk: text(record.risk_level) === "1",
    method: text(record.card_type).slice(0, 100),
  };
}

/** Asks about one validation ID. null = not a successful payment. */
export async function validatePayment(
  config: GatewayConfig,
  validationId: string,
): Promise<GatewayPayment | null> {
  const query = new URLSearchParams({
    val_id: validationId,
    store_id: config.storeId,
    store_passwd: config.password,
    format: "json",
  });
  return paidRecord(
    await request(`${config.baseUrl}/validator/api/validationserverAPI.php?${query}`),
  );
}

/** Asks by our own reference, for when no notification arrived. */
export async function findPayment(
  config: GatewayConfig,
  transactionId: string,
): Promise<GatewayPayment | null> {
  const query = new URLSearchParams({
    tran_id: transactionId,
    store_id: config.storeId,
    store_passwd: config.password,
    format: "json",
  });
  const answer = await request(
    `${config.baseUrl}/validator/api/merchantTransIDvalidationAPI.php?${query}`,
  );
  if (answer.APIConnect !== "DONE")
    throw new GatewayError(`SSLCommerz could not look up the payment: ${text(answer.APIConnect)}`);
  const attempts = Array.isArray(answer.element)
    ? (answer.element as Array<Record<string, unknown>>)
    : [];
  for (const attempt of attempts) {
    const paid = paidRecord({ tran_id: transactionId, ...attempt });
    if (paid) return paid;
  }
  return null;
}
