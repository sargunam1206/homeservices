import { useState } from 'react';
import { Download, Play } from 'lucide-react';
import api, { errMsg } from '../api';
import LookupSelect from '../components/LookupSelect';
import { Tabs, Empty } from '../components/ui';

const TYPES = [['bookings', 'Bookings'], ['revenue', 'Revenue'], ['professionals', 'Professional performance'], ['customers', 'Customer activity'], ['cancellations', 'Cancellations'], ['complaints', 'Complaints']];
const iso = (d) => d.toISOString().slice(0, 10);

function download(name, mime, content) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}
const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export default function Reports() {
  const [type, setType] = useState('bookings');
  const [from, setFrom] = useState(iso(new Date(Date.now() - 29 * 86400000)));
  const [to, setTo] = useState(iso(new Date()));
  const [city, setCity] = useState('');
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (t = type) => {
    setBusy(true); setErr('');
    try { setRes((await api.get(`/reports/${t}`, { params: { from, to, city: t === 'bookings' ? city : undefined } })).data); }
    catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  };
  const pick = (t) => { setType(t); setRes(null); run(t); };

  const cols = res?.rows[0] ? Object.keys(res.rows[0]) : [];
  const fname = `corecraft-${type}-${from}_to_${to}`;
  const exportCsv = () => download(`${fname}.csv`, 'text/csv;charset=utf-8', '﻿' + [cols, ...res.rows.map((r) => cols.map((c) => r[c]))].map((l) => l.map(csvCell).join(',')).join('\r\n'));
  // HTML table with an .xls extension opens directly in Excel
  const exportXls = () => {
    const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const html = `<html><head><meta charset="utf-8"></head><body><table border="1"><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>${res.rows.map((r) => `<tr>${cols.map((c) => `<td>${esc(r[c])}</td>`).join('')}</tr>`).join('')}</table></body></html>`;
    download(`${fname}.xls`, 'application/vnd.ms-excel', html);
  };

  return (
    <>
      <Tabs value={type} onChange={pick} tabs={TYPES} />
      <div className="card">
        <div className="toolbar">
          <label className="muted">From</label><input className="input" type="date" style={{ maxWidth: 160 }} value={from} onChange={(e) => setFrom(e.target.value)} />
          <label className="muted">To</label><input className="input" type="date" style={{ maxWidth: 160 }} value={to} onChange={(e) => setTo(e.target.value)} />
          {type === 'bookings' && <LookupSelect name="cities" value={city} onChange={setCity} placeholder="All cities" style={{ maxWidth: 170 }} />}
          <button className="btn orange" onClick={() => run()} disabled={busy}><Play size={14} /> {busy ? 'Running…' : 'Run report'}</button>
          <div className="spacer" />
          <button className="btn ghost" disabled={!res?.rows.length} onClick={exportCsv}><Download size={14} /> CSV</button>
          <button className="btn ghost" disabled={!res?.rows.length} onClick={exportXls}><Download size={14} /> Excel</button>
        </div>
        {err && <div className="error">{err}</div>}
        {!res && !err && <p className="muted" style={{ padding: 20, textAlign: 'center' }}>Choose a date range and press <b>Run report</b>.</p>}
        {res && (
          <>
            <div className="stats small">
              {Object.entries(res.summary).map(([k, v]) => <div key={k} className="card stat"><small>{k}</small><div className="num">{typeof v === 'number' ? v.toLocaleString('en-IN') : v}</div></div>)}
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                <tbody>
                  {res.rows.length === 0 && <Empty cols={1} text="No data for this period" />}
                  {res.rows.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c}>{String(r[c] ?? '')}</td>)}</tr>)}
                </tbody>
              </table>
            </div>
            <div className="pager"><span>{res.rows.length} row{res.rows.length === 1 ? '' : 's'}</span></div>
          </>
        )}
      </div>
    </>
  );
}
