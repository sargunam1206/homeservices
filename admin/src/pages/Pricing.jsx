import { useState } from 'react';
import ResourcePage from '../components/ResourcePage';
import SettingsForm from '../components/SettingsForm';
import { Tabs, Badge, money } from '../components/ui';

const fields = [
  { name: 'service', label: 'Service', type: 'lookup', lookup: 'services', required: true, full: true },
  { name: 'city', label: 'City', type: 'lookup', lookup: 'cities', placeholder: 'All cities', hint: 'Leave empty for the default price' },
  { name: 'zone', label: 'Zone (optional)', type: 'text', showIf: (f) => !!f.city, hint: 'Matches the zone name in Service Areas' },
  { name: 'basePrice', label: 'Base price (₹)', type: 'number', required: true },
  { name: 'visitCharge', label: 'Visit / inspection charge (₹)', type: 'number' },
  { name: 'taxPercent', label: 'Tax % (GST)', type: 'number', hint: 'Empty = default tax from Settings' },
  { name: 'isActive', label: 'Status', type: 'checkbox', checkLabel: 'Active' },
];

export default function Pricing() {
  const [tab, setTab] = useState('prices');
  return (
    <>
      <Tabs value={tab} onChange={setTab} tabs={[['prices', 'Service prices'], ['settings', 'Commission & tax']]} />
      {tab === 'prices' && (
        <ResourcePage
          module="pricing" endpoint="/prices" label="Price" searchable={false} fields={fields} defaults={{ isActive: true, visitCharge: 0 }}
          filters={[{ name: 'service', label: 'All services', lookup: 'services' }, { name: 'city', label: 'All cities', lookup: 'cities' }, { name: 'isActive', label: 'All', options: [['true', 'Active'], ['false', 'Inactive']] }]}
          columns={[
            { label: 'Service', render: (r) => <><b>{r.service?.name}</b><span className="sub">{r.service?.category?.name}</span></> },
            { label: 'Applies to', render: (r) => (r.city ? `${r.city}${r.zone ? ' / ' + r.zone : ''}` : <Badge>All cities</Badge>) },
            { label: 'Base', render: (r) => money(r.basePrice) },
            { label: 'Visit charge', render: (r) => money(r.visitCharge) },
            { label: 'Tax', render: (r) => (r.taxPercent != null ? `${r.taxPercent}%` : <span className="muted">default</span>) },
            { label: 'Status', render: (r) => <Badge color={r.isActive ? 'green' : 'red'}>{r.isActive ? 'Active' : 'Inactive'}</Badge> },
          ]}
        />
      )}
      {tab === 'settings' && (
        <SettingsForm group="pricing" module="pricing" title="Platform commission and tax"
          note="Commission is applied to every new payment. Default tax and visit charge are used when a service price does not set its own."
          fields={[
            { name: 'commissionPercent', label: 'Platform commission (%)', type: 'number', hint: 'Taken from each successful payment' },
            { name: 'defaultTaxPercent', label: 'Default tax (%)', type: 'number' },
            { name: 'defaultVisitCharge', label: 'Default visit charge (₹)', type: 'number' },
          ]} />
      )}
    </>
  );
}
