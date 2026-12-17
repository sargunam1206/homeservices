import { useState } from 'react';
import ResourcePage from '../components/ResourcePage';
import { Tabs, Badge, StatusBadge, Thumb } from '../components/ui';

const active = (r) => <Badge color={r.isActive ? 'green' : 'red'}>{r.isActive ? 'Active' : 'Inactive'}</Badge>;
const activeFilter = { name: 'isActive', label: 'All', options: [['true', 'Active'], ['false', 'Inactive']] };
const iconCell = (r) => <>{r.image ? <Thumb src={r.image} /> : <span style={{ marginRight: 8, fontSize: 18 }}>{r.icon}</span>}<b>{r.name}</b></>;

const catFields = [
  { name: 'name', label: 'Name', type: 'text', required: true },
  { name: 'icon', label: 'Icon (emoji)', type: 'text', placeholder: '📹' },
  { name: 'image', label: 'Image', type: 'file', purpose: 'image', full: true },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'order', label: 'Display order', type: 'number' },
  { name: 'isActive', label: 'Status', type: 'checkbox', checkLabel: 'Active (visible in app)' },
];
const subFields = [
  { name: 'category', label: 'Category', type: 'lookup', lookup: 'categories', required: true },
  { name: 'name', label: 'Name', type: 'text', required: true },
  { name: 'icon', label: 'Icon (emoji)', type: 'text' },
  { name: 'image', label: 'Image', type: 'file', purpose: 'image' },
  { name: 'order', label: 'Display order', type: 'number' },
  { name: 'isActive', label: 'Status', type: 'checkbox', checkLabel: 'Active' },
];
const svcFields = [
  { name: 'category', label: 'Category', type: 'lookup', lookup: 'categories', required: true },
  { name: 'subCategory', label: 'Sub-category', type: 'lookup', lookup: 'subcategories', lookupParams: (f) => ({ category: f.category || undefined }), hint: 'Optional. Must belong to the category' },
  { name: 'name', label: 'Service name', type: 'text', required: true, full: true },
  { name: 'bookingType', label: 'Service type', type: 'select', options: [['direct', 'Direct booking (fixed price)'], ['enquiry', 'Enquiry / quotation']] },
  { name: 'isActive', label: 'Status', type: 'checkbox', checkLabel: 'Active' },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'icon', label: 'Icon (emoji)', type: 'text' },
  { name: 'image', label: 'Image', type: 'file', purpose: 'image' },
];

export default function Categories() {
  const [tab, setTab] = useState('cat');
  return (
    <>
      <Tabs value={tab} onChange={setTab} tabs={[['cat', 'Categories'], ['sub', 'Sub-categories'], ['svc', 'Services']]} />
      {tab === 'cat' && (
        <ResourcePage key="cat" module="categories" endpoint="/categories" label="Category" fields={catFields} defaults={{ isActive: true, order: 0 }} filters={[activeFilter]}
          columns={[{ label: 'Category', render: iconCell }, { label: 'Description', render: (r) => r.description || '-' }, { label: 'Order', render: (r) => r.order }, { label: 'Status', render: active }]} />
      )}
      {tab === 'sub' && (
        <ResourcePage key="sub" module="categories" endpoint="/sub-categories" label="Sub-category" fields={subFields} defaults={{ isActive: true, order: 0 }}
          filters={[{ name: 'category', label: 'All categories', lookup: 'categories' }, activeFilter]}
          columns={[{ label: 'Sub-category', render: iconCell }, { label: 'Category', render: (r) => r.category?.name }, { label: 'Order', render: (r) => r.order }, { label: 'Status', render: active }]} />
      )}
      {tab === 'svc' && (
        <ResourcePage key="svc" module="categories" endpoint="/services" label="Service" fields={svcFields} defaults={{ isActive: true, bookingType: 'direct' }}
          filters={[{ name: 'category', label: 'All categories', lookup: 'categories' }, { name: 'bookingType', label: 'All types', options: [['direct', 'Direct booking'], ['enquiry', 'Enquiry / quote']] }, activeFilter]}
          columns={[
            { label: 'Service', render: iconCell },
            { label: 'Category', render: (r) => <>{r.category?.name}<span className="sub">{r.subCategory?.name}</span></> },
            { label: 'Type', render: (r) => (r.bookingType === 'direct' ? <Badge color="green">Direct booking</Badge> : <Badge color="orange">Enquiry / quote</Badge>) },
            { label: 'Status', render: active },
          ]} />
      )}
    </>
  );
}
