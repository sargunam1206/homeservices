import { useRef, useState } from 'react';
import { Upload, FileText, X } from 'lucide-react';
import api, { errMsg } from '../api';
import { Modal, Thumb } from './ui';
import { alertBox } from './Dialog';

const MAX_MB = 5;
const IMAGES = 'image/jpeg,image/png,image/webp';
const isPublic = (purpose) => purpose === 'image' || purpose === 'logo';

let pending = 0; // uploads in progress, so a form is not saved without its file
export const uploading = () => pending > 0;

async function send(file, purpose) {
  if (file.size > MAX_MB * 1024 * 1024) throw new Error(`${file.name} is larger than ${MAX_MB} MB`);
  pending++;
  try {
    const { data } = await api.post(`/files?purpose=${purpose}`, file, {
      headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) },
    });
    return data.url;
  } finally { pending--; }
}

// "View" link. Private files need the login token, so they are fetched and previewed in the app
export function FileLink({ url, label = 'View file', title = label }) {
  const [preview, setPreview] = useState(null);
  if (!url) return null;
  if (!url.startsWith('/api/')) return <a className="link" href={url} target="_blank" rel="noreferrer">{label}</a>;
  const open = async () => {
    try {
      const { data } = await api.get(url.slice(4), { responseType: 'blob' });
      setPreview({ src: URL.createObjectURL(data), pdf: data.type === 'application/pdf' });
    } catch { alertBox('This file could not be opened. It may have been removed, or you do not have access.'); }
  };
  const close = () => { URL.revokeObjectURL(preview.src); setPreview(null); };
  return (
    <>
      <button type="button" className="link link-btn" onClick={open}><FileText size={13} /> {label}</button>
      {preview && (
        <Modal wide title={title} onClose={close}>
          {preview.pdf ? <iframe className="file-preview" src={preview.src} title={title} /> : <img className="file-preview-img" src={preview.src} alt={title} />}
          <div className="modal-actions">
            <a className="btn ghost" href={preview.src} target="_blank" rel="noreferrer">Open in new tab</a>
            <button type="button" className="btn" onClick={close}>Close</button>
          </div>
        </Modal>
      )}
    </>
  );
}

function PickButton({ accept, multiple, busy, onFiles, label }) {
  const input = useRef(null);
  return (
    <>
      <button type="button" className="btn ghost sm" disabled={busy} onClick={() => input.current.click()}><Upload size={13} /> {busy ? 'Uploading…' : label}</button>
      <input ref={input} type="file" hidden accept={accept} multiple={multiple}
        onChange={(e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) onFiles(files); }} />
    </>
  );
}

/** One file. purpose: 'document' | 'attachment' | 'image' | 'logo' */
export function FileUpload({ value, onChange, purpose, title }) {
  const [busy, setBusy] = useState(false);
  const pick = async ([file]) => {
    setBusy(true);
    try { onChange(await send(file, purpose)); } catch (e) { alertBox(errMsg(e), { title: 'Upload failed' }); }
    setBusy(false);
  };
  return (
    <span className="file-field">
      {value && (isPublic(purpose) ? <Thumb key={value} src={value} size={40} /> : <FileLink url={value} title={title} />)}
      <PickButton accept={isPublic(purpose) ? IMAGES : `${IMAGES},application/pdf`} busy={busy} onFiles={pick} label={value ? 'Replace' : isPublic(purpose) ? 'Upload image' : 'Upload image / PDF'} />
      {value && <button type="button" className="btn ghost sm" title="Remove file" onClick={() => onChange('')}><X size={13} /></button>}
    </span>
  );
}

/** Several attachments. onChange receives an updater function: (list) => newList */
export function FileList({ value = [], onChange, purpose = 'attachment' }) {
  const [busy, setBusy] = useState(false);
  const pick = async (files) => {
    setBusy(true);
    for (const file of files) {
      try { const url = await send(file, purpose); onChange((list) => [...(list || []), url]); } catch (e) { await alertBox(errMsg(e), { title: 'Upload failed' }); }
    }
    setBusy(false);
  };
  return (
    <div className="file-field">
      {value.map((url, i) => (
        <span key={url} className="file-chip">
          <FileLink url={url} label={`File ${i + 1}`} />
          <button type="button" className="link-btn" title="Remove" onClick={() => onChange((list) => list.filter((x) => x !== url))}><X size={13} /></button>
        </span>
      ))}
      <PickButton accept={`${IMAGES},application/pdf`} multiple busy={busy} onFiles={pick} label="Upload images / PDF" />
    </div>
  );
}
