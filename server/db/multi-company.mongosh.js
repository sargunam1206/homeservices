// Upgrades the DATABASE ONLY to multi-company, using mongosh (no Node packages needed).
// Same result as "npm run migrate". Safe to run again.
//
// 1. Back up first:  mongodump --uri "mongodb://USER@127.0.0.1:27017/DBNAME?authSource=DBNAME" --out ~/db-backup
// 2. Run:            mongosh -u USER -p --authenticationDatabase DBNAME DBNAME multi-company.mongosh.js
//
// Stop the old server first and start the new code afterwards: old code cannot work with this database.

const COMPANY_NAME = 'CoreCraft'; // owner of all existing data

const COLLECTIONS = ['customers', 'professionals', 'categories', 'subcategories', 'services', 'serviceareas',
  'prices', 'bookings', 'enquiries', 'payments', 'payouts', 'complaints', 'reviews', 'templates', 'broadcasts',
  'banners', 'faqs', 'contentpages', 'settings', 'auditlogs'];

// the company
let company = db.companies.find().sort({ createdAt: 1 }).limit(1).toArray()[0];
if (!company) {
  db.companies.insertOne({ name: COMPANY_NAME, logoUrl: '/logo.png', primaryColor: '#14257a', accentColor: '#f7941d', isActive: true, createdAt: new Date(), updatedAt: new Date() });
  company = db.companies.findOne({ name: COMPANY_NAME });
}
db.companies.createIndex({ name: 1 }, { unique: true });
const id = company._id;
print('Company: ' + company.name);

// give every record a company, and make unique values unique per company
const existing = db.getCollectionNames();
for (const name of COLLECTIONS) {
  const col = db.getCollection(name);
  const changed = col.updateMany({ company: { $exists: false } }, { $set: { company: id } }).modifiedCount;
  if (existing.includes(name)) {
    for (const index of col.getIndexes()) {
      if (index.unique && !index.key.company) {
        col.dropIndex(index.name);
        col.createIndex({ company: 1, ...index.key }, { unique: true });
      }
    }
  }
  col.createIndex({ company: 1 });
  print('  ' + name + ': ' + changed + ' records assigned');
}

// booking / enquiry / payment / ticket numbering: "BK" -> "<companyId>:BK"
for (const c of db.counters.find().toArray()) {
  if (String(c._id).includes(':')) continue;
  db.counters.updateOne({ _id: id.toString() + ':' + c._id }, { $max: { seq: c.seq } }, { upsert: true });
  db.counters.deleteOne({ _id: c._id });
}

// exactly one super admin (no company); everyone else belongs to the company
const supers = db.admins.find({ role: 'super_admin' }).sort({ createdAt: 1 }).toArray();
for (const extra of supers.slice(1)) db.admins.updateOne({ _id: extra._id }, { $set: { role: 'company_admin', company: id } });
db.admins.updateMany({ role: { $ne: 'super_admin' }, company: { $exists: false } }, { $set: { company: id } });
if (supers.length) db.admins.updateOne({ _id: supers[0]._id }, { $unset: { company: '' } });
else print('WARNING: there is no super admin. Run "npm run seed" from the server folder.');
db.admins.createIndex({ company: 1 });
db.admins.createIndex({ role: 1 }, { unique: true, partialFilterExpression: { role: 'super_admin' } });

// roles: each company gets its starting roles once (it can then edit, add and remove roles in the admin panel)
// (companies.modules is left unset, which means the company has every module; the super admin can limit it later)
const ALL = ['view', 'create', 'edit', 'delete'], V = ['view'];
const STARTING_ROLES = [
  { key: 'operations', name: 'Operations', description: 'Runs bookings, people, catalog and app content day to day',
    permissions: { dashboard: V, customers: ALL, professionals: ALL, categories: ALL, serviceAreas: ALL, pricing: ALL, bookings: ALL, quotations: ALL, payments: V, complaints: V, reports: V, matching: ALL, reviews: ALL, notifications: ALL, content: ALL } },
  { key: 'finance', name: 'Finance', description: 'Payments, payouts and pricing',
    permissions: { dashboard: V, customers: V, professionals: V, categories: V, serviceAreas: V, pricing: ALL, bookings: V, quotations: V, payments: ALL, complaints: V, reports: V } },
  { key: 'support', name: 'Support', description: 'Helps customers: complaints, bookings and reviews',
    permissions: { dashboard: V, customers: ['view', 'edit'], professionals: V, categories: V, serviceAreas: V, bookings: ['view', 'edit'], quotations: V, payments: V, complaints: ALL, reviews: ['view', 'edit'], notifications: ['view', 'create'], content: V, matching: V, reports: V } },
];
db.roles.createIndex({ company: 1, key: 1 }, { unique: true });
for (const c of db.companies.find().toArray()) {
  if (db.roles.countDocuments({ company: c._id }) === 0) {
    db.roles.insertMany(STARTING_ROLES.map((r) => ({ ...r, company: c._id, createdAt: new Date(), updatedAt: new Date() })));
    print('  roles created for ' + c.name);
  }
}

print('Done.');
