import { useEffect, useState, useCallback } from 'react';
import { Plus, Pencil, Trash2, Eye } from 'lucide-react';
import api, { errMsg } from '../api';
import { useAuth } from '../auth/AuthContext';
import { Modal, Pager, Empty, StatusBadge } from './ui';
import LookupSelect from './LookupSelect';
import { FileUpload, FileList, uploading } from './FileUpload';
import { confirmBox, alertBox } from './Dialog';

const idOf = (v) => (v && typeof v === 'object' ? v._id : v);
const toLocal = (d) => {
  if (!d) return '';
  const x = new Date(d);
  x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
  return x.toISOString().slice(0, 16);
};
const splitTags = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

// API row -> form values
function toForm(fields, row) {
  const f = { ...row };
  for (const fd of fields) {
    const v = row[fd.name];
    if (fd.type === 'lookup') f[fd.name] = idOf(v) || '';
    else if (fd.type === 'multilookup') f[fd.name] = (v || []).map(idOf);
    else if (fd.type === 'datetime') f[fd.name] = toLocal(v);
    else if (fd.type === 'tags') f[fd.name] = (v || []).join(', ');
    else if (fd.type === 'checks' || fd.type === 'files') f[fd.name] = v || [];
    else if (fd.type === 'repeater') {
      f[fd.name] = (v || []).map((it) => {
        const o = { ...it };
        fd.fields.forEach((s) => { if (s.type === 'tags') o[s.name] = (it[s.name] || []).join(', '); });
        return o;
      });
    } else if (v === undefined || v === null) f[fd.name] = fd.type === 'checkbox' ? false : '';
  }
  return f;
}

// form values -> API payload
function fromForm(fields, form, isEdit) {
  const out = { ...form };
  for (const fd of fields) {
    if (fd.createOnly && isEdit) { delete out[fd.name]; continue; }
    const v = form[fd.name];
    if (fd.type === 'tags') out[fd.name] = splitTags(v);
    else if (fd.type === 'number') out[fd.name] = v === '' || v == null ? null : Number(v);
    else if (fd.type === 'lookup') out[fd.name] = v || null;
    else if (fd.type === 'datetime') out[fd.name] = v ? new Date(v).toISOString() : null;
    else if (fd.type === 'repeater') {
      out[fd.name] = (v || []).map((it) => {
        const o = { ...it };
        fd.fields.forEach((s) => { if (s.type === 'tags') o[s.name] = splitTags(it[s.name]); });
        return o;
      });
    }
  }
  return out;
}

