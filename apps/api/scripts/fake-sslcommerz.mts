/**
 * A stand-in for the SSLCommerz sandbox, for working offline and for verify-payments.mts. It moves no money and
 * copies only the parts of API v4 that this project calls.
 * Usage: pnpm exec tsx scripts/fake-sslcommerz.mts   then set SSLCOMMERZ_BASE_URL=http://localhost:4100
 */
import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import { fileURLToPath } from "node:url";

type Payment = {
  status: string;
  tran_id: string;
  val_id: string;
  amount: string;
  currency_type: string;
  currency_amount: string;
  bank_tran_id: string;
  card_type: string;
  risk_level: string;
};
export type FakeGateway = Awaited<ReturnType<typeof startFakeGateway>>;

export async function startFakeGateway(port: number) {
  const sessions = new Map<string, Record<string, string>>();
  const payments: Payment[] = [];
  const state = { down: false, validations: 0 };

  function pay(tranId: string, change: Partial<Payment> = {}): Payment {
    const session = [...sessions.values()].find((item) => item.tran_id === tranId);
    if (!session) throw new Error(`No session for ${tranId}`);
    const payment: Payment = {
      status: "VALID",
      tran_id: tranId,
      val_id: randomUUID().replaceAll("-", ""),
      amount: session.total_amount,
      currency_type: session.currency,
      currency_amount: session.total_amount,
      bank_tran_id: randomUUID().slice(0, 18),
      card_type: "VISA-Test",
      risk_level: "0",
      ...change,
    };
    payments.push(payment);
    return payment;
  }
  const form = async (req: IncomingMessage) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    return Object.fromEntries(new URLSearchParams(body));
  };
  const escape = (value: string) =>
    value.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);

  const server = createServer(
    (req, res) =>
      void (async () => {
        const url = new URL(req.url ?? "/", "http://localhost");
        const json = (body: unknown) => {
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify(body));
        };
        const html = (body: string) => {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(
            `<!doctype html><meta name="viewport" content="width=device-width"><title>Stand-in payment page</title><body style="font-family:sans-serif;max-width:420px;margin:60px auto;padding:0 16px">${body}`,
          );
        };
        if (state.down) {
          res.statusCode = 503;
          return res.end("down");
        }
        if (url.pathname === "/gwprocess/v4/api.php") {
          const input = await form(req);
          const missing = [
            "store_id",
            "store_passwd",
            "total_amount",
            "currency",
            "tran_id",
            "success_url",
            "fail_url",
            "cancel_url",
            "cus_name",
            "cus_email",
            "cus_phone",
            "cus_add1",
            "cus_city",
            "cus_postcode",
            "cus_country",
            "product_name",
            "product_category",
            "product_profile",
            "shipping_method",
          ].filter((name) => !input[name]);
          if (missing.length)
            return json({ status: "FAILED", failedreason: `Missing ${missing.join(", ")}` });
          if ([...sessions.values()].some((item) => item.tran_id === input.tran_id))
            return json({ status: "FAILED", failedreason: "Duplicate tran_id" });
          const key = randomUUID().replaceAll("-", "").toUpperCase();
          sessions.set(key, input);
          return json({
            status: "SUCCESS",
            failedreason: "",
            sessionkey: key,
            GatewayPageURL: `http://localhost:${port}/pay/${key}`,
          });
        }
        if (url.pathname === "/validator/api/validationserverAPI.php") {
          state.validations += 1;
          const payment = payments.find((item) => item.val_id === url.searchParams.get("val_id"));
          if (!payment) return json({ status: "INVALID_TRANSACTION" });
          json({ ...payment });
          if (payment.status === "VALID") payment.status = "VALIDATED";
          return;
        }
        if (url.pathname === "/validator/api/merchantTransIDvalidationAPI.php") {
          const found = payments.filter((item) => item.tran_id === url.searchParams.get("tran_id"));
          return json({ APIConnect: "DONE", no_of_trans_found: found.length, element: found });
        }
        const session = sessions.get(url.pathname.split("/")[2] ?? "");
        if (!session) {
          res.statusCode = 404;
          return res.end("Not found");
        }
        if (req.method !== "POST")
          return html(
            `<p><strong>Stand-in for SSLCommerz. No money moves.</strong></p><h1>BDT ${escape(session.total_amount)}</h1><p>${escape(session.product_name)}</p><form method="post"><button name="result" value="VALID">Pay</button> <button name="result" value="FAILED">Fail</button> <button name="result" value="CANCELLED">Cancel</button></form>`,
          );
        const { result } = await form(req);
        const fields: Record<string, string> =
          result === "VALID"
            ? { ...pay(session.tran_id) }
            : { status: result, tran_id: session.tran_id };
        if (session.ipn_url)
          await fetch(session.ipn_url, { method: "POST", body: new URLSearchParams(fields) }).catch(
            () => undefined,
          );
        const back =
          result === "VALID"
            ? session.success_url
            : result === "FAILED"
              ? session.fail_url
              : session.cancel_url;
        html(
          `<form method="post" action="${escape(back)}">${Object.entries(fields)
            .map(([name, value]) => `<input type="hidden" name="${name}" value="${escape(value)}">`)
            .join(
              "",
            )}<noscript><button>Continue</button></noscript></form><script>document.forms[0].submit()</script>`,
        );
      })().catch((error: unknown) => {
        console.error(error);
        res.statusCode = 500;
        res.end();
      }),
  );
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  return { state, sessions, pay, close: () => server.close() };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await startFakeGateway(4100);
  console.log("Stand-in for SSLCommerz on http://localhost:4100");
}
