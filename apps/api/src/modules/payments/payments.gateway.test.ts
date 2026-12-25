import assert from "node:assert/strict";
import test from "node:test";
import { gatewayConfig } from "./payments.gateway";

/** The settings as they would be with a store set up and this gateway address. */
function configFor(baseUrl: string) {
  Object.assign(process.env, {
    SSLCOMMERZ_STORE_ID: "store",
    SSLCOMMERZ_STORE_PASSWORD: "password",
    SSLCOMMERZ_BASE_URL: baseUrl,
  });
  return gatewayConfig();
}

test("payments go to the SSLCommerz sandbox, which is also the default", () => {
  assert.equal(configFor("")?.baseUrl, "https://sandbox.sslcommerz.com");
  assert.equal(
    configFor("https://sandbox.sslcommerz.com/")?.baseUrl,
    "https://sandbox.sslcommerz.com",
  );
  assert.equal(configFor("http://localhost:4100")?.baseUrl, "http://localhost:4100");
});

test("the live gateway and every other address are refused, so no real money can move", () => {
  for (const address of [
    "https://securepay.sslcommerz.com",
    "http://sandbox.sslcommerz.com",
    "https://sandbox.sslcommerz.com.example.com",
    "https://example.com",
  ]) {
    assert.throws(() => configFor(address), /sandbox/, address);
  }
});
