import { useState } from 'react';
import { Link } from 'react-router-dom';
import { today } from '@/utils/format';
import { Button } from './ui';

export function Calendar({ items }: { items: { date: string; label: string; to?: string }[] }) {
  const [month, setMonth] = useState(today().slice(0, 7));
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const shift = (n: number) => setMonth(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7));
  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <Button variant="secondary" onClick={() => shift(-1)} aria-label="Previous month">‹</Button>
        <h2 className="font-semibold">{new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h2>
        <Button variant="secondary" onClick={() => shift(1)} aria-label="Next month">›</Button>
      </div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 text-xs">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="bg-slate-50 p-1 text-center font-medium">{d}</div>)}
        {Array.from({ length: first }, (_, i) => <div key={`e${i}`} className="bg-white" />)}
        {Array.from({ length }, (_, i) => {
          const date = `${month}-${String(i + 1).padStart(2, '0')}`;
          return (
            <div key={date} className="min-h-16 min-w-0 bg-white p-1">
              <span className="text-slate-500">{i + 1}</span>
              {items.filter((x) => x.date === date).map((x, n) => x.to
                ? <Link key={n} to={x.to} className="block truncate rounded bg-blue-50 px-1 text-(--primary)" title={x.label}>{x.label}</Link>
                : <span key={n} className="block truncate rounded bg-blue-50 px-1" title={x.label}>{x.label}</span>)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
