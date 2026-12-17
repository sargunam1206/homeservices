const express = require('express');
const router = express.Router();
const files = require('../controllers/fileController');
const { protect, authorize, needCompany } = require('../middleware/auth');
const companies = require('../controllers/companyController');
const auth = require('../controllers/authController');
const admins = require('../controllers/adminController');
const roles = require('../controllers/roleController');
const customerStatus = require('../controllers/customerController');
const cat = require('../controllers/catalogController');
const pros = require('../controllers/professionalController');
const bookings = require('../controllers/bookingController');
const enq = require('../controllers/enquiryController');
const pay = require('../controllers/paymentController');
const cmp = require('../controllers/complaintController');
const misc = require('../controllers/miscController');
const rep = require('../controllers/reportController');

// Wrap async handlers so errors reach the error middleware
const w = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const guard = (module, action) => [protect, authorize(module, action), ...(module === 'companies' ? [] : [needCompany])];

// Standard REST routes for a CRUD controller
function mount(path, module, c) {
  router.get(path, ...guard(module, 'view'), w(c.list));
  router.get(`${path}/:id`, ...guard(module, 'view'), w(c.get));
  router.post(path, ...guard(module, 'create'), w(c.create));
  router.put(`${path}/:id`, ...guard(module, 'edit'), w(c.update));
  router.delete(`${path}/:id`, ...guard(module, 'delete'), w(c.remove));
}

router.get('/health', (req, res) => res.json({ ok: true }));

// Uploaded files (the body is the file itself)
router.post('/files', express.raw({ type: () => true, limit: '5mb' }), protect, w(files.upload));
router.get('/files/:id', w(files.servePublic), protect, w(files.servePrivate));

// Auth
router.post('/auth/login', w(auth.login));
router.get('/auth/me', protect, auth.me);
router.put('/auth/profile', protect, w(auth.updateProfile));
router.post('/auth/change-password', protect, w(auth.changePassword));

// Admin users, roles, audit log
router.get('/admins', ...guard('admins', 'view'), w(admins.list));
router.post('/admins', ...guard('admins', 'create'), w(admins.create));
router.put('/admins/:id', ...guard('admins', 'edit'), w(admins.update));
router.delete('/admins/:id', ...guard('admins', 'delete'), w(admins.remove));
router.get('/roles', ...guard('admins', 'view'), w(roles.list));
router.post('/roles', protect, needCompany, roles.ownerOnly, w(roles.create));
router.put('/roles/:key', protect, needCompany, roles.ownerOnly, w(roles.update));
router.delete('/roles/:key', protect, needCompany, roles.ownerOnly, w(roles.remove));
router.get('/modules', ...guard('companies', 'view'), roles.catalog);
router.get('/audit-logs', ...guard('admins', 'view'), w(admins.auditLogs));

// Shared helpers
router.get('/lookup/:name', protect, w(misc.lookup));
router.get('/settings/:group', protect, w(misc.settings.get));
router.put('/settings/:group', protect, needCompany, w(misc.settings.put));

// Companies (super admin only)
mount('/companies', 'companies', companies);

// Dashboard and reports
router.get('/dashboard', ...guard('dashboard', 'view'), w(rep.dashboard));
router.get('/reports/:type', ...guard('reports', 'view'), w(rep.report));

// Customers
router.patch('/customers/:id/status', ...guard('customers', 'edit'), w(customerStatus.setStatus));
router.get('/customers/:id', ...guard('customers', 'view'), w(customerStatus.get));
mount('/customers', 'customers', cat.customers);

// Professionals
router.get('/professionals/:id/profile', ...guard('professionals', 'view'), w(pros.profile));
router.patch('/professionals/:id/status', ...guard('professionals', 'edit'), w(pros.setStatus));
router.post('/professionals/:id/documents', ...guard('professionals', 'edit'), w(pros.addDocument));
router.patch('/professionals/:id/documents/:docId', ...guard('professionals', 'edit'), w(pros.reviewDocument));
router.delete('/professionals/:id/documents/:docId', ...guard('professionals', 'edit'), w(pros.removeDocument));
mount('/professionals', 'professionals', pros);

// Catalog
mount('/categories', 'categories', cat.categories);
mount('/sub-categories', 'categories', cat.subCategories);
mount('/services', 'categories', cat.services);
mount('/service-areas', 'serviceAreas', cat.areas);

// Pricing
mount('/prices', 'pricing', misc.prices);

// Bookings
router.post('/bookings/:id/assign', ...guard('bookings', 'edit'), w(bookings.assign));
router.post('/bookings/:id/status', ...guard('bookings', 'edit'), w(bookings.setStatus));
mount('/bookings', 'bookings', bookings);

// Enquiries and quotes
router.post('/enquiries/:id/quotes', ...guard('quotations', 'edit'), w(enq.addQuote));
router.patch('/enquiries/:id/quotes/:quoteId', ...guard('quotations', 'edit'), w(enq.updateQuote));
router.delete('/enquiries/:id/quotes/:quoteId', ...guard('quotations', 'edit'), w(enq.removeQuote));
router.post('/enquiries/:id/status', ...guard('quotations', 'edit'), w(enq.setStatus));
mount('/enquiries', 'quotations', enq);

// Payments, ledger and payouts
router.get('/payments/summary', ...guard('payments', 'view'), w(pay.summary));
router.get('/payments/ledger', ...guard('payments', 'view'), w(pay.ledger));
router.post('/payments/:id/refund', ...guard('payments', 'edit'), w(pay.refund));
mount('/payouts', 'payments', pay.payouts);
mount('/payments', 'payments', pay);

// Complaints
router.post('/complaints/:id/notes', ...guard('complaints', 'edit'), w(cmp.addNote));
router.delete('/complaints/:id/notes/:noteId', ...guard('complaints', 'edit'), w(cmp.removeNote));
mount('/complaints', 'complaints', cmp);

// Reviews, notifications, content
mount('/reviews', 'reviews', misc.reviews);
mount('/templates', 'notifications', misc.templates);
mount('/broadcasts', 'notifications', misc.broadcasts);
mount('/banners', 'content', misc.banners);
mount('/faqs', 'content', misc.faqs);
mount('/pages', 'content', misc.pages);

module.exports = router;
