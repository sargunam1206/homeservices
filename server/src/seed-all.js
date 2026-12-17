// Seeds sample data for every module of one company. Safe to re-run: skips if that company has categories.
// Usage: node src/seed-all.js ["Company Name"]   (default CoreCraft)
require('dotenv').config();
const mongoose = require('mongoose');
const Customer = require('./models/Customer');
const Professional = require('./models/Professional');
const Admin = require('./models/Admin');
const { Category, SubCategory, Service, ServiceArea } = require('./models/catalog');
const { Price, Booking, Enquiry, Payment, Payout, Complaint, Review, Template, Broadcast, Banner, Faq, ContentPage } = require('./models/ops');
const { nextCode } = require('./models/Counter');
const { saveSettings } = require('./lib/settings');
const { runAs, current } = require('./lib/tenant');
const setupCompany = require('./lib/setupCompany');

const pick = (a, i) => a[i % a.length];
const daysAgo = (n, h = 10) => { const d = new Date(); d.setDate(d.getDate() - n); d.setHours(h, 0, 0, 0); return d; };

const seed = async () => {
  if (await Category.countDocuments()) return console.log('Already seeded for this company.');

  // Categories, sub-categories, services
  const catDefs = [
    ['CCTV', '📹', ['Installation', 'Maintenance'], [
      ['CCTV Camera Installation', 'Installation', 'direct'], ['CCTV Maintenance Visit', 'Maintenance', 'direct'], ['Multi-camera Site Project', 'Installation', 'enquiry']]],
    ['Biometric', '🖐️', ['Attendance', 'Access Control'], [
      ['Biometric Attendance Setup', 'Attendance', 'direct'], ['Door Access Control System', 'Access Control', 'enquiry']]],
    ['Network', '🌐', ['Wi-Fi', 'Cabling'], [
      ['Wi-Fi Router Setup', 'Wi-Fi', 'direct'], ['Office Network Cabling', 'Cabling', 'enquiry']]],
    ['Electrical', '💡', ['Repairs'], [['Electrician Visit', 'Repairs', 'direct']]],
    ['Plumbing', '🚿', ['Repairs'], [['Plumber Visit', 'Repairs', 'direct']]],
  ];
  const cats = {}, svcs = [];
  let order = 1;
  for (const [name, icon, subs, services] of catDefs) {
    const c = await Category.create({ name, icon, order: order++, description: `${name} services` });
    cats[name] = c;
    const sm = {};
    for (const s of subs) sm[s] = await SubCategory.create({ category: c._id, name: s });
    for (const [sn, sub, bookingType] of services) svcs.push(await Service.create({ category: c._id, subCategory: sm[sub]._id, name: sn, bookingType, description: `${sn} by verified CoreCraft professionals` }));
  }

  // Service areas
  await ServiceArea.create([
    { city: 'Pollachi', zones: [{ name: 'Town', pincodes: ['642001', '642002'] }, { name: 'Udumalai Road', pincodes: ['642003'] }] },
    { city: 'Coimbatore', zones: [{ name: 'RS Puram', pincodes: ['641002'] }, { name: 'Gandhipuram', pincodes: ['641012'] }, { name: 'Saravanampatti', pincodes: ['641035'] }] },
    { city: 'Tiruppur', zones: [{ name: 'Avinashi Road', pincodes: ['641601'] }] },
  ]);

  // Prices (direct services only; Coimbatore costs a little more)
  const base = { 'CCTV Camera Installation': 1500, 'CCTV Maintenance Visit': 600, 'Biometric Attendance Setup': 2500, 'Wi-Fi Router Setup': 700, 'Electrician Visit': 350, 'Plumber Visit': 350 };
  for (const s of svcs.filter((x) => x.bookingType === 'direct')) {
    await Price.create({ service: s._id, city: '', basePrice: base[s.name], visitCharge: 199 });
    await Price.create({ service: s._id, city: 'Coimbatore', basePrice: Math.round(base[s.name] * 1.1), visitCharge: 249 });
  }
  const enqSvcs = svcs.filter((x) => x.bookingType === 'enquiry');
  for (const s of enqSvcs) await Price.create({ service: s._id, city: '', basePrice: 15000, visitCharge: 0, taxPercent: 18 });

  // Professionals
  const proDefs = [
    ['Murugan S', 'Pollachi', ['CCTV', 'Network'], 'active'], ['Selvam K', 'Pollachi', ['Electrical'], 'active'],
    ['Ravi Shankar', 'Coimbatore', ['CCTV', 'Biometric'], 'active'], ['Imran Khan', 'Coimbatore', ['Network'], 'active'],
    ['Saravanan P', 'Coimbatore', ['Plumbing'], 'active'], ['Kumar V', 'Tiruppur', ['Electrical', 'CCTV'], 'active'],
    ['Anand R', 'Pollachi', ['Biometric', 'Network'], 'active'], ['Gokul M', 'Coimbatore', ['CCTV'], 'pending'],
    ['Hari Prasad', 'Pollachi', ['Network'], 'pending'], ['Nagaraj T', 'Tiruppur', ['Plumbing'], 'pending'],
    ['Bala Murugan', 'Coimbatore', ['Electrical'], 'suspended'], ['Vijay A', 'Pollachi', ['CCTV'], 'rejected'],
  ];
  const pros = [];
  for (let i = 0; i < proDefs.length; i++) {
    const [name, city, skills, status] = proDefs[i];
    const ok = status === 'active' || status === 'suspended';
    const docs = [
      { docType: 'id_proof', number: `XXXX-XXXX-${1000 + i}`, status: ok ? 'approved' : status === 'rejected' ? 'rejected' : 'pending', rejectReason: status === 'rejected' ? 'ID image is blurry' : undefined },
      { docType: 'address_proof', number: `AP-${200 + i}`, status: ok ? 'approved' : 'pending' },
    ];
    pros.push(await Professional.create({
      name, city, status, documents: docs, phone: `97${String(10000000 + i * 211).padStart(8, '0')}`, email: `${name.split(' ')[0].toLowerCase()}@example.com`,
      skills: skills.map((s) => cats[s]._id), experienceYears: 2 + (i % 9), isAvailable: i % 4 !== 3,
      statusReason: status === 'suspended' ? 'Multiple customer complaints' : status === 'rejected' ? 'Documents not valid' : undefined,
    }));
  }
  const active = pros.filter((p) => p.status === 'active');

  // Customers (reuse from seed-customers if present, else create)
  let customers = await Customer.find({ status: 'active' }).limit(14);
  if (!customers.length) {
    for (let i = 0; i < 14; i++) customers.push(await Customer.create({ name: `Customer ${i + 1}`, phone: `98${String(50000000 + i).padStart(8, '0')}`, addresses: [{ label: 'Home', line1: `${i + 1} Main Rd`, city: pick(['Pollachi', 'Coimbatore', 'Tiruppur'], i), isDefault: true }] }));
  }

  // Bookings across statuses and the last 10 days
  const direct = svcs.filter((s) => s.bookingType === 'direct');
  const statuses = ['completed', 'completed', 'completed', 'completed', 'in_progress', 'assigned', 'pending', 'cancelled'];
  const bookings = [];
  for (let i = 0; i < 32; i++) {
    const c = pick(customers, i), s = pick(direct, i), status = pick(statuses, i);
    const city = c.addresses[0]?.city || 'Pollachi';
    const pro = status === 'pending' ? undefined : active.find((p) => p.city === city) || pick(active, i);
    const basePrice = base[s.name] * (city === 'Coimbatore' ? 1.1 : 1), visitCharge = city === 'Coimbatore' ? 249 : 199;
    const taxAmount = Math.round((basePrice + visitCharge) * 0.18 * 100) / 100;
    const when = status === 'pending' || status === 'assigned' ? daysAgo(-(i % 4), 11) : daysAgo(i % 10, 9 + (i % 6));
    const timeline = [{ status: 'pending', note: 'Booking created', byName: 'Customer app', at: daysAgo((i % 10) + 1) }];
    if (pro) timeline.push({ status: 'assigned', note: `Assigned to ${pro.name}`, byName: 'Auto-match' });
    if (['in_progress', 'completed'].includes(status)) timeline.push({ status: 'in_progress', byName: pro.name });
    if (status === 'completed') timeline.push({ status: 'completed', byName: pro.name });
    if (status === 'cancelled') timeline.push({ status: 'cancelled', note: 'Customer changed plans', byName: 'Customer app' });
    const paid = status === 'completed' && i % 5 !== 0;
    bookings.push(await Booking.create({
      code: await nextCode('BK'), customer: c._id, professional: pro?._id, service: s._id, city, addressText: c.addresses[0]?.line1,
      scheduledAt: when, status, timeline, basePrice, visitCharge, taxAmount, total: basePrice + visitCharge + taxAmount,
      paymentStatus: paid ? 'paid' : 'unpaid', cancelReason: status === 'cancelled' ? 'Customer changed plans' : undefined,
      customerNote: i % 3 === 0 ? 'Please call before arriving' : undefined,
    }));
  }

  // Payments: successful for paid bookings, plus some pending/failed/refunded
  for (const b of bookings) {
    if (b.paymentStatus === 'paid') {
      const refunded = b.code.endsWith('4');
      await Payment.create({ code: await nextCode('PAY'), booking: b._id, customer: b.customer, professional: b.professional, amount: b.total, commissionAmount: Math.round(b.total * 15) / 100,
        gateway: pick(['razorpay', 'upi', 'card', 'cash'], b.total), gatewayRef: `rzp_${Math.random().toString(36).slice(2, 12)}`,
        status: refunded ? 'partially_refunded' : 'success', refundAmount: refunded ? 300 : 0, refundReason: refunded ? 'Partial service issue' : undefined, refundedAt: refunded ? new Date() : undefined, paidAt: b.scheduledAt });
    } else if (b.status === 'in_progress') {
      await Payment.create({ code: await nextCode('PAY'), booking: b._id, customer: b.customer, professional: b.professional, amount: b.total, commissionAmount: Math.round(b.total * 15) / 100, status: 'pending' });
    } else if (b.status === 'completed') {
      await Payment.create({ code: await nextCode('PAY'), booking: b._id, customer: b.customer, professional: b.professional, amount: b.total, commissionAmount: 0, status: 'failed', failureReason: 'Bank declined the transaction' });
    }
  }
  await Payout.create({ professional: active[0]._id, amount: 1000, method: 'bank', reference: 'NEFT-88121', note: 'Weekly payout' });
  await Payout.create({ professional: active[2]._id, amount: 800, method: 'upi', reference: 'UPI-5531' });

  // Enquiries with quotes
  const enqDefs = [
    ['Install 8 cameras in warehouse', 'open', 0], ['Biometric door access for 3 floors', 'quoted', 2],
    ['Network cabling for new office', 'quoted', 3], ['Install 16 cameras in school', 'accepted', 2], ['Cabling for clinic', 'open', 0], ['Showroom CCTV project', 'closed', 1],
  ];
  for (let i = 0; i < enqDefs.length; i++) {
    const [title, status, nq] = enqDefs[i];
    const quotes = [];
    for (let q = 0; q < nq; q++) {
      const amount = q === 2 ? 95000 : 14000 + q * 3500;
      quotes.push({ professional: active[q + 1]._id, amount, message: 'Includes material and 1 year support', etaDays: 3 + q, customerStatus: status === 'accepted' && q === 0 ? 'approved' : 'pending', flagged: q === 2, flagReason: q === 2 ? 'Auto-flag: much higher than the usual base price (Rs 15000)' : undefined });
    }
    await Enquiry.create({ code: await nextCode('EN'), customer: pick(customers, i + 3)._id, service: pick(enqSvcs, i)._id, title, description: 'Site visit preferred before final quote.', city: pick(['Pollachi', 'Coimbatore'], i), status, quotes, closeReason: status === 'closed' ? 'Customer cancelled the project' : undefined, createdAt: daysAgo(i === 0 ? 3 : i) });
  }

  // Complaints
  const cdefs = [['Technician arrived late', 'delay', 'medium', 'open'], ['Overcharged after the visit', 'payment', 'high', 'in_progress'], ['Rude behaviour at site', 'behaviour', 'high', 'open'],
    ['Camera stopped working in 2 days', 'service_quality', 'medium', 'resolved'], ['Refund not received', 'payment', 'high', 'in_progress'], ['Wrong service booked', 'other', 'low', 'closed']];
  const admins = await Admin.find({ company: current().company });
  for (let i = 0; i < cdefs.length; i++) {
    const [subject, category, priority, status] = cdefs[i];
    const b = bookings[i * 3];
    await Complaint.create({ code: await nextCode('TK'), customer: b.customer, booking: b._id, professional: b.professional, subject, description: 'Customer raised this from the app.', category, priority, status,
      assignedTo: status === 'open' ? undefined : pick(admins, i)._id, resolution: ['resolved', 'closed'].includes(status) ? 'Visited again and fixed at no cost' : undefined,
      notes: [{ text: 'Called customer to understand the issue', internal: true, byName: 'Support Agent' }, ...(status !== 'open' ? [{ text: 'We are looking into this and will update you shortly', internal: false, byName: 'Support Agent' }] : [])] });
  }

  // Reviews
  const comments = ['Very professional and on time', 'Good work, neat finishing', 'Average service', 'Excellent, will book again', 'Delayed but fixed the issue', 'You are a scam, worst service ever!!'];
  for (const b of bookings.filter((x) => x.status === 'completed').slice(0, 10)) {
    const i = bookings.indexOf(b);
    await Review.create({ booking: b._id, customer: b.customer, professional: b.professional, rating: [5, 4, 3, 5, 4, 1][i % 6], comment: pick(comments, i), status: i % 6 === 5 ? 'hidden' : 'visible', hideReason: i % 6 === 5 ? 'Abusive language' : undefined });
  }
  for (const p of active) {
    const [r] = await Review.aggregate([{ $match: { professional: p._id, status: 'visible' } }, { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }]);
    if (r) await Professional.findByIdAndUpdate(p._id, { rating: { avg: Math.round(r.avg * 10) / 10, count: r.count } });
  }

  // Notifications, banners, FAQs, policy pages, settings
  await Template.create([
    { name: 'Booking confirmed', event: 'booking_confirmed', channel: 'push', subject: 'Booking confirmed', body: 'Hi {{name}}, your booking {{code}} is confirmed for {{date}}.' },
    { name: 'Professional assigned', event: 'booking_assigned', channel: 'sms', body: '{{professional}} will visit you on {{date}}. Booking {{code}}.' },
    { name: 'Quote received', event: 'quote_received', channel: 'email', subject: 'You have a new quote', body: 'A professional has sent a quote for {{service}}: Rs {{amount}}.' },
    { name: 'Payment failed', event: 'payment_failed', channel: 'push', body: 'Your payment for {{code}} failed. Please retry.' },
  ]);
  await Broadcast.create({ title: 'Welcome to CoreCraft', body: 'CCTV, Biometric and Network services are now live in Pollachi.', channel: 'push', audience: 'customers', city: 'Pollachi', total: 8, delivered: 8, failed: 0, sentBy: 'Super Admin' });
  await Banner.create([{ title: 'CCTV installation from Rs 1500', imageUrl: '', link: '/services/cctv', order: 1 }, { title: 'Biometric attendance setup', imageUrl: '', link: '/services/biometric', order: 2 }]);
  await Faq.create([
    { question: 'How do I book a service?', answer: 'Choose a service, pick a date and confirm. A verified professional will be assigned.', order: 1 },
    { question: 'How do quotations work?', answer: 'For project services, professionals send quotes. You approve the one you like.', order: 2 },
    { question: 'Can I cancel a booking?', answer: 'Yes, before the professional starts the job. See the cancellation policy.', order: 3 },
  ]);
  await ContentPage.create([
    { key: 'terms', title: 'Terms & Conditions', body: 'By using CoreCraft you agree to these terms...' },
    { key: 'privacy', title: 'Privacy Policy', body: 'We respect your privacy and protect your data...' },
    { key: 'cancellation_policy', title: 'Cancellation Policy', body: 'Free cancellation until the professional starts the job...' },
    { key: 'refund_policy', title: 'Refund Policy', body: 'Refunds are processed within 5-7 working days...' },
  ]);
  await saveSettings('pricing', {}); await saveSettings('matching', {}); await saveSettings('app', {});

  console.log('Seeded: categories, services, areas, prices, professionals, bookings, payments, enquiries, complaints, reviews, content.');
};

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const company = await setupCompany(process.argv[2]);
  await runAs(company._id, seed);
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
