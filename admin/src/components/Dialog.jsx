import { useEffect, useRef, useState } from 'react';

// In-app replacements for the browser's confirm / prompt / alert boxes.
//   if (await confirmBox('Delete this?', { danger: true })) ...
//   const reason = await promptBox('Reason?')      -> text, or null when cancelled
//   await alertBox('Something went wrong')
let open = null; // set by <DialogHost />

const show = (spec) => new Promise((resolve) => {
  if (!open) return resolve(spec.kind === 'confirm' ? window.confirm(spec.message) : spec.kind === 'prompt' ? window.prompt(spec.message) : window.alert(spec.message));
  open({ ...spec, resolve });
});

export const confirmBox = (message, opts = {}) => show({ kind: 'confirm', message, title: 'Please confirm', okText: 'Yes', ...opts });
export const promptBox = (message, opts = {}) => show({ kind: 'prompt', message, title: 'Enter details', okText: 'Save', required: true, ...opts });
export const alertBox = (message, opts = {}) => show({ kind: 'alert', message, title: 'Notice', okText: 'OK', ...opts });

export function DialogHost() {
  const [queue, setQueue] = useState([]);
  const [text, setText] = useState('');
  const field = useRef(null);
  const d = queue[0];

  useEffect(() => { open = (spec) => setQueue((q) => [...q, spec]); return () => { open = null; }; }, []);
  useEffect(() => {
    if (!d) return;
    setText(d.defaultValue != null ? String(d.defaultValue) : '');
    setTimeout(() => field.current?.focus(), 30);
  }, [d]);

  if (!d) return null;
  const close = (value) => { d.resolve(value); setQueue((q) => q.slice(1)); };
  const cancel = () => close(d.kind === 'confirm' ? false : d.kind === 'prompt' ? null : undefined);
  const blank = d.kind === 'prompt' && d.required && !text.trim();
  const ok = () => {
    if (blank) return;
    close(d.kind === 'confirm' ? true : d.kind === 'prompt' ? text.trim() : undefined);
  };

  return (
    <div className="overlay dialog-overlay" onMouseDown={cancel} onKeyDown={(e) => { if (e.key === 'Escape') cancel(); }}>
      <form className="modal dialog" role="dialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); ok(); }}>
        <h3>{d.title}</h3>
        <p className="dialog-msg">{d.message}</p>
        {d.kind === 'prompt' && (d.multiline
          ? <textarea ref={field} className="input" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={d.placeholder} />
          : <input ref={field} className="input" type={d.type || 'text'} min={d.type === 'number' ? 0 : undefined} step={d.type === 'number' ? 'any' : undefined} value={text} onChange={(e) => setText(e.target.value)} placeholder={d.placeholder} />)}
        <div className="modal-actions">
          {d.kind !== 'alert' && <button type="button" className="btn ghost" onClick={cancel}>Cancel</button>}
          <button className={`btn ${d.danger ? 'danger' : 'orange'}`} disabled={blank} autoFocus={d.kind !== 'prompt'}>{d.okText}</button>
        </div>
      </form>
    </div>
  );
}
