import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

export default function Breadcrumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav className="mb-5 flex flex-wrap items-center gap-1 text-sm text-slate-400" aria-label="Navegação">
      {items.map((it, i) => (
        <Fragment key={i}>
          {i > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-600" />}
          {it.to ? (
            <Link to={it.to} className="max-w-[200px] truncate hover:text-sky-300">
              {it.label}
            </Link>
          ) : (
            <span className="max-w-[240px] truncate text-slate-200">{it.label}</span>
          )}
        </Fragment>
      ))}
    </nav>
  );
}
