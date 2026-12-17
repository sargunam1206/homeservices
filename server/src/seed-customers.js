require('dotenv').config();
const mongoose = require('mongoose');
const Customer = require('./models/Customer');
const { runAs } = require('./lib/tenant');
const setupCompany = require('./lib/setupCompany');

const names = ['Arun Kumar', 'Priya Nair', 'Karthik R', 'Divya S', 'Mohamed Ali', 'Lakshmi P', 'Suresh B', 'Anitha M',
  'Vignesh T', 'Meena K', 'Rajesh G', 'Kavya L', 'Dinesh V', 'Swathi R', 'Balaji N', 'Nithya A', 'Harish C',
  'Pooja D', 'Gopal S', 'Revathi J', 'Manoj K', 'Sangeetha V', 'Prakash M', 'Deepa H', 'Ramesh P'];
const places = [
  ['Pollachi', '642001', 'Mahalingapuram'], ['Pollachi', '642002', 'Udumalai Road'],
  ['Coimbatore', '641001', 'RS Puram'], ['Coimbatore', '641012', 'Gandhipuram'],
  ['Coimbatore', '641035', 'Saravanampatti'], ['Tiruppur', '641601', 'Avinashi Road'],
];

const seed = async () => {
  let n = 0;
  for (let i = 0; i < names.length; i++) {
    const phone = `98${String(40000000 + i * 137).padStart(8, '0')}`;
    if (await Customer.findOne({ phone })) continue;
    const [city, pincode, area] = places[i % places.length];
    const [c2, p2, a2] = places[(i + 2) % places.length];
    const addresses = [{ label: 'Home', line1: `${10 + i}, Main Street`, area, city, pincode, isDefault: true }];
    if (i % 3 === 0) addresses.push({ label: 'Work', line1: `${5 + i}, Tech Park`, area: a2, city: c2, pincode: p2 });
    await Customer.create({
      name: names[i], phone,
      email: `${names[i].split(' ')[0].toLowerCase()}${i}@example.com`,
      addresses,
      status: i % 9 === 8 ? 'blocked' : 'active',
      blockReason: i % 9 === 8 ? 'Repeated fake bookings' : undefined,
      blockedAt: i % 9 === 8 ? new Date() : undefined,
    });
    n++;
  }
  console.log('Customers created:', n);
};

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const company = await setupCompany(process.argv[2]);
  await runAs(company._id, seed);
  await mongoose.disconnect();
})();
