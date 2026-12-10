import { useEffect, useState } from 'react';
import api from '../api';

// Dropdown filled from /lookup/:name (customers, professionals, services, ...)
export function useLookup(name, params) {
  const [opts, setOpts] = useState([]);
  const key = JSON.stringify(params || {});
  useEffect(() => {
    let live = true;
    api.get(`/lookup/${name}`, { params }).then((r) => live && setOpts(r.data)).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, key]);
  return opts;
}

export default function LookupSelect({ name, value, onChange, params, placeholder = 'Select…', multi, className = 'input', style }) {
  const opts = useLookup(name, params);
  if (multi) {
    const sel = value || [];
    const toggle = (v) => onChange(sel.includes(v) ? sel.filter((x) => x !== v) : [...sel, v]);
    return (
      <div className="chips">
        {opts.map((o) => (
          <button type="button" key={o.value} className={`chip ${sel.includes(o.value) ? 'on' : ''}`} onClick={() => toggle(o.value)}>{o.label}</button>
        ))}
      </div>
    );
  }
  return (
    <select className={className} style={style} value={value || ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">{placeholder}</option>
      {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
