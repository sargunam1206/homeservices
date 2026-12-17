import { Eye, EyeOff } from 'lucide-react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth/AuthContext';
import ResourcePage from '../components/ResourcePage';
import { StatusBadge, Stars, fmtDate } from '../components/ui';
import { promptBox, alertBox } from '../components/Dialog';

const fields = [
  { name: 'customer', label: 'Customer', type: 'lookup', lookup: 'customers', required: true },
  { name: 'professional', label: 'Professional', type: 'lookup', lookup: 'professionals', required: true },
  { name: 'booking', label: 'Booking', type: 'lookup', lookup: 'bookings' },
  { name: 'rating', label: 'Rating', type: 'select', options: [[5, '5 - Excellent'], [4, '4 - Good'], [3, '3 - Average'], [2, '2 - Poor'], [1, '1 - Terrible']] },
  { name: 'comment', label: 'Comment', type: 'textarea' },
  { name: 'status', label: 'Visibility', type: 'select', options: [['visible', 'Visible in app'], ['hidden', 'Hidden']] },
  { name: 'hideReason', label: 'Reason for hiding', type: 'text', showIf: (f) => f.status === 'hidden' },
];

export default function Reviews() {
  const { can } = useAuth();
  const toggle = async (r, reload) => {
    try {
      if (r.status === 'visible') {
        const reason = await promptBox('Why is this review being hidden? (e.g. abusive language)', { title: 'Hide review', multiline: true, okText: 'Hide review', danger: true });
        if (!reason) return;
        await api.put(`/reviews/${r._id}`, { status: 'hidden', hideReason: reason });
      } else await api.put(`/reviews/${r._id}`, { status: 'visible' });
      reload();
    } catch (e) { alertBox(errMsg(e), { title: 'Could not update' }); }
  };
  return (
    <ResourcePage
      module="reviews" endpoint="/reviews" label="Review" searchPlaceholder="Search comments…"
      fields={fields} defaults={{ rating: 5, status: 'visible' }}
      filters={[
        { name: 'status', label: 'All visibility', options: [['visible', 'Visible'], ['hidden', 'Hidden']] },
        { name: 'rating', label: 'All ratings', options: [5, 4, 3, 2, 1].map((n) => [n, `${n} star`]) },
        { name: 'professional', label: 'All professionals', lookup: 'professionals' },
      ]}
      columns={[
        { label: 'Rating', render: (r) => <Stars n={r.rating} /> },
        { label: 'Review', render: (r) => <>{r.comment || <i className="muted">No comment</i>}{r.hideReason && <span className="sub" style={{ color: 'var(--danger)' }}>Hidden: {r.hideReason}</span>}</> },
        { label: 'Customer', render: (r) => r.customer?.name },
        { label: 'Professional', render: (r) => r.professional?.name },
        { label: 'Date', render: (r) => fmtDate(r.createdAt) },
        { label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
      ]}
      rowActions={(r, reload) => can('reviews', 'edit') && (
        <button className="btn ghost sm" title={r.status === 'visible' ? 'Hide' : 'Show'} onClick={() => toggle(r, reload)}>{r.status === 'visible' ? <EyeOff size={13} /> : <Eye size={13} />}</button>
      )}
    />
  );
}
