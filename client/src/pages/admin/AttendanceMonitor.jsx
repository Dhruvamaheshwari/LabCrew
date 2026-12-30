import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { AlertTriangle, Download } from 'lucide-react';
import { AdminSelect, PageHeader, StaffSelect } from '../../components/ui/Blocks';
import { Avatar, Badge, Button, Card, CardHeader, Field, Input, Select as FormSelect, STATUS_TONE, Textarea } from '../../components/ui';
import { DataTable, FilterBar, FilterField, Select, TableCard } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { attendanceBadges } from '../staff/MyAttendance';
import { useFetch } from '../../hooks/useFetch';
import { patch } from '../../services/api';
import { useAuth } from '../../store/AppContext';
import { errMsg, fmtDay, fmtDuration, fmtTime, todayKey, workedHMS } from '../../utils/format';
import { ExportButton } from './Monitors';

function ReviewModal({ rec, onClose, onDone }) {
  const { register, handleSubmit, watch, formState: { isSubmitting } } = useForm({ defaultValues: { action: 'adjust', checkOutTime: '17:00', note: '' } });
  const action = watch('action');
  const submit = async (v) => {
    try {
      await patch(`/attendance/${rec._id}/review`, v.action === 'adjust' ? { action: 'adjust', checkOutTime: v.checkOutTime, note: v.note } : { action: 'dismiss', note: v.note });
      toast.success('Missed check-out reviewed'); onDone(); onClose();
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Modal open={!!rec} onClose={onClose} title="Review missed check-out" description={rec ? `${rec.user?.name} · ${fmtDay(rec.date)} · checked in ${fmtTime(rec.checkIn)}` : ''}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={handleSubmit(submit)} loading={isSubmitting}>Save review</Button></>}>
      <form className="space-y-4" onSubmit={handleSubmit(submit)}>
        <Field label="Resolution"><FormSelect {...register('action')}><option value="adjust">Set the actual check-out time</option><option value="dismiss">Dismiss (no hours credited)</option></FormSelect></Field>
        {action === 'adjust' && <Field label="Check-out time (lab time)" hint="Must be later than check-in, same day."><Input type="time" {...register('checkOutTime')} /></Field>}
        <Field label="Note"><Textarea rows={2} {...register('note')} placeholder="Reason / what the staff member told you" /></Field>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}

export default function AttendanceMonitor() {
  const { user } = useAuth();
  const [tab, setTab] = useState('board');
  const [date, setDate] = useState(todayKey());
  const [adminId, setAdminId] = useState('');
  const [f, setF] = useState({ page: 1, staffId: '', from: '', to: '', status: '' });
  const [review, setReview] = useState(null);
  const board = useFetch('/attendance/board', { date, adminId }, { enabled: tab === 'board' });
  const list = useFetch('/attendance', { ...f, adminId, limit: 12 }, { enabled: tab === 'records' });
  const missed = useFetch('/attendance', { status: 'missed', limit: 50, adminId }, { enabled: tab === 'missed' });
  const set = (p) => setF((x) => ({ ...x, page: 1, ...p }));
  const s = board.data?.summary;
  const reload = () => { board.reload(); list.reload(); missed.reload(); };
  const pending = missed.data?.items?.filter((r) => r.review?.status === 'pending') ?? [];

  const tabs = [['board', 'Daily board'], ['records', 'All records'], ['missed', 'Missed check-outs']];
  return (
    <>
      <PageHeader title={user.role === 'admin' ? 'Attendance Management' : 'Attendance Reports'} description="Check-in / check-out times, working hours, late arrivals and early departures against the configured office timings."
        actions={<ExportButton type="attendance" params={{ staffId: f.staffId, from: f.from, to: f.to, adminId }} />} />
      <div className="mb-4 inline-flex rounded-lg border border-border bg-muted/50 p-1">
        {tabs.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`rounded-md px-3 py-1.5 text-xs font-medium ${tab === k ? 'bg-card shadow-sm' : 'text-muted-foreground'}`}>{l}</button>)}
      </div>

      {tab === 'board' && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[['Present', s?.present, 'green'], ['Working now', s?.working, 'blue'], ['Late', s?.late, 'amber'], ['Absent', s?.absent, 'red']].map(([k, v, t]) => (
              <Card key={k} className="p-4"><div className="text-2xl font-semibold">{v ?? '—'}</div><Badge tone={t} className="mt-1">{k}</Badge></Card>
            ))}
          </div>
          <TableCard>
            <FilterBar>
              <FilterField label="Date"><Input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></FilterField>
              <AdminSelect value={adminId} onChange={setAdminId} />
              {board.data && !board.data.isWorkday && <Badge tone="gray">Not a working day</Badge>}
            </FilterBar>
            <DataTable loading={board.loading} rows={board.data?.rows?.map((r) => ({ ...r, _id: r.user._id }))} dense
              columns={[
                { key: 'n', header: 'Staff', render: (r) => <div className="flex items-center gap-3"><Avatar name={r.user.name} /><div><div className="font-medium">{r.user.name}</div><div className="text-xs text-muted-foreground">{r.user.designation || `@${r.user.username}`}</div></div></div> },
                { key: 's', header: 'Status', render: (r) => <Badge tone={STATUS_TONE[r.status]}>{r.status === 'working' ? 'Working' : r.status[0].toUpperCase() + r.status.slice(1)}</Badge> },
                { key: 'i', header: 'Check-in', render: (r) => fmtTime(r.attendance?.checkIn) },
                { key: 'o', header: 'Check-out', render: (r) => fmtTime(r.attendance?.checkOut) },
                { key: 'h', header: 'Hours (HH:MM:SS)', render: (r) => workedHMS(r.attendance) },
                { key: 'f', header: 'Flags', render: (r) => (r.attendance ? attendanceBadges(r.attendance) : null) },
              ]} />
          </TableCard>
        </>
      )}

      {tab === 'records' && (
        <TableCard>
          <FilterBar>
            <AdminSelect value={adminId} onChange={(v) => { setAdminId(v); set({ staffId: '' }); }} />
            <StaffSelect value={f.staffId} onChange={(v) => set({ staffId: v })} adminId={adminId} />
            <FilterField label="From"><Input type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} /></FilterField>
            <FilterField label="To"><Input type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} /></FilterField>
            <FilterField label="Show"><Select value={f.status} onChange={(e) => set({ status: e.target.value })}><option value="">All</option><option value="late">Late arrivals</option><option value="early">Early departures</option><option value="working">Currently working</option><option value="missed">Missed check-outs</option></Select></FilterField>
          </FilterBar>
          {list.data?.summary && <div className="flex flex-wrap gap-4 border-b border-border px-5 py-2 text-xs text-muted-foreground"><span>Total hours: <b className="text-foreground">{fmtDuration(list.data.summary.minutes)}</b></span><span>Late: <b className="text-foreground">{list.data.summary.late}</b></span><span>Early leave: <b className="text-foreground">{list.data.summary.early}</b></span><span>Missed check-outs: <b className="text-foreground">{list.data.summary.missed}</b></span></div>}
          <DataTable loading={list.loading} rows={list.data?.items} page={list.data?.page} pages={list.data?.pages} total={list.data?.total} onPage={(page) => setF((x) => ({ ...x, page }))}
            columns={[
              { key: 'd', header: 'Date', render: (r) => <span className="font-medium">{fmtDay(r.date)}</span> },
              { key: 'n', header: 'Staff', render: (r) => r.user?.name },
              { key: 'i', header: 'In', render: (r) => fmtTime(r.checkIn) },
              { key: 'o', header: 'Out', render: (r) => fmtTime(r.checkOut) },
              { key: 'h', header: 'Hours (HH:MM:SS)', render: (r) => workedHMS(r) },
              { key: 's', header: 'Flags', render: attendanceBadges },
            ]} />
        </TableCard>
      )}

      {tab === 'missed' && (
        <Card className="overflow-hidden">
          <CardHeader title="Missed check-outs" description={user.role === 'admin' ? 'Staff who checked in but never checked out. Set the real check-out time or dismiss.' : 'Awaiting review by the responsible Admin.'} />
          <DataTable loading={missed.loading} rows={missed.data?.items}
            empty={<div className="flex flex-col items-center py-12 text-sm text-muted-foreground"><AlertTriangle className="mb-2 h-5 w-5" />No missed check-outs 🎉</div>}
            columns={[
              { key: 'd', header: 'Date', render: (r) => fmtDay(r.date) },
              { key: 'n', header: 'Staff', render: (r) => r.user?.name },
              { key: 'i', header: 'Check-in', render: (r) => fmtTime(r.checkIn) },
              { key: 's', header: 'Review', render: (r) => <Badge tone={r.review.status === 'pending' ? 'amber' : 'green'}>{r.review.status}</Badge> },
              { key: 'o', header: 'Resolved check-out', render: (r) => fmtTime(r.checkOut) },
              { key: 'a', header: '', className: 'text-right', render: (r) => r.review.status === 'pending' && user.role === 'admin' ? <Button size="sm" onClick={() => setReview(r)}>Review</Button> : null },
            ]} />
          {pending.length === 0 && missed.data?.items?.length > 0 && null}
        </Card>
      )}
      <ReviewModal rec={review} onClose={() => setReview(null)} onDone={reload} />
    </>
  );
}
