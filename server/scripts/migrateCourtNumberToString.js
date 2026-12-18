/**
 * 將 Court.number 由 Number 轉成 String（與 schema 對齊）
 * 執行：node server/scripts/migrateCourtNumberToString.js
 */
require('dotenv').config();
const mongoose = require('mongoose');

async function main() {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/picklevibes';
  await mongoose.connect(uri);
  console.log('✅ 已連接資料庫');

  const col = mongoose.connection.collection('courts');
  const numeric = await col.find({ number: { $type: 'number' } }).toArray();
  console.log(`找到 ${numeric.length} 筆 number 仍為數字`);

  let updated = 0;
  for (const doc of numeric) {
    const asString = String(doc.number);
    // 若同店已有字串版同號，跳過以免撞 unique index
    const clash = await col.findOne({
      _id: { $ne: doc._id },
      store: doc.store,
      number: asString,
    });
    if (clash) {
      console.warn(`  ⚠ 跳過 ${doc._id}（${doc.name}）：已有 number="${asString}"`);
      continue;
    }
    await col.updateOne({ _id: doc._id }, { $set: { number: asString } });
    console.log(`  ✓ ${doc.name || doc._id}: ${doc.number} → "${asString}"`);
    updated += 1;
  }

  console.log(updated ? `✅ 已更新 ${updated} 個場地` : '✅ 無需更新');
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
