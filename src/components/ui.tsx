import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2, Share2, X } from 'lucide-react';
import { friendlyError } from '@/services/data';
import { uploadImage, uploadsConfigured } from '@/services/cloudinary';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';
export function Button({ variant = 'primary', className = '', busy, children, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button type="button" {...props} disabled={props.disabled || busy} className={`btn btn-${variant} ${className}`}>
      {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{children}
    </button>
  );
}

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) =>
  <section className={`card ${className}`}>{children}</section>;

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="display text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-slate-600">{description}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </header>
  );
}

export const Empty = ({ children }: { children: ReactNode }) =>
  <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-600">{children}</div>;

export const Loading = () => (
  <div role="status" className="flex items-center gap-2 p-8 text-slate-600"><Loader2 className="size-5 animate-spin" aria-hidden />Loading…</div>
);

export const ErrorNote = ({ error }: { error: unknown }) => error
  ? <p role="alert" className="my-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{friendlyError(error)}</p> : null;

export const Success = ({ children }: { children: ReactNode }) =>
  <p role="status" className="my-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{children}</p>;

export function Badge({ children }: { children: ReactNode }) {
  const text = String(children);
  const tone = /active|posted|published|approved|present|completed|confirmed|converted/i.test(text) ? 'bg-emerald-100 text-emerald-800'
    : /pending|draft|submitted|new|awaiting|progress|requested/i.test(text) ? 'bg-amber-100 text-amber-900'
      : /rejected|disabled|cancelled|declined|archived|absent/i.test(text) ? 'bg-red-100 text-red-800' : 'bg-slate-100 text-slate-700';
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{text.replace(/_/g, ' ')}</span>;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose}
      className="m-auto max-h-[92vh] w-[min(42rem,95vw)] rounded-2xl p-0 shadow-xl backdrop:bg-slate-900/50">
      <div className="p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={id} className="text-lg font-semibold">{title}</h2>
          <button type="button" className="btn btn-ghost" onClick={onClose} aria-label="Close"><X className="size-5" /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Tabs({ tabs, value, onChange }: { tabs: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto border-b border-slate-200">
      {tabs.map(([key, label]) => (
        <button key={key} role="tab" type="button" aria-selected={value === key} onClick={() => onChange(key)}
          className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${value === key ? 'border-(--primary) text-(--primary)' : 'border-transparent text-slate-600'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function Table({ head, rows }: { head: string[]; rows: { key: string; cells: ReactNode[] }[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="responsive w-full text-left text-sm">
        <thead className="bg-slate-50 text-slate-600"><tr>{head.map((h, i) => <th key={i} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.key} className="border-t border-slate-100">
            {r.cells.map((c, i) => <td key={i} data-label={head[i]} className="px-3 py-2 align-top">{c}</td>)}
          </tr>))}
        </tbody>
      </table>
    </div>
  );
}

export function ImageInput({ value, onChange, label, id }: { value: string; onChange: (url: string) => void; label: string; id: string }) {
  const [state, setState] = useState<{ busy?: boolean; error?: unknown }>({});
  return (
    <div>
      <input id={id} className="input" type="url" placeholder="https://…" value={value} onChange={(e) => onChange(e.target.value)} />
      {uploadsConfigured && (
        <input type="file" aria-label={`Upload ${label}`} accept="image/jpeg,image/png,image/webp" className="mt-2 block text-sm"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setState({ busy: true });
            try { onChange(await uploadImage(file)); setState({}); } catch (error) { setState({ error }); }
          }} />
      )}
      {state.busy && <Loading />}
      <ErrorNote error={state.error} />
      {(value.startsWith('https://') || value.startsWith('/')) && <div className="mt-2 flex items-end gap-3"><img src={value} alt="" className="max-h-28 rounded-lg" /><button type="button" className="text-sm font-semibold text-red-800 underline" onClick={() => onChange('')}>Remove picture</button></div>}
    </div>
  );
}

export function ShareButtons({ title, path }: { title: string; path: string }) {
  const [copied, setCopied] = useState(false);
  const url = `${location.origin}${location.pathname}#${path}`;
  const text = encodeURIComponent(`${title} ${url}`);
  return (
    <div className="flex flex-wrap gap-2 text-sm">
      <a className="btn btn-secondary" href={`https://wa.me/?text=${text}`} target="_blank" rel="noreferrer">WhatsApp</a>
      <a className="btn btn-secondary" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer">Facebook</a>
      <Button variant="secondary" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); }}>{copied ? 'Copied' : 'Copy link'}</Button>
      {'share' in navigator && (
        <Button variant="ghost" aria-label="Share" onClick={() => navigator.share({ title, url }).catch(() => undefined)}><Share2 className="size-4" /></Button>
      )}
    </div>
  );
}
