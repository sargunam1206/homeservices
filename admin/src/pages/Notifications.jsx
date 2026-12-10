import { useState } from 'react';
import ResourcePage from '../components/ResourcePage';
import { Tabs, Badge, StatusBadge, fmtDate } from '../components/ui';

const CH = [['push', 'Push'], ['sms', 'SMS'], ['email', 'Email']];

const tplFields = [
  { name: 'name', label: 'Template name', type: 'text', required: true },
  { name: 'event', label: 'Event key', type: 'text', placeholder: 'booking_confirmed' },
  { name: 'channel', label: 'Channel', type: 'select', options: CH },
  { name: 'isActive', label: 'Status', type: 'checkbox', checkLabel: 'Active' },
  { name: 'subject', label: 'Subject (email / push title)', type: 'text', full: true },
  { name: 'body', label: 'Message body', type: 'textarea', rows: 4, required: true, hint: 'Use {{name}}, {{code}}, {{date}} as placeholders' },
];
const bcFields = [
  { name: 'title', label: 'Title', type: 'text', required: true, full: true },
  { name: 'body', label: 'Message', type: 'textarea', rows: 4, required: true },
  { name: 'channel', label: 'Channel', type: 'select', options: CH },
  { name: 'audience', label: 'Audience', type: 'select', options: [['all', 'Everyone'], ['customers', 'Customers'], ['professionals', 'Professionals']] },
  { name: 'city', label: 'City (optional)', type: 'lookup', lookup: 'cities', placeholder: 'All cities', hint: 'Only active users are targeted' },
];

export default function Notifications() {
  const [tab, setTab] = useState('bc');
  return (
    <>
      <Tabs value={tab} onChange={setTab} tabs={[['bc', 'Broadcasts and delivery log'], ['tpl', 'Templates']]} />
      {tab === 'bc' && (
        <>
          <div className="error" style={{ background: '#fff6e8', color: '#b86a05' }}>No SMS / push provider is connected yet, so sending is simulated: recipients are counted and logged, but nothing is delivered.</div>
          <ResourcePage module="notifications" endpoint="/broadcasts" label="Broadcast" searchPlaceholder="Search title or message…" canEdit={false}
            fields={bcFields} defaults={{ channel: 'push', audience: 'all' }}
            filters={[{ name: 'channel', label: 'All channels', options: CH }, { name: 'audience', label: 'All audiences', options: [['customers', 'Customers'], ['professionals', 'Professionals'], ['all', 'Everyone']] }]}
            columns={[
              { label: 'Message', render: (b) => <><b>{b.title}</b><span className="sub">{b.body}</span></> },
              { label: 'Channel', render: (b) => <Badge color="orange">{b.channel}</Badge> },
              { label: 'Audience', render: (b) => <>{b.audience}{b.city && <span className="sub">{b.city}</span>}</> },
              { label: 'Delivery', render: (b) => <>{b.delivered}/{b.total} <StatusBadge status={b.failed ? 'failed' : 'sent'} />{b.simulated && <span className="sub">simulated</span>}</> },
              { label: 'Sent by', render: (b) => <>{b.sentBy}<span className="sub">{fmtDate(b.createdAt)}</span></> },
            ]} />
        </>
      )}
      {tab === 'tpl' && (
        <ResourcePage module="notifications" endpoint="/templates" label="Template" searchPlaceholder="Search templates…"
          fields={tplFields} defaults={{ channel: 'push', isActive: true }}
          filters={[{ name: 'channel', label: 'All channels', options: CH }, { name: 'isActive', label: 'All', options: [['true', 'Active'], ['false', 'Inactive']] }]}
          columns={[
            { label: 'Template', render: (t) => <><b>{t.name}</b><span className="sub">{t.event}</span></> },
            { label: 'Channel', render: (t) => <Badge color="orange">{t.channel}</Badge> },
            { label: 'Message', render: (t) => <span className="muted">{t.body.slice(0, 80)}{t.body.length > 80 ? '…' : ''}</span> },
            { label: 'Status', render: (t) => <Badge color={t.isActive ? 'green' : 'red'}>{t.isActive ? 'Active' : 'Inactive'}</Badge> },
          ]} />
      )}
    </>
  );
}
