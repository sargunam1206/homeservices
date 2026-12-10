import ResourcePage from '../components/ResourcePage';
import { Badge } from '../components/ui';

const fields = [
  { name: 'city', label: 'City', type: 'text', required: true },
  { name: 'state', label: 'State', type: 'text' },
  {
    name: 'zones', label: 'Zones and pincodes', type: 'repeater', addLabel: 'Add zone',
    fields: [{ name: 'name', label: 'Zone name', flex: 1 }, { name: 'pincodes', label: 'Pincodes (comma separated)', type: 'tags', flex: 1.5 }],
  },
  { name: 'isActive', label: 'Status', type: 'checkbox', checkLabel: 'We serve this city' },
];

export default function ServiceAreas() {
  return (
    <ResourcePage
      module="serviceAreas" endpoint="/service-areas" label="Service Area" searchPlaceholder="Search city, zone or pincode…"
      fields={fields} defaults={{ state: 'Tamil Nadu', isActive: true, zones: [] }}
      filters={[{ name: 'isActive', label: 'All', options: [['true', 'Active'], ['false', 'Inactive']] }]}
      columns={[
        { label: 'City', render: (r) => <><b>{r.city}</b><span className="sub">{r.state}</span></> },
        { label: 'Zones', render: (r) => r.zones.map((z) => <div key={z._id}>{z.name} <span className="muted">({z.pincodes.join(', ') || 'no pincodes'})</span></div>) },
        { label: 'Status', render: (r) => <Badge color={r.isActive ? 'green' : 'red'}>{r.isActive ? 'Active' : 'Inactive'}</Badge> },
      ]}
    />
  );
}