function FieldInput({ fd, form, set }) {
  const v = form[fd.name];
  const on = (e) => set(fd.name, e.target.value);
  switch (fd.type) {
    case 'file': return <FileUpload value={v} purpose={fd.purpose} onChange={(x) => set(fd.name, x)} />;
    case 'files': return <FileList value={v || []} purpose={fd.purpose} onChange={(update) => set(fd.name, update)} />;
    case 'textarea': return <textarea className="input" rows={fd.rows || 3} value={v ?? ''} onChange={on} />;
    case 'select':
      return (
        <select className="input" value={v ?? ''} onChange={on}>
          {fd.allowEmpty && <option value="">—</option>}
          {fd.options.map(([val, label]) => <option key={val} value={val}>{label}</option>)}
        </select>
      );
    case 'lookup':
      return <LookupSelect name={fd.lookup} params={fd.lookupParams?.(form)} value={v} onChange={(x) => set(fd.name, x)} placeholder={fd.placeholder || (fd.required ? 'Select…' : 'None')} />;
    case 'multilookup': return <LookupSelect multi name={fd.lookup} value={v} onChange={(x) => set(fd.name, x)} />;
    case 'checks':
      return (
        <div className="chips">
          {fd.options.map((opt) => {
            const [o, text] = Array.isArray(opt) ? opt : [opt, opt]; // plain text, or [value, label]
            return (
              <button type="button" key={o} className={`chip ${(v || []).includes(o) ? 'on' : ''}`}
                onClick={() => set(fd.name, (v || []).includes(o) ? v.filter((x) => x !== o) : [...(v || []), o])}>{text}</button>
            );
          })}
        </div>
      );
    case 'checkbox':
      return <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={!!v} onChange={(e) => set(fd.name, e.target.checked)} /> {fd.checkLabel || 'Yes'}</label>;
    case 'repeater':
      return (
        <div>
          {(v || []).map((item, i) => (
            <div key={i} className="repeat-row">
              {fd.fields.map((s) => {
                // functional update: an upload finishes later and must not undo what was typed meanwhile
                const put = (val) => set(fd.name, (list) => list.map((x, j) => (j === i ? { ...x, [s.name]: val } : x)));
                if (s.type === 'status') return item[s.name] ? <StatusBadge key={s.name} status={item[s.name]} /> : null;
                if (s.type === 'file') return <FileUpload key={s.name} value={item[s.name]} purpose={s.purpose} title={s.titleFor?.(item)} onChange={put} />;
                if (s.type === 'select') {
                  return (
                    <select key={s.name} className="input" style={{ flex: s.flex || 1 }} value={item[s.name] ?? ''} onChange={(e) => put(e.target.value)}>
                      {s.options.map(([val, label]) => <option key={val} value={val}>{label}</option>)}
                    </select>
                  );
                }
                return <input key={s.name} className="input" placeholder={s.label} value={item[s.name] ?? ''} style={{ flex: s.flex || 1 }} onChange={(e) => put(e.target.value)} />;
              })}
              <button type="button" className="btn ghost sm" onClick={() => set(fd.name, v.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          <button type="button" className="btn ghost sm" onClick={() => set(fd.name, [...(v || []), { ...(fd.newItem || {}) }])}>+ {fd.addLabel || 'Add'}</button>
        </div>
      );
    default:
      return <input className="input" type={{ number: 'number', datetime: 'datetime-local', time: 'time', email: 'email', password: 'password' }[fd.type] || 'text'} step={fd.type === 'number' ? 'any' : undefined} min={fd.type === 'number' ? 0 : undefined}
        value={v ?? ''} onChange={on} required={fd.required} placeholder={fd.placeholder} />;
  }
}

/**
 * Config-driven list + create/edit/delete page.
 * Props: module, endpoint, label, columns, fields, filters, defaults, detail (component), rowActions, toolbar,
 *        dateFilter, canCreate/canEdit/canDelete (extra switches), refreshKey, searchPlaceholder
 */
export default function ResourcePage({
  module, endpoint, label, columns, fields = [], filters = [], defaults = {}, detail: Detail, rowActions, toolbar,
  dateFilter, canCreate = true, canEdit = true, canDelete = true, refreshKey, searchPlaceholder, searchable = true, onChange,
}) {
  const { can, allCompanies, companies } = useAuth();
  // in the all-companies view, show whose record each row is
  const cols = allCompanies && module !== 'companies'
    ? [...columns, { label: 'Company', render: (r) => companies.find((c) => c._id === r.company)?.name || '-' }]
    : columns;
  const [data, setData] = useState({ items: [], total: 0, pages: 1 });
  const [q, setQ] = useState({ search: '', page: 1 });
  const [form, setForm] = useState(null);
  const [editId, setEditId] = useState(null);
  const [view, setView] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.get(endpoint, { params: q }).then((r) => setData(r.data)).catch((e) => setError(errMsg(e)));
  }, [endpoint, q]);
  useEffect(() => { load(); }, [load, refreshKey]);
  const reload = () => { load(); onChange?.(); };

  const setF = (k, val) => setForm((f) => f && ({ ...f, [k]: typeof val === 'function' ? val(f[k]) : val }));
  const openNew = () => { setError(''); setEditId(null); setForm(toForm(fields, defaults)); };
  const openEdit = (row) => { setError(''); setEditId(row._id); setForm(toForm(fields, row)); };

  const save = async (e) => {
    e.preventDefault();
    if (uploading()) return setError('Please wait for the upload to finish');
    setBusy(true); setError('');
    try {
      const payload = fromForm(fields, form, !!editId);
      if (editId) await api.put(`${endpoint}/${editId}`, payload);
      else await api.post(endpoint, payload);
      setForm(null); reload();
    } catch (err) { setError(errMsg(err)); }
    setBusy(false);
  };

  const remove = async (row) => {
    if (!(await confirmBox(`Delete this ${label.toLowerCase()}? This cannot be undone.`, { title: `Delete ${label.toLowerCase()}`, okText: 'Delete', danger: true }))) return;
    try { await api.delete(`${endpoint}/${row._id}`); reload(); } catch (err) { alertBox(errMsg(err), { title: 'Could not delete' }); }
  };

  const showCreate = canCreate && fields.length > 0 && can(module, 'create');
  const showEdit = canEdit && fields.length > 0 && can(module, 'edit');
  const showDelete = canDelete && can(module, 'delete');
  const colCount = cols.length + 1;
  const isEdit = !!editId;

  return (
    <div className="card">
      <div className="toolbar">
        {searchable && <input className="input" placeholder={searchPlaceholder || 'Search…'} value={q.search} onChange={(e) => setQ({ ...q, search: e.target.value, page: 1 })} />}
        {filters.map((f) => f.lookup ? (
          <LookupSelect key={f.name} name={f.lookup} params={f.params} value={q[f.name]} placeholder={f.label} style={{ maxWidth: 190 }} onChange={(v) => setQ({ ...q, [f.name]: v, page: 1 })} />
        ) : (
          <select key={f.name} className="input" style={{ maxWidth: 170 }} value={q[f.name] || ''} onChange={(e) => setQ({ ...q, [f.name]: e.target.value, page: 1 })}>
            <option value="">{f.label}</option>
            {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        ))}
        {dateFilter && (
          <>
            <input className="input" type="date" style={{ maxWidth: 150 }} value={q.from || ''} onChange={(e) => setQ({ ...q, from: e.target.value, page: 1 })} title="From" />
            <input className="input" type="date" style={{ maxWidth: 150 }} value={q.to || ''} onChange={(e) => setQ({ ...q, to: e.target.value, page: 1 })} title="To" />
          </>
        )}
        <div className="toolbar-right">
          {toolbar}
          {showCreate && <button className="btn orange" onClick={openNew}><Plus size={16} /> Add {label}</button>}
        </div>
      </div>
      {error && !form && <div className="error">{error}</div>}

      <div className="table-wrap">
        <table>
          <thead><tr>{cols.map((c) => <th key={c.label}>{c.label}</th>)}<th /></tr></thead>
          <tbody>
            {data.items.length === 0 && <Empty cols={colCount} text={`No ${label.toLowerCase()} records found`} />}
            {data.items.map((row) => (
              <tr key={row._id}>
                {cols.map((c) => <td key={c.label}>{c.render(row)}</td>)}
                <td>
                  <div className="actions">
                    {Detail && <button className="btn ghost sm" title="View" onClick={() => setView(row)}><Eye size={13} /></button>}
                    {rowActions?.(row, reload)}
                    {showEdit && <button className="btn ghost sm" title="Edit" onClick={() => openEdit(row)}><Pencil size={13} /></button>}
                    {showDelete && <button className="btn danger sm" title="Delete" onClick={() => remove(row)}><Trash2 size={13} /></button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={q.page} pages={data.pages} total={data.total} onPage={(page) => setQ({ ...q, page })} />

      {form && (
        <Modal wide title={`${isEdit ? 'Edit' : 'Add'} ${label}`} onClose={() => setForm(null)}>
          <form onSubmit={save}>
            {error && <div className="error">{error}</div>}
            <div className="form-grid">
              {fields.filter((fd) => !(fd.createOnly && isEdit) && !(fd.editOnly && !isEdit) && (!fd.showIf || fd.showIf(form, isEdit))).map((fd) => (
                <div key={fd.name} className={`field ${fd.full || ['textarea', 'repeater', 'multilookup', 'checks', 'tags', 'files'].includes(fd.type) ? 'full' : ''}`}>
                  <label>{fd.label}{fd.required && ' *'}</label>
                  <FieldInput fd={fd} form={form} set={setF} />
                  {fd.hint && <small style={{ color: 'var(--muted)' }}>{fd.hint}</small>}
                </div>
              ))}
            </div>
            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={() => setForm(null)}>Cancel</button>
              <button className="btn orange" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </Modal>
      )}

      {view && Detail && <Detail id={view._id} row={view} reload={reload} onClose={() => setView(null)} />}
    </div>
  );
}
