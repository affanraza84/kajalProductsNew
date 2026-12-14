import "dotenv/config";
import dbConnect from "../lib/dbConnect";
import Product from "../models/Product";
import { getStaticSeedProducts } from "../lib/productUtils";

async function seedProducts() {
  await dbConnect();
  const seedDocs = getStaticSeedProducts();

  for (const item of seedDocs) {
    await Product.updateOne(
      { legacyId: item.legacyId },
      { $setOnInsert: item },
      { upsert: true }
    );
  }

  const total = await Product.countDocuments();
  console.log(`Seed complete. Total products in database: ${total}`);
  process.exit(0);
}

seedProducts().catch((err) => {
  console.error("Failed to seed products:", err);
  process.exit(1);
});
