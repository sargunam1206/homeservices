require('dotenv').config();
const mongoose = require('mongoose');
const Admin = require('./models/Admin');
const setupCompany = require('./lib/setupCompany');

const users = [
  { name: 'Super Admin', email: 'admin@corecraft.com', password: 'Admin@123', role: 'super_admin' },
  { name: 'Ops Manager', email: 'ops@corecraft.com', password: 'Admin@123', role: 'operations' },
  { name: 'Finance Lead', email: 'finance@corecraft.com', password: 'Admin@123', role: 'finance' },
  { name: 'Support Agent', email: 'support@corecraft.com', password: 'Admin@123', role: 'support' },
];

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const company = await setupCompany(process.argv[2]);
  for (const u of users) {
    if (u.role === 'super_admin' && (await Admin.exists({ role: 'super_admin' }))) continue;
    if (u.role !== 'super_admin') u.company = company._id;
    if (!(await Admin.findOne({ email: u.email }))) {
      await Admin.create(u);
      console.log('Created', u.email);
    }
  }
  await mongoose.disconnect();
})();
