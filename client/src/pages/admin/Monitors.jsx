import { useState } from 'react';
import { toast } from 'sonner';
import { CheckCheck, Download, Eye } from 'lucide-react';
import { AdminSelect, PageHeader, StaffSelect, StatusBadge } from '../../components/ui/Blocks';
import { Badge, Button, Input, PRIORITY_TONE, ProgressBar } from '../../components/ui';
import { DataTable, FilterBar, FilterField, SearchInput, Select, TableCard } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { useDebounce, useFetch } from '../../hooks/useFetch';
import { api, clean, patch } from '../../services/api';
import { useAuth } from '../../store/AppContext';
import { downloadBlob, errMsg, fmtDateTime, fmtDay, fmtDayShort, STATUS_LABEL } from '../../utils/format';

export function ExportButton({ type, params, label = 'Export CSV' }) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const r = await api.get('/analytics/export', { params: clean({ type, ...params }), responseType: 'blob' });
      downloadBlob(r.data, `${type}-${new Date().toISOString().slice(0, 10)}.csv`);
      toast.success('Export downloaded (opens in Excel)');
    } catch (e) { toast.error(e?.response?.status === 403 ? 'Not allowed' : errMsg(e)); } finally { setBusy(false); }
  };
  return <Button variant="outline" onClick={go} loading={busy}><Download className="h-4 w-4" /> {label}</Button>;
}

const usePaged = (init) => {
  const [f, setF] = useState({ page: 1, ...init });
  return [f, (p) => setF((x) => ({ ...x, page: 1, ...p })), (page) => setF((x) => ({ ...x, page }))];
};

/* ------------------------------- Daily goals / tasks ------------------------------- */
export function TasksMonitor() {
  const { user } = useAuth();
  const [f, set, setPage] = usePaged({ adminId: '', staffId: '', from: '', to: '', status: '', priority: '', open: '', search: '' });
  const search = useDebounce(f.search);
  const { data, loading, reload } = useFetch('/tasks', { ...f, search, limit: 12 });
  const review = async (t) => {
    try { await patch(`/tasks/${t._id}/review`, {}); toast.success('Task marked as reviewed'); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <>
      <PageHeader title="Daily Goals" description="Monitor completed, pending and missed tasks. Unfinished tasks stay in the staff member's list until completed or reviewed." actions={<ExportButton type="tasks" params={{ staffId: f.staffId, from: f.from, to: f.to, adminId: f.adminId }} />} />
      <TableCard>
        <FilterBar>
          <FilterField label="Search" className="min-w-[180px] flex-1"><SearchInput value={f.search} onChange={(v) => set({ search: v })} placeholder="Task title…" /></FilterField>
          <AdminSelect value={f.adminId} onChange={(v) => set({ adminId: v, staffId: '' })} />
          <StaffSelect value={f.staffId} onChange={(v) => set({ staffId: v })} adminId={f.adminId} />
          <FilterField label="From"><Input type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} /></FilterField>
          <FilterField label="To"><Input type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} /></FilterField>
          <FilterField label="Status"><Select value={f.status} onChange={(e) => set({ status: e.target.value })}><option value="">All</option>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></FilterField>
          <FilterField label="Priority"><Select value={f.priority} onChange={(e) => set({ priority: e.target.value })}><option value="">All</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></Select></FilterField>
          <FilterField label="Scope"><Select value={f.open} onChange={(e) => set({ open: e.target.value })}><option value="">Everything</option><option value="true">Open only (unfinished, unreviewed)</option></Select></FilterField>
        </FilterBar>
        <DataTable loading={loading} rows={data?.items} page={data?.page} pages={data?.pages} total={data?.total} onPage={setPage}
          columns={[
            { key: 'd', header: 'Date', render: (t) => fmtDayShort(t.date) },
            { key: 'u', header: 'Staff', render: (t) => <span className="font-medium">{t.user?.name}</span> },
            { key: 't', header: 'Task', render: (t) => <div className="max-w-[320px]"><div className="truncate font-medium">{t.title}</div>{t.weeklyGoal?.title && <div className="truncate text-xs text-muted-foreground">🎯 {t.weeklyGoal.title}</div>}</div> },
            { key: 'p', header: 'Priority', render: (t) => <Badge tone={PRIORITY_TONE[t.priority]}>{t.priority}</Badge> },
            { key: 'e', header: 'Expected', render: (t) => t.expectedCompletionTime || '—' },
            { key: 's', header: 'Status', render: (t) => <div className="flex gap-1"><StatusBadge status={t.status} />{t.reviewed && <Badge tone="violet">Reviewed</Badge>}</div> },
            { key: 'a', header: '', className: 'text-right', render: (t) => user.role === 'admin' && !t.reviewed && t.status !== 'completed' ? <Button size="sm" variant="ghost" title="Stop carrying this task over" onClick={() => review(t)}><CheckCheck className="h-4 w-4" /> Review</Button> : null },
          ]} />
      </TableCard>
    </>
  );
}

