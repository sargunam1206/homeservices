// Loads corecraft-data.json into the database in MONGO_URI (run this ON the server).
// Usage: node src/import-json.js            -> skips collections that already have data
//        node src/import-json.js --replace  -> drops and reloads existing collections
require('dotenv').config();
const fs = require('fs');
const { MongoClient, BSON } = require('mongodb');

const replace = process.argv.includes('--replace');
const uri = process.env.MONGO_URI;
const dbName = new URL(uri).pathname.replace('/', '') || 'corecraft';

(async () => {
  const data = BSON.EJSON.parse(fs.readFileSync('corecraft-data.json', 'utf8'), { relaxed: false });
  const c = await MongoClient.connect(uri, { serverSelectionTimeoutMS: 15000 });
  const db = c.db(dbName);
  console.log(`Importing into database "${db.databaseName}"\n`);
  const existing = new Set((await db.listCollections().toArray()).map((x) => x.name));
  for (const [name, { docs, indexes }] of Object.entries(data)) {
    if (existing.has(name)) {
      const n = await db.collection(name).countDocuments();
      if (n > 0 && !replace) { console.log(`SKIP  ${name.padEnd(16)} already has ${n} documents (use --replace)`); continue; }
      await db.collection(name).drop();
    }
    if (docs.length) await db.collection(name).insertMany(docs); else await db.createCollection(name);
    for (const { key, name: iname, ...opts } of indexes) await db.collection(name).createIndex(key, { name: iname, ...opts });
    console.log(`OK    ${name.padEnd(16)} ${String(docs.length).padStart(4)} documents, ${indexes.length} indexes`);
  }
  await c.close();
})().catch((e) => { console.error('Failed:', e.message); process.exit(1); });
