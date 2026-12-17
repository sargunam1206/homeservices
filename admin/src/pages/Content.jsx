import { useState } from 'react';
import ResourcePage from '../components/ResourcePage';
import SettingsForm from '../components/SettingsForm';
import { Tabs, Badge, Thumb } from '../components/ui';

const act = (r) => <Badge color={r.isActive ? 'green' : 'red'}>{r.isActive ? 'Active' : 'Inactive'}</Badge>;
const actFilter = { name: 'isActive', label: 'All', options: [['true', 'Active'], ['false', 'Inactive']] };

const PAGE_KEYS = [['terms', 'Terms & Conditions'], ['privacy', 'Privacy Policy'], ['cancellation_policy', 'Cancellation Policy'], ['refund_policy', 'Refund Policy'], ['about', 'About us']];

export default function Content() {
  const [tab, setTab] = useState('banners');
  return (
    <>
      <Tabs value={tab} onChange={setTab} tabs={[['banners', 'Banners'], ['faqs', 'FAQs'], ['pages', 'Policies & pages'], ['app', 'Support & app version']]} />
      {tab === 'banners' && (
        <ResourcePage module="content" endpoint="/banners" label="Banner" searchPlaceholder="Search banners…" filters={[actFilter]} defaults={{ isActive: true, order: 0 }}
          fields={[
            { name: 'title', label: 'Title', type: 'text', required: true, full: true },
            { name: 'imageUrl', label: 'Banner image', type: 'file', purpose: 'image', full: true },
            { name: 'link', label: 'Link / screen', type: 'text' },
            { name: 'order', label: 'Display order', type: 'number' },
            { name: 'isActive', label: 'Status', type: 'checkbox', checkLabel: 'Show in app' },
          ]}
          columns={[{ label: 'Banner', render: (b) => <><Thumb src={b.imageUrl} size={40} /><b>{b.title}</b></> }, { label: 'Link', render: (b) => b.link || '-' }, { label: 'Order', render: (b) => b.order }, { label: 'Status', render: act }]} />
      )}
      {tab === 'faqs' && (
        <ResourcePage module="content" endpoint="/faqs" label="FAQ" searchPlaceholder="Search FAQs…" filters={[actFilter]} defaults={{ isActive: true, order: 0 }}
          fields={[
            { name: 'question', label: 'Question', type: 'text', required: true, full: true },
            { name: 'answer', label: 'Answer', type: 'textarea', rows: 4, required: true },
            { name: 'order', label: 'Display order', type: 'number' },
            { name: 'isActive', label: 'Status', type: 'checkbox', checkLabel: 'Show in app' },
          ]}
          columns={[{ label: 'Question', render: (f) => <><b>{f.question}</b><span className="sub">{f.answer.slice(0, 90)}</span></> }, { label: 'Order', render: (f) => f.order }, { label: 'Status', render: act }]} />
      )}
      {tab === 'pages' && (
        <ResourcePage module="content" endpoint="/pages" label="Page" searchPlaceholder="Search pages…" filters={[actFilter]} defaults={{ isActive: true }}
          fields={[
            { name: 'key', label: 'Page', type: 'select', options: PAGE_KEYS, hint: 'Each page can exist once' },
            { name: 'title', label: 'Title', type: 'text', required: true },
            { name: 'body', label: 'Content', type: 'textarea', rows: 10 },
            { name: 'isActive', label: 'Status', type: 'checkbox', checkLabel: 'Published' },
          ]}
          columns={[{ label: 'Page', render: (p) => <><b>{p.title}</b><span className="sub">{p.key}</span></> }, { label: 'Length', render: (p) => `${p.body.length} chars` }, { label: 'Status', render: act }]} />
      )}
      {tab === 'app' && (
        <SettingsForm group="app" module="content" title="Support contact and app version control"
          note="Apps below the minimum version are forced to update. Maintenance mode shows a maintenance screen to users."
          fields={[
            { name: 'supportPhone', label: 'Support phone', type: 'text' },
            { name: 'supportEmail', label: 'Support email', type: 'text' },
            { name: 'supportWhatsapp', label: 'Support WhatsApp', type: 'text' },
            { name: 'supportHours', label: 'Support hours', type: 'text' },
            { name: 'androidLatest', label: 'Android latest version', type: 'text' },
            { name: 'androidMin', label: 'Android minimum version', type: 'text' },
            { name: 'iosLatest', label: 'iOS latest version', type: 'text' },
            { name: 'iosMin', label: 'iOS minimum version', type: 'text' },
            { name: 'forceUpdate', label: 'Force update', type: 'toggle', hint: 'Block versions below the minimum' },
            { name: 'maintenanceMode', label: 'Maintenance mode', type: 'toggle' },
          ]} />
      )}
    </>
  );
}
