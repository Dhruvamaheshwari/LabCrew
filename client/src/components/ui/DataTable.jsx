import { motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Button, EmptyState, Skeleton, Input, Select, Card } from './index';
import { cn } from '../../utils/format';

/**
 * columns: [{ key, header, render?(row), className? }]
 * Server-side pagination: pass page/pages/total/onPage.
 */
export function DataTable({ columns, rows, loading, empty, page, pages, total, onPage, rowKey = '_id', onRowClick, dense }) {
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>{columns.map((c) => <th key={c.key} className={c.className}>{c.header}</th>)}</tr>
          </thead>
          <tbody>
            {loading && !rows?.length
              ? Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>{columns.map((c) => <td key={c.key}><Skeleton className="h-4 w-full max-w-[140px]" /></td>)}</tr>
                ))
              : rows?.map((r, i) => (
                  <motion.tr key={r[rowKey] ?? i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, delay: Math.min(i, 12) * 0.03 }} onClick={onRowClick ? () => onRowClick(r) : undefined} className={cn(onRowClick && 'cursor-pointer', dense && '[&>td]:py-2')}>
                    {columns.map((c) => <td key={c.key} className={c.className}>{c.render ? c.render(r) : r[c.key]}</td>)}
                  </motion.tr>
                ))}
          </tbody>
        </table>
      </div>
      {!loading && !rows?.length && (empty || <EmptyState title="No records found" description="Try changing the filters or search." />)}
      {pages > 0 && onPage && (rows?.length > 0 || page > 1) && <Pagination page={page} pages={pages} total={total} onPage={onPage} />}
    </div>
  );
}

export function Pagination({ page, pages, total, onPage }) {
  return (
    <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
      <span>{total != null ? `${total} record${total === 1 ? '' : 's'} · ` : ''}Page {page} of {pages}</span>
      <div className="flex gap-1">
        <Button variant="outline" size="icon" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></Button>
        <Button variant="outline" size="icon" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className }) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pl-8" />
    </div>
  );
}

export const FilterBar = ({ children, className }) => (
  <div className={cn('flex flex-wrap items-end gap-3 border-b border-border px-5 py-3', className)}>{children}</div>
);
export const FilterField = ({ label, children, className }) => (
  <div className={cn('min-w-[140px]', className)}>
    <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
    {children}
  </div>
);

export function TableCard({ children, className }) {
  return <Card className={cn('overflow-hidden', className)}>{children}</Card>;
}
export { Select };
