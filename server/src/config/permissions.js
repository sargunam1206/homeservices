// What the platform can do. Which of this a company gets, and what each role may do, is stored in the
// database (Company.modules and the Role collection), so nothing here decides who can do what.
const ACTIONS = ['view', 'create', 'edit', 'delete'];

// group is only used to arrange screens; platform = for the super admin only; always = cannot be switched off
const MODULE_CATALOG = [
  { key: 'dashboard', label: 'Dashboard', group: 'Overview', always: true },
  { key: 'reports', label: 'Reports', group: 'Overview' },
  { key: 'companies', label: 'Companies', group: 'Platform', platform: true },
  { key: 'customers', label: 'Customers', group: 'People' },
  { key: 'professionals', label: 'Professionals', group: 'People' },
  { key: 'admins', label: 'Users, Roles & Audit Log', group: 'People', always: true },
  { key: 'categories', label: 'Service Categories', group: 'Catalog' },
  { key: 'serviceAreas', label: 'Service Areas', group: 'Catalog' },
  { key: 'pricing', label: 'Pricing', group: 'Catalog' },
  { key: 'bookings', label: 'Bookings', group: 'Operations' },
  { key: 'quotations', label: 'Enquiries & Quotes', group: 'Operations' },
  { key: 'payments', label: 'Payments', group: 'Operations' },
  { key: 'complaints', label: 'Complaints', group: 'Operations' },
  { key: 'reviews', label: 'Reviews', group: 'Operations' },
  { key: 'matching', label: 'Matching Rules', group: 'Settings' },
  { key: 'notifications', label: 'Notifications', group: 'Settings' },
  { key: 'content', label: 'App Content', group: 'Settings' },
];

const MODULES = MODULE_CATALOG.map((m) => m.key);
const PLATFORM = MODULE_CATALOG.filter((m) => m.platform).map((m) => m.key);
const ALWAYS_ON = MODULE_CATALOG.filter((m) => m.always).map((m) => m.key);
// modules a company can be given
const COMPANY_MODULES = MODULES.filter((m) => !PLATFORM.includes(m));

const ALL = ACTIONS;
const V = ['view'];

// Starting roles copied into every new company. After that the company edits, adds and removes roles itself.
const DEFAULT_ROLES = [
  {
    key: 'operations', name: 'Operations', description: 'Runs bookings, people, catalog and app content day to day',
    permissions: {
      dashboard: V, customers: ALL, professionals: ALL, categories: ALL, serviceAreas: ALL,
      pricing: ALL, bookings: ALL, quotations: ALL, payments: V, complaints: V,
      reports: V, matching: ALL, reviews: ALL, notifications: ALL, content: ALL,
    },
  },
  {
    key: 'finance', name: 'Finance', description: 'Payments, payouts and pricing',
    permissions: {
      dashboard: V, customers: V, professionals: V, categories: V, serviceAreas: V,
      pricing: ALL, bookings: V, quotations: V, payments: ALL, complaints: V, reports: V,
    },
  },
  {
    key: 'support', name: 'Support', description: 'Helps customers: complaints, bookings and reviews',
    permissions: {
      dashboard: V, customers: ['view', 'edit'], professionals: V, categories: V, serviceAreas: V,
      bookings: ['view', 'edit'], quotations: V, payments: V, complaints: ALL,
      reviews: ['view', 'edit'], notifications: ['view', 'create'], content: V, matching: V, reports: V,
    },
  },
];

module.exports = { ACTIONS, MODULE_CATALOG, MODULES, PLATFORM, ALWAYS_ON, COMPANY_MODULES, DEFAULT_ROLES };