/* ------------------------------------ Weekly goals ------------------------------------ */
export function WeeklyGoalsMonitor() {
  const [f, set, setPage] = usePaged({ adminId: '', staffId: '', weekStart: '' });
  const { data, loading } = useFetch('/weekly-goals', { ...f, limit: 15 });
  return (
    <>
      <PageHeader title="Weekly Goals" description="Weekly objectives and progress for every staff member (Monday – Sunday)." />
      <TableCard>
        <FilterBar>
          <AdminSelect value={f.adminId} onChange={(v) => set({ adminId: v, staffId: '' })} />
          <StaffSelect value={f.staffId} onChange={(v) => set({ staffId: v })} adminId={f.adminId} />
          <FilterField label="Week containing"><Input type="date" value={f.weekStart} onChange={(e) => set({ weekStart: e.target.value })} /></FilterField>
          {data && f.weekStart && <Badge tone="blue">Average progress {data.progressPct}%</Badge>}
        </FilterBar>
        <DataTable loading={loading} rows={data?.items} page={data?.page} pages={data?.pages} total={data?.total} onPage={setPage}
          columns={[
            { key: 'w', header: 'Week of', render: (g) => fmtDayShort(g.weekStart) },
            { key: 'u', header: 'Staff', render: (g) => <span className="font-medium">{g.user?.name}</span> },
            { key: 't', header: 'Goal', render: (g) => <div className="max-w-[280px]"><div className="truncate font-medium">{g.title}</div><div className="truncate text-xs text-muted-foreground">{g.description}</div></div> },
            { key: 'td', header: 'Target', render: (g) => fmtDayShort(g.targetDate) },
            { key: 'k', header: 'Linked tasks', render: (g) => (g.taskStats?.total ? `${g.taskStats.completed}/${g.taskStats.total}` : '—') },
            { key: 'p', header: 'Progress', className: 'min-w-[150px]', render: (g) => <div className="flex items-center gap-2"><ProgressBar value={g.progress} tone={g.progress >= 100 ? 'green' : 'primary'} /><span className="w-9 text-xs font-medium tabular-nums">{g.progress}%</span></div> },
          ]} />
      </TableCard>
    </>
  );
}

const Block = ({ title, text }) => text ? <div><div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</div><p className="whitespace-pre-wrap text-sm">{text}</p></div> : null;

