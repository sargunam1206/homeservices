// Moves a single-company database to multi-company: all existing data goes to the first company.
// Safe to run again. Usage: npm run migrate            (company name "CoreCraft")
//                           npm run migrate -- "Name"
// Take a backup first: node src/export-json.js
require('dotenv').config();
const mongoose = require('mongoose');
mongoose.set('autoIndex', false); // indexes are rebuilt at the end, after the data is updated

const Company = require('./models/Company');
const Admin = require('./models/Admin');
require('./models/Counter');
require('./models/Customer');
require('./models/Professional');
require('./models/catalog');
require('./models/ops');
require('./models/AuditLog');
require('./models/Role');
const { ensureRoles } = require('./lib/access');
const { GROUPS } = require('./lib/settings');

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const db = mongoose.connection.db;
  let company = await Company.findOne().sort('createdAt');
  if (!company) company = await Company.create({ name: process.argv[2] || 'CoreCraft', logoUrl: '/logo.png', primaryColor: '#14257a', accentColor: '#f7941d' });
  console.log(`Company: ${company.name}`);

  const tenantModels = Object.values(mongoose.models).filter((m) => m.schema.path('company') && m !== Admin);
  for (const M of tenantModels) {
    const r = await M.collection.updateMany({ company: { $exists: false } }, { $set: { company: company._id } });
    if (r.modifiedCount) console.log(`  ${M.collection.name}: ${r.modifiedCount} records assigned`);
  }

  // code counters: "BK" -> "<company>:BK"
  const counters = db.collection('counters');
  for (const c of await counters.find().toArray()) {
    if (String(c._id).includes(':')) continue;
    await counters.updateOne({ _id: `${company._id}:${c._id}` }, { $max: { seq: c.seq } }, { upsert: true });
    await counters.deleteOne({ _id: c._id });
  }

  // one super admin; every other user belongs to a company
  const supers = await Admin.find({ role: 'super_admin' }).sort('createdAt');
  for (const extra of supers.slice(1)) {
    await Admin.collection.updateOne({ _id: extra._id }, { $set: { role: 'company_admin', company: company._id } });
    console.log(`  ${extra.email} is now company_admin (only one super admin is allowed)`);
  }
  await Admin.collection.updateMany({ role: { $ne: 'super_admin' }, company: { $exists: false } }, { $set: { company: company._id } });
  if (supers[0]) await Admin.collection.updateOne({ _id: supers[0]._id }, { $unset: { company: '' } });
  else console.warn('  WARNING: there is no super admin. Run: npm run seed');

  // keep the existing company's support contacts, which used to be built-in defaults
  await db.collection('settings').updateOne(
    { company: company._id, key: 'app' },
    { $setOnInsert: { value: { ...GROUPS.app.defaults, supportPhone: company.phone || '', supportEmail: company.email || '' } } },
    { upsert: true }
  );

  // replace the old "unique across everything" indexes with "unique within a company"
  await ensureRoles(); // starting roles (Operations, Finance, Support) for each company
  for (const M of [Company, ...Object.values(mongoose.models).filter((m) => m !== Company)]) await M.syncIndexes();
  console.log('Done. Data is now separated by company.');
  await mongoose.disconnect();
})().catch((e) => { console.error('Migration failed:', e.message); process.exit(1); });
