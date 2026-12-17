import { useEffect, useState } from 'react';
import api from '../api';
import ResourcePage from '../components/ResourcePage';
import { Badge, Thumb } from '../components/ui';
import { useAuth } from '../auth/AuthContext';

const fields = [
  { name: 'name', label: 'Company name', required: true },
  { name: 'email', label: 'Support email', type: 'email' },
  { name: 'phone', label: 'Support phone' },
  { name: 'address', label: 'Address' },
  { name: 'logoUrl', label: 'Logo', type: 'file', purpose: 'logo', full: true },
  { name: 'primaryColor', label: 'Main colour', placeholder: '#14257a' },
  { name: 'accentColor', label: 'Accent colour', placeholder: '#f7941d' },
  { name: 'modules', label: 'Modules this company can use', type: 'checks', full: true, hint: 'Only these appear for the company, and its roles can only be given these. Dashboard and Users & Roles are always included.' },
  { name: 'isActive', label: 'Status', type: 'checkbox', checkLabel: 'Active (its users can sign in)' },
  { name: 'adminName', label: 'Company admin name', required: true, createOnly: true },
  { name: 'adminEmail', label: 'Company admin email', type: 'email', required: true, createOnly: true },
  { name: 'adminPassword', label: 'Company admin password', type: 'password', required: true, createOnly: true, hint: 'At least 6 characters' },
];

const columns = [
  { label: 'Company', render: (c) => <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Thumb src={c.logoUrl} /><b>{c.name}</b></span> },
  { label: 'Contact', render: (c) => <>{c.email || '-'}<span className="sub">{c.phone}</span></> },
  { label: 'Status', render: (c) => <Badge color={c.isActive ? 'green' : 'red'}>{c.isActive ? 'Active' : 'Inactive'}</Badge> },
];

export default function Companies() {
  const { loadCompanies } = useAuth();
  const [catalog, setCatalog] = useState([]); // every module that exists, from the server
  useEffect(() => { api.get('/modules').then((r) => setCatalog(r.data)); }, []);
  const choosable = catalog.filter((m) => !m.always);
  const withModules = fields.map((f) => (f.name === 'modules' ? { ...f, options: choosable.map((m) => [m.key, m.label]) } : f));
  if (!catalog.length) return null;
  return (
    <ResourcePage module="companies" endpoint="/companies" label="Company" searchPlaceholder="Search companies…"
      columns={[...columns, { label: 'Modules', render: (c) => `${c.modules.filter((m) => !catalog.find((x) => x.key === m)?.always).length} of ${choosable.length}` }]}
      fields={withModules} defaults={{ isActive: true, primaryColor: '#14257a', accentColor: '#f7941d', modules: catalog.map((m) => m.key) }} onChange={loadCompanies} />
  );
}
