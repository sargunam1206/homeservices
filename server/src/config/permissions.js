// Module keys used for permission checks. Actions: view, create, edit, delete
const MODULES = [
  'dashboard', 'customers', 'professionals', 'categories', 'serviceAreas',
  'pricing', 'bookings', 'quotations', 'payments', 'complaints', 'reports',
  'matching', 'reviews', 'notifications', 'content', 'admins',
];

const ALL = ['view', 'create', 'edit', 'delete'];
const V = ['view'];
const all = () => Object.fromEntries(MODULES.map((m) => [m, [...ALL]]));

// Default permissions per role (super_admin = everything)
const ROLE_PERMISSIONS = {
  super_admin: all(),
  operations: {
    dashboard: V, customers: ALL, professionals: ALL, categories: ALL, serviceAreas: ALL,
    pricing: ALL, bookings: ALL, quotations: ALL, payments: V, complaints: V,
    reports: V, matching: ALL, reviews: ALL, notifications: ALL, content: ALL,
  },
  finance: {
    dashboard: V, customers: V, professionals: V, categories: V, serviceAreas: V,
    pricing: ALL, bookings: V, quotations: V, payments: ALL, complaints: V, reports: V,
  },
  support: {
    dashboard: V, customers: ['view', 'edit'], professionals: V, categories: V, serviceAreas: V,
    bookings: ['view', 'edit'], quotations: V, payments: V, complaints: ALL,
    reviews: ['view', 'edit'], notifications: ['view', 'create'], content: V, matching: V, reports: V,
  },
};

module.exports = { MODULES, ROLE_PERMISSIONS };
