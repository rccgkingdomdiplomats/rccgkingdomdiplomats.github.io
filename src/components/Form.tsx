import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import { Button, ErrorNote, ImageInput } from './ui';

export interface Field {
  name: string;
  label: string;
  type?: 'text' | 'textarea' | 'date' | 'time' | 'number' | 'select' | 'checkbox' | 'email' | 'tel' | 'url' | 'password' | 'color' | 'multiselect' | 'image';
  options?: (string | [value: string, label: string])[];
  required?: boolean;
  help?: string;
  default?: unknown;
  max?: number;
}

export type Values = Record<string, any>;

export function schemaFor(fields: Field[]) {
  return z.object(Object.fromEntries(fields.map((f) => {
    const need = `${f.label} is required`;
    if (f.type === 'checkbox') return [f.name, f.required ? z.literal(true, { error: need }) : z.boolean()];
    if (f.type === 'multiselect') return [f.name, z.array(z.string()).min(f.required ? 1 : 0, need)];
    if (f.type === 'number') return [f.name, z.coerce.number({ error: `${f.label} must be a number` }).min(0)];
    let s = z.string().trim().max(f.max ?? (f.type === 'textarea' ? 3000 : 300), `${f.label} is too long`);
    if (f.required) s = s.min(f.type === 'password' ? 8 : 1, f.type === 'password' ? 'Use at least 8 characters' : need);
    if (f.type === 'email') return [f.name, s.refine((v) => !v || /^\S+@\S+\.\S+$/.test(v), 'Enter a valid email')];
    if (f.type === 'url' || f.type === 'image') return [f.name, s.max(600).refine((v) => !v || v.startsWith('https://') || (f.type === 'image' && /^\/[\w./-]+$/.test(v)), 'Links must start with https://')];
    return [f.name, s];
  })));
}

export function initialValues(fields: Field[], source: Values = {}): Values {
  return Object.fromEntries(fields.map((f) => [f.name,
    source[f.name] ?? f.default ?? (f.type === 'checkbox' ? false : f.type === 'multiselect' ? [] : f.type === 'number' ? 0 : '')]));
}

export function Form({ fields, initial, submitLabel = 'Save', onSubmit, resetOnDone }: {
  fields: Field[]; initial?: Values; submitLabel?: string; onSubmit: (values: Values) => Promise<unknown>; resetOnDone?: boolean;
}) {
  const [values, setValues] = useState(() => initialValues(fields, initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const set = (name: string, v: unknown) => setValues((old) => ({ ...old, [name]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = schemaFor(fields).safeParse(values);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setErrors({}); setFailure(null); setBusy(true);
    try {
      await onSubmit(parsed.data as Values);
      if (resetOnDone) setValues(initialValues(fields, initial));
    } catch (error) { setFailure(error); }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-2">
      {fields.map((f) => {
        const id = `f-${f.name}`;
        const common = { id, name: f.name, className: 'input', 'aria-invalid': !!errors[f.name], required: f.required };
        const opts = (f.options ?? []).map((o) => (Array.isArray(o) ? o : [o, o.replace(/_/g, ' ')]) as [string, string]);
        const wide = f.type === 'textarea' || f.type === 'multiselect' || f.type === 'image' || f.type === 'checkbox';
        return (
          <div key={f.name} className={wide ? 'sm:col-span-2' : ''}>
            {f.type === 'checkbox' ? (
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" id={id} checked={!!values[f.name]} onChange={(e) => set(f.name, e.target.checked)} className="mt-1 size-4" />
                <span>{f.label}</span>
              </label>
            ) : (
              <>
                <label htmlFor={id} className="mb-1 block text-sm font-medium">{f.label}{f.required && <span aria-hidden> *</span>}</label>
                {f.type === 'textarea' ? <textarea {...common} rows={4} value={values[f.name]} onChange={(e) => set(f.name, e.target.value)} />
                  : f.type === 'select' ? (
                    <select {...common} value={values[f.name]} onChange={(e) => set(f.name, e.target.value)}>
                      <option value="">Choose…</option>
                      {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  ) : f.type === 'multiselect' ? (
                    <select {...common} multiple size={Math.min(8, Math.max(3, opts.length))} value={values[f.name]}
                      onChange={(e) => set(f.name, [...e.target.selectedOptions].map((o) => o.value))}>
                      {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  ) : f.type === 'image' ? <ImageInput id={id} label={f.label} value={values[f.name]} onChange={(v) => set(f.name, v)} />
                    : f.type === 'password' ? <PasswordInput {...common} value={values[f.name]} onChange={(e) => set(f.name, e.target.value)} />
                    : <input {...common} type={f.type ?? 'text'} value={values[f.name]} onChange={(e) => set(f.name, e.target.value)} />}
              </>
            )}
            {f.help && <p className="mt-1 text-xs text-slate-600">{f.help}</p>}
            {errors[f.name] && <p role="alert" className="mt-1 text-xs text-red-700">{errors[f.name]}</p>}
          </div>
        );
      })}
      <div className="sm:col-span-2">
        <ErrorNote error={failure} />
        <Button type="submit" busy={busy}>{submitLabel}</Button>
      </div>
    </form>
  );
}

function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={shown ? 'text' : 'password'} className={`${props.className ?? ''} pr-20`} />
      <button type="button" className="absolute inset-y-0 right-0 px-3 text-sm font-semibold text-(--primary)" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'}</button>
    </div>
  );
}