/* ------------------------------------- Daily reports ------------------------------------- */
export function DailyReportsMonitor() {
  const [f, set, setPage] = usePaged({ adminId: '', staffId: '', from: '', to: '', late: '' });
  const { data, loading } = useFetch('/daily-reports', { ...f, limit: 10 });
  const [view, setView] = useState(null);
  return (
    <>
      <PageHeader title="Daily Reports" description="End-of-day work reports submitted by staff." actions={<ExportButton type="daily-reports" params={{ staffId: f.staffId, from: f.from, to: f.to, adminId: f.adminId }} />} />
      <TableCard>
        <FilterBar>
          <AdminSelect value={f.adminId} onChange={(v) => set({ adminId: v, staffId: '' })} />
          <StaffSelect value={f.staffId} onChange={(v) => set({ staffId: v })} adminId={f.adminId} />
          <FilterField label="From"><Input type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} /></FilterField>
          <FilterField label="To"><Input type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} /></FilterField>
          <FilterField label="Timeliness"><Select value={f.late} onChange={(e) => set({ late: e.target.value })}><option value="">All</option><option value="true">Late only</option></Select></FilterField>
        </FilterBar>
        <DataTable loading={loading} rows={data?.items} page={data?.page} pages={data?.pages} total={data?.total} onPage={setPage}
          columns={[
            { key: 'd', header: 'Date', render: (r) => fmtDay(r.date) },
            { key: 'u', header: 'Staff', render: (r) => <span className="font-medium">{r.user?.name}</span> },
            { key: 'c', header: 'Completed work', render: (r) => <span className="line-clamp-1 max-w-[280px] text-muted-foreground">{r.completedWork}</span> },
            { key: 't', header: 'Tasks', render: (r) => (r.taskStats ? `${r.taskStats.completed}/${r.taskStats.total}` : '—') },
            { key: 's', header: 'Submitted', render: (r) => <div className="flex items-center gap-1 text-xs">{fmtDateTime(r.submittedAt)}{r.isLate && <Badge tone="amber">Late</Badge>}</div> },
            { key: 'a', header: '', className: 'text-right', render: (r) => <Button variant="ghost" size="icon" onClick={() => setView(r)} aria-label="View"><Eye className="h-4 w-4" /></Button> },
          ]} />
      </TableCard>
      <Modal open={!!view} onClose={() => setView(null)} size="lg" title={`${view?.user?.name} · ${view ? fmtDay(view.date) : ''}`} description={view ? `Submitted ${fmtDateTime(view.submittedAt)}${view.isLate ? ' (late)' : ''}` : ''}>
        {view && <div className="space-y-4">
          <Block title="Completed" text={view.completedWork} /><Block title="Pending" text={view.pendingWork} /><Block title="Could not complete" text={view.notCompletedWork} /><Block title="Reason" text={view.incompleteReason} /><Block title="Remarks" text={view.remarks} />
          {view.taskStats && <div className="flex flex-wrap gap-2 border-t border-border pt-3 text-xs"><Badge tone="green">{view.taskStats.completed} completed</Badge><Badge tone="blue">{view.taskStats.inProgress} in progress</Badge><Badge tone="gray">{view.taskStats.pending} pending</Badge><Badge tone="red">{view.taskStats.notCompleted} not completed</Badge></div>}
        </div>}
      </Modal>
    </>
  );
}

/* ------------------------------------ Weekly reports ------------------------------------ */
export function WeeklyReportsMonitor() {
  const [f, set, setPage] = usePaged({ adminId: '', staffId: '', weekStart: '' });
  const { data, loading } = useFetch('/weekly-reports', { ...f, limit: 10 });
  const [view, setView] = useState(null);
  return (
    <>
      <PageHeader title="Weekly Reports" description="Weekly summaries submitted by staff." />
      <TableCard>
        <FilterBar>
          <AdminSelect value={f.adminId} onChange={(v) => set({ adminId: v, staffId: '' })} />
          <StaffSelect value={f.staffId} onChange={(v) => set({ staffId: v })} adminId={f.adminId} />
          <FilterField label="Week containing"><Input type="date" value={f.weekStart} onChange={(e) => set({ weekStart: e.target.value })} /></FilterField>
        </FilterBar>
        <DataTable loading={loading} rows={data?.items} page={data?.page} pages={data?.pages} total={data?.total} onPage={setPage}
          columns={[
            { key: 'w', header: 'Week of', render: (r) => fmtDay(r.weekStart) },
            { key: 'u', header: 'Staff', render: (r) => <span className="font-medium">{r.user?.name}</span> },
            { key: 's', header: 'Summary', render: (r) => <span className="line-clamp-1 max-w-[300px] text-muted-foreground">{r.summary}</span> },
            { key: 'g', header: 'Goals', render: (r) => (r.goalStats ? `${r.goalStats.completed}/${r.goalStats.total} · ${r.goalStats.averageProgress}%` : '—') },
            { key: 't', header: 'Submitted', render: (r) => <span className="text-xs">{fmtDateTime(r.submittedAt)}</span> },
            { key: 'a', header: '', className: 'text-right', render: (r) => <Button variant="ghost" size="icon" onClick={() => setView(r)} aria-label="View"><Eye className="h-4 w-4" /></Button> },
          ]} />
      </TableCard>
      <Modal open={!!view} onClose={() => setView(null)} size="lg" title={`${view?.user?.name} · week of ${view ? fmtDayShort(view.weekStart) : ''}`}>
        {view && <div className="space-y-4"><Block title="Summary" text={view.summary} /><Block title="Achievements" text={view.achievements} /><Block title="Challenges" text={view.challenges} /><Block title="Next week" text={view.nextWeekPlan} /></div>}
      </Modal>
    </>
  );
}
