/** Save ERP MySQL credentials into the Setting table + configure products table.
 *  The real values live in scripts/erp-creds.local.json — gitignored, NEVER committed. */
const { PrismaClient } = require("/home/z/my-project/node_modules/.prisma/client");
const db = new PrismaClient();

const CREDS = require("./erp-creds.local.json");

const SETTINGS = [
  { key: "erp_db_host", value: CREDS.erp_db_host },
  { key: "erp_db_port", value: CREDS.erp_db_port || "3306" },
  { key: "erp_db_user", value: CREDS.erp_db_user },
  { key: "erp_db_password", value: CREDS.erp_db_password },
  { key: "erp_db_name", value: CREDS.erp_db_name },
  { key: "erp_products_table", value: CREDS.erp_products_table || "products" },
  { key: "erp_write_enabled", value: CREDS.erp_write_enabled || "false" },
];

(async () => {
  for (const s of SETTINGS) {
    await db.setting.upsert({ where: { key: s.key }, create: s, update: { value: s.value } });
  }
  console.log("ERP credentials saved to Setting table ✓");
  await db.$disconnect();
})();
