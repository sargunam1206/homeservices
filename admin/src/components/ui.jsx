// Small reusable UI pieces shared by all modules
export function Modal({ title, onClose, children, wide }) {
  return (
    <div className="overlay" onMouseDown={onClose}>
      <div className={`modal ${wide ? 'wide' : ''}`} onMouseDown={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  );
}

export const Badge = ({ color = '', children }) => <span className={`badge ${color}`}>{children}</span>;

export function Pager({ page, pages, total, onPage }) {
  return (
    <div className="pager">
      <span>{total} record{total === 1 ? '' : 's'}</span>
      <div className="actions">
        <button className="btn ghost sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Prev</button>
        <span style={{ alignSelf: 'center' }}>Page {page} / {pages || 1}</span>
        <button className="btn ghost sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
      </div>
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs">
      {tabs.map(([k, label]) => (
        <button key={k} className={`tab ${value === k ? 'on' : ''}`} onClick={() => onChange(k)}>{label}</button>
      ))}
    </div>
  );
}

export const fmtDate = (d) => (d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '-');
export const fmtDay = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : '-');
export const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const ROLE_LABEL = { super_admin: 'Super Admin', company_admin: 'Company Admin', operations: 'Operations', finance: 'Finance', support: 'Support' };

const COLORS = {
  active: 'green', approved: 'green', completed: 'green', success: 'green', resolved: 'green', visible: 'green', paid: 'green', accepted: 'green', sent: 'green',
  pending: 'orange', assigned: 'orange', in_progress: 'orange', open: 'orange', quoted: 'orange', unpaid: 'orange', partially_refunded: 'orange', medium: 'orange',
  rejected: 'red', suspended: 'red', cancelled: 'red', failed: 'red', blocked: 'red', hidden: 'red', high: 'red', refunded: 'red',
};
export const StatusBadge = ({ status }) => <Badge color={COLORS[status] || ''}>{String(status || '-').replace(/_/g, ' ')}</Badge>;

export const Stars = ({ n }) => <span style={{ color: 'var(--orange)', letterSpacing: 1 }}>{'★'.repeat(n)}<span style={{ color: '#cbd6ee' }}>{'★'.repeat(5 - n)}</span></span>;

export const Thumb = ({ src, size = 34 }) =>
  src ? <img src={src} alt="" className="thumb" style={{ width: size, height: size }} onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : null;

export const Empty = ({ cols, text = 'Nothing here yet' }) => <tr><td colSpan={cols} className="empty">{text}</td></tr>;
