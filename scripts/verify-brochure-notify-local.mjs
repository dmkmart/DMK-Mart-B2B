/**
 * LOCAL verification — brochure toggles + SMS/WhatsApp demo channel.
 *  1. brochure generate: all products incl. OOS  → meta.count == product count, %PDF magic
 *  2. brochure generate: in-stock only           → meta.count excludes OOS
 *  3. brochure generate: prices hidden everywhere → PDF builds, meta ok
 *  4. brochure generate: delivery rate on        → PDF builds, meta ok
 *  5. /api/admin/sms/test  sms      → demo mode reply (no gateway configured)
 *  6. /api/admin/sms/test  whatsapp → demo mode reply
 */
const BASE = "http://localhost:3000";
let PASS = 0, FAIL = 0;
const check = (name, cond, extra = "") => {
  if (cond) { PASS++; console.log(`  PASS  ${name}${extra ? ` — ${extra}` : ""}`); }
  else { FAIL++; console.log(`  FAIL  ${name}${extra ? ` — ${extra}` : ""}`); }
};

const admin = (await fetch(BASE + "/api/admin/login", {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ loginId: "B2B DMK Mart", password: "1234" }),
}).then((r) => r.json())).token;
check("admin login", Boolean(admin));

const H = { authorization: `Bearer ${admin}`, "content-type": "application/json" };
const whs = await fetch(BASE + "/api/admin/crud/warehouses", { headers: H }).then((r) => r.json());
const whRows = whs.items || whs.data || whs.rows || whs;
const warehouseId = Array.isArray(whRows) ? whRows[0].id : whRows[0]?.id;
check("warehouse available", Boolean(warehouseId), warehouseId);

const gen = async (filters) => {
  const res = await fetch(BASE + "/api/admin/brochure/generate", {
    method: "POST", headers: H, body: JSON.stringify({ warehouseId, tier: "dealer", maxProducts: "all", ...filters }),
  });
  const buf = Buffer.from(await res.arrayBuffer());
  const metaRaw = res.headers.get("x-brochure-meta");
  const meta = metaRaw ? JSON.parse(Buffer.from(metaRaw, "base64url").toString()) : (await res.json().catch(() => ({})))?.meta;
  return { status: res.status, buf, meta, err: !metaRaw && buf.length < 1000 ? buf.toString().slice(0, 200) : "" };
};

console.log("── 1. all products (in stock + out of stock) ──");
const all = await gen({ companies: [], includeOutOfStock: true, showPrices: true, showDeliveryRate: true, oosShowStock: true, oosShowPrices: true });
check("HTTP 200 + PDF magic", all.status === 200 && all.buf.subarray(0, 4).toString() === "%PDF", `${all.buf.length} bytes ${all.err}`);
check("OOS products INCLUDED (3 of 3)", all.meta?.count === 3, `count ${all.meta?.count}`);
check("delivery-rate flag accepted", Boolean(all.meta?.id), all.meta?.id);

console.log("── 2. in-stock only ──");
const ready = await gen({ companies: [], includeOutOfStock: false, showPrices: true, showDeliveryRate: false });
check("HTTP 200 + PDF magic", ready.status === 200 && ready.buf.subarray(0, 4).toString() === "%PDF", `${ready.buf.length} bytes`);
check("OOS products EXCLUDED (fewer than all)", ready.meta?.count >= 1 && ready.meta?.count < all.meta?.count, `count ${ready.meta?.count} of ${all.meta?.count}`);

console.log("── 3. prices hidden everywhere (OOS chip off too) ──");
const hid = await gen({ companies: [], includeOutOfStock: true, showPrices: false, showDeliveryRate: false, oosShowStock: false, oosShowPrices: false });
check("HTTP 200 + PDF magic", hid.status === 200 && hid.buf.subarray(0, 4).toString() === "%PDF", `${hid.buf.length} bytes`);
check("all 3 products still listed", hid.meta?.count === 3, `count ${hid.meta?.count}`);

console.log("── 4. delivery rate ON, prices ON, OOS badge mode ──");
const del = await gen({ companies: [], includeOutOfStock: true, showPrices: true, showDeliveryRate: true, oosShowStock: true, oosShowPrices: false });
check("HTTP 200 + PDF magic", del.status === 200 && del.buf.subarray(0, 4).toString() === "%PDF", `${del.buf.length} bytes`);
check("OOS prices toggled off still lists products", del.meta?.count === 3, `count ${del.meta?.count}`);

console.log("── 5/6. SMS + WhatsApp demo channel ──");
for (const channel of ["sms", "whatsapp"]) {
  const t = await fetch(BASE + "/api/admin/sms/test", {
    method: "POST", headers: H, body: JSON.stringify({ phone: "9876543210", channel }),
  }).then((r) => r.json());
  check(`${channel} test → demo reply`, t?.ok === true && (t.demo === true || t.logged), JSON.stringify(t).slice(0, 140));
}

console.log(`\nRESULT: ${PASS} pass, ${FAIL} fail`);
process.exit(FAIL ? 1 : 0);
