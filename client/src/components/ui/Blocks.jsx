import { useEffect, useState } from 'react';
import { animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { Card, Skeleton, Select, Badge, STATUS_TONE } from './index';
import { FilterField } from './DataTable';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../store/AppContext';
import { cn, STATUS_LABEL } from '../../utils/format';
import { ROLE_HOME } from '../../utils/format';

export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const toneBg = {
  primary: 'bg-primary/10 text-primary',
  green: 'bg-success/10 text-success',
  amber: 'bg-warning/15 text-warning',
  red: 'bg-destructive/10 text-destructive',
  blue: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  gray: 'bg-muted text-muted-foreground',
};
function CountUp({ value }) {
  const mv = useMotionValue(0);
  const shown = useTransform(mv, (v) => Math.round(v).toLocaleString('en-IN'));
  useEffect(() => { const c = animate(mv, value, { duration: 0.9, ease: 'easeOut' }); return () => c.stop(); }, [value, mv]);
  return <motion.span>{shown}</motion.span>;
}

export function StatCard({ label, value, icon: Icon, tone = 'primary', hint, loading }) {
  return (
    <Card className="p-4" whileHover={{ y: -4, boxShadow: '0 10px 30px -12px hsl(var(--primary) / .35)' }}>
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          {loading ? <Skeleton className="mt-2 h-7 w-16" /> : <p className="mt-1.5 text-2xl font-semibold tracking-tight">{typeof value === 'number' ? <CountUp value={value} /> : value}</p>}
          {hint && <p className="mt-1 truncate text-xs text-muted-foreground">{hint}</p>}
        </div>
        {Icon && <motion.div whileHover={{ rotate: 12, scale: 1.12 }} className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', toneBg[tone])}><Icon className="h-4 w-4" /></motion.div>}
      </div>
    </Card>
  );
}

export const StatusBadge = ({ status }) => <Badge tone={STATUS_TONE[status] || 'gray'}>{STATUS_LABEL[status] || status}</Badge>;

/** Dropdown of the staff members the current user may see. */
export function StaffSelect({ value, onChange, adminId, label = 'Staff member', allLabel = 'All staff' }) {
  const { data } = useFetch('/staff', { limit: 200, adminId });
  return (
    <FilterField label={label}>
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{allLabel}</option>
        {data?.items?.map((s) => <option key={s._id} value={s._id}>{s.name}{s.isActive ? '' : ' (inactive)'}</option>)}
      </Select>
    </FilterField>
  );
}

/** Admin dropdown (Super Admin only). */
export function AdminSelect({ value, onChange }) {
  const { user } = useAuth();
  const { data } = useFetch('/admins', { limit: 100 }, { enabled: user.role === 'super_admin' });
  if (user.role !== 'super_admin') return null;
  return (
    <FilterField label="Admin">
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All admins</option>
        {data?.items?.map((a) => <option key={a._id} value={a._id}>{a.name}</option>)}
      </Select>
    </FilterField>
  );
}

/** Role-aware base path for shared pages */
export const useBase = () => ROLE_HOME[useAuth().user.role];

export function useQueryState(initial) {
  const [q, setQ] = useState(initial);
  const set = (patch) => setQ((p) => ({ ...p, page: 1, ...patch }));
  const setPage = (page) => setQ((p) => ({ ...p, page }));
  return [q, set, setPage];
}
