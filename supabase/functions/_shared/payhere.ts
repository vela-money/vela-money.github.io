// PayHere: prices, the checkout hash and the payment notice check. No outside libraries, so it runs the same in
// Supabase (Deno) and in the Node test (tests/payhere-check.mjs).
// Formulas from PayHere's Checkout API docs:
//   hash   = UPPER(md5(merchant_id + order_id + amount + currency + UPPER(md5(merchant_secret))))
//   md5sig = UPPER(md5(merchant_id + order_id + payhere_amount + payhere_currency + status_code + UPPER(md5(merchant_secret))))
// The amount always has 2 decimals and no thousands comma (2990 -> "2990.00").

// The price is decided here on the server, never by the page. Sri Lanka pays in rupees (the Central Bank's rule for
// Sri Lankans); everyone else pays in US dollars (PayHere's checkout takes only LKR or USD).
export const PLANS: Record<string, { items: string; label: string }> = {
  month: { items: "Vela Premium, 1 month", label: "1 month" },
  year: { items: "Vela Premium, 1 year", label: "1 year" },
};
export const ZONES: Record<string, { currency: string; month: number; year: number }> = {
  LK: { currency: "LKR", month: 249, year: 2690 },
  WORLD: { currency: "USD", month: 1.49, year: 14.99 },
};
export const priceFor = (zone: string, plan: string) => {
  const z = ZONES[zone === "LK" ? "LK" : "WORLD"];
  return { amount: plan === "year" ? z.year : z.month, currency: z.currency };
};
export const CHECKOUT_URL = (sandbox: boolean) => sandbox ? "https://sandbox.payhere.lk/pay/checkout" : "https://www.payhere.lk/pay/checkout";

export const money = (v: number | string) => Number(v).toFixed(2);

// MD5 (RFC 1321) of a UTF-8 string, as lowercase hex.
export const md5 = (text: string): string => {
  const bytes = new TextEncoder().encode(text);
  const n = (((bytes.length + 8) >>> 6) + 1) * 16;
  const w = new Array<number>(n).fill(0);
  for (let i = 0; i < bytes.length; i++) w[i >> 2] |= bytes[i] << ((i % 4) * 8);
  w[bytes.length >> 2] |= 0x80 << ((bytes.length % 4) * 8);
  const bits = bytes.length * 8;
  w[n - 2] = bits >>> 0;
  w[n - 1] = Math.floor(bits / 0x100000000) >>> 0;
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let off = 0; off < n; off += 16) {
    let a = a0, b = b0, c = c0, d = d0;
    for (let i = 0; i < 64; i++) {
      let f: number, g: number;
      const r = i >> 4;
      if (r === 0) { f = (b & c) | (~b & d); g = i; }
      else if (r === 1) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; }
      else if (r === 2) { f = b ^ c ^ d; g = (3 * i + 5) % 16; }
      else { f = c ^ (b | ~d); g = (7 * i) % 16; }
      const tmp = d;
      d = c;
      c = b;
      const x = (a + f + K[i] + w[off + g]) >>> 0;
      const s = S[r * 4 + (i % 4)];
      b = (b + ((x << s) | (x >>> (32 - s)))) >>> 0;
      a = tmp;
    }
    a0 = (a0 + a) >>> 0; b0 = (b0 + b) >>> 0; c0 = (c0 + c) >>> 0; d0 = (d0 + d) >>> 0;
  }
  return [a0, b0, c0, d0].map((v) => Array.from({ length: 4 }, (_, k) => ((v >>> (k * 8)) & 0xff).toString(16).padStart(2, "0")).join("")).join("");
};

const up = (s: string) => s.toUpperCase();
export const checkoutHash = (merchantId: string, orderId: string, amount: number | string, currency: string, secret: string) =>
  up(md5(merchantId + orderId + money(amount) + currency + up(md5(secret))));
export const notifySig = (merchantId: string, orderId: string, amount: string, currency: string, status: string, secret: string) =>
  up(md5(merchantId + orderId + amount + currency + status + up(md5(secret))));

// Same length check so the compare doesn't stop early on the first different letter.
export const sameText = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};
