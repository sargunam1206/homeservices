require('dotenv').config();
const mongoose = require('mongoose');
const Admin = require('./models/Admin');

const users = [
  { name: 'Super Admin', email: 'admin@corecraft.com', password: 'Admin@123', role: 'super_admin' },
  { name: 'Ops Manager', email: 'ops@corecraft.com', password: 'Admin@123', role: 'operations' },
  { name: 'Finance Lead', email: 'finance@corecraft.com', password: 'Admin@123', role: 'finance' },
  { name: 'Support Agent', email: 'support@corecraft.com', password: 'Admin@123', role: 'support' },
];

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  for (const u of users) {
    if (!(await Admin.findOne({ email: u.email }))) {
      await Admin.create(u);
      console.log('Created', u.email);
    }
  }
  await mongoose.disconnect();
})();
