import "dotenv/config";
import dbConnect from "../lib/dbConnect";
import Product from "../models/Product";
import { getStaticSeedProducts } from "../lib/productService";

async function seedProducts() {
  await dbConnect();
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const seedDocs = getStaticSeedProducts(baseUrl);

  let inserted = 0;
  let skipped = 0;

  for (const item of seedDocs) {
    const res = await Product.updateOne(
      { legacyId: item.legacyId },
      { $setOnInsert: item },
      { upsert: true }
    );
    if (res.upsertedCount > 0) {
      inserted++;
    } else {
      skipped++;
    }
  }

  const total = await Product.countDocuments();
  console.log(
    `Seed complete. Inserted: ${inserted}, Existing skipped: ${skipped}, Total products: ${total}`
  );
  process.exit(0);
}

seedProducts().catch((err) => {
  console.error("Failed to seed products:", err);
  process.exit(1);
});
