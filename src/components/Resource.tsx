import { useMemo, useState, type ReactNode } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useSession } from '@/app/auth';
import { backend } from '@/services/backend';
import { audit, useList } from '@/services/data';
import type { Row, Where } from '@/services/types';
import { download, toCsv } from '@/utils/csv';
import { formatDate, formatDateTime } from '@/utils/format';
import { Form, type Field, type Values } from './Form';
import { Badge, Button, Empty, ErrorNote, Loading, Modal, PageHeader, Table } from './ui';

export interface ResourceConfig {
  collection: string;
  title: string;
  description?: string;
  singular: string;
  fields: Field[];
  columns: string[];
  /** Permissions checked for showing buttons. The security rules enforce them again. */
  create?: string;
  edit?: string;
  remove?: string;
  /** Extra clean-up after a record is deleted (for example its follow-up notes). */
  afterRemove?: (row: Row) => Promise<unknown>;
  removeWarning?: string;
  exportPermission?: string;
  /** false for organisation-wide collections without a branchId. */
  branchScoped?: boolean;
  orderBy?: [string, 'asc' | 'desc'];
  where?: Where[];
  defaults?: Values;
  docId?: (values: Values) => string;
  transform?: (values: Values, existing?: Row) => Values;
  afterSave?: (id: string, values: Values, existing?: Row) => Promise<unknown>;
  actions?: (row: Row, refresh: () => void) => ReactNode;
  render?: Record<string, (row: Row) => ReactNode>;
}

const PAGE = 50;

export function useBranches() {
  const { profile, orgWide } = useSession();
  const { rows } = useList('branches', { where: [['organizationId', '==', profile?.organizationId]], enabled: !!profile });
  return orgWide ? rows : rows.filter((b) => (profile?.branchIds ?? [profile?.branchId]).includes(b.id));
}

export function cell(value: any, field?: Field): ReactNode {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (field?.type === 'select') {
    const match = field.options?.find((o) => Array.isArray(o) && o[0] === value);
    if (Array.isArray(match)) return match[1];
    return <Badge>{String(value)}</Badge>;
  }
  if (field?.type === 'date') return formatDate(value);
  if (field?.type === 'image') return <img src={value} alt="" className="size-10 rounded object-cover" />;
  if (typeof value === 'object') return Array.isArray(value) ? value.join(', ') : formatDateTime(value);
  const s = String(value);
  return s.length > 90 ? `${s.slice(0, 90)}…` : s;
}

export function ResourcePage({ config }: { config: ResourceConfig }) {
  const session = useSession();
  const client = useQueryClient();
  const branches = useBranches();
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<unknown>(null);
  const scoped = config.branchScoped !== false;
  const where: Where[] = [...(scoped ? session.scope : [session.scope[0]]), ...(config.where ?? [])];
  const list = useInfiniteQuery({
    queryKey: [config.collection, 'pages', where, config.orderBy],
    initialPageParam: undefined as unknown,
    queryFn: ({ pageParam }) => backend.list(config.collection, { where, orderBy: config.orderBy, limit: PAGE, after: pageParam }),
    getNextPageParam: (last) => (last.rows.length === PAGE ? last.cursor : undefined),
  });
  const refresh = () => { void client.invalidateQueries(); };

  const fields = useMemo<Field[]>(() => scoped && !session.branch
    ? [{ name: 'branchId', label: 'Branch', type: 'select', required: true, options: branches.map((b) => [b.id, b.name] as [string, string]) }, ...config.fields]
    : config.fields, [scoped, session.branch, branches, config.fields]);

  const all = list.data?.pages.flatMap((p) => p.rows) ?? [];
  const rows = search ? all.filter((r) => config.columns.some((c) => String(r[c] ?? '').toLowerCase().includes(search.toLowerCase()))) : all;
  const field = (name: string) => config.fields.find((f) => f.name === name);
  const label = (name: string) => field(name)?.label ?? name.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

  async function save(values: Values) {
    const existing = editing === 'new' ? undefined : (editing as Row);
    const base = existing ?? {
      organizationId: session.profile!.organizationId,
      ...(scoped ? { branchId: session.branch } : {}),
      createdBy: session.profile!.id, createdAt: backend.now(), ...config.defaults,
    };
    let data: Values = { ...base, ...values, updatedAt: backend.now() };
    delete data.id;
    if (config.transform) data = config.transform(data, existing);
    const id = existing?.id ?? config.docId?.(data) ?? backend.newId(config.collection);
    await backend.set(config.collection, id, data);
    await audit(session.profile!, `${config.collection}.${existing ? 'update' : 'create'}`, id,
      existing ? `Changed: ${config.fields.filter((f) => String(existing[f.name] ?? '') !== String(values[f.name] ?? '')).map((f) => f.name).join(', ')}` : '');
    await config.afterSave?.(id, data, existing);
    setEditing(null);
    refresh();
  }

  async function destroy(row: Row) {
    if (!confirm(`Delete this ${config.singular}? ${config.removeWarning ?? ''} This cannot be undone.`.replace('  ', ' '))) return;
    try {
      await config.afterRemove?.(row);
      await backend.remove(config.collection, row.id);
      await audit(session.profile!, `${config.collection}.delete`, row.id);
      refresh();
    } catch (e) { setError(e); }
  }

  const may = (p?: string) => !!p && session.can(p);
  return (
    <>
      <PageHeader title={config.title} description={config.description}>
        {may(config.exportPermission) && all.length > 0 && (
          <Button variant="secondary" onClick={() => {
            void audit(session.profile!, `${config.collection}.export`, config.collection, `${rows.length} rows`);
            download(`${config.collection}.csv`, toCsv(rows, config.fields.map((f) => f.name)));
          }}>Export CSV</Button>
        )}
        {may(config.create) && <Button onClick={() => setEditing('new')}><Plus className="size-4" />Add {config.singular}</Button>}
      </PageHeader>
      <input className="input mb-3 max-w-sm" type="search" aria-label="Search" placeholder="Search loaded records…" value={search} onChange={(e) => setSearch(e.target.value)} />
      <ErrorNote error={list.error ?? error} />
      {list.isLoading ? <Loading /> : rows.length === 0 ? <Empty>No records yet.</Empty> : (
        <Table head={[...config.columns.map(label), '']} rows={rows.map((row) => ({
          key: row.id,
          cells: [
            ...config.columns.map((c) => config.render?.[c]?.(row) ?? cell(row[c], field(c))),
            <div className="flex flex-wrap justify-end gap-1">
              {config.actions?.(row, refresh)}
              {may(config.edit) && <Button variant="secondary" onClick={() => setEditing(row)}>Edit</Button>}
              {may(config.remove) && <Button variant="ghost" onClick={() => destroy(row)}>Delete</Button>}
            </div>,
          ],
        }))} />
      )}
      {list.hasNextPage && <Button variant="secondary" className="mt-3" busy={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>Load more</Button>}
      {editing && (
        <Modal title={editing === 'new' ? `Add ${config.singular}` : `Edit ${config.singular}`} onClose={() => setEditing(null)}>
          <Form fields={editing === 'new' ? fields : config.fields} initial={editing === 'new' ? config.defaults : editing} onSubmit={save} />
        </Modal>
      )}
    </>
  );
}
