import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Plus, ChevronLeft, ChevronRight, Pencil, Trash2, RefreshCw, CalendarRange } from 'lucide-react';
import { PageHeader } from '../../components/ui/Blocks';
import { Badge, Button, Card, CardBody, EmptyState, Field, Input, ProgressBar, Skeleton, Textarea } from '../../components/ui';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';
import { useFetch } from '../../hooks/useFetch';
import { del, patch, post } from '../../services/api';
import { addDays, errMsg, fmtDay, fmtDayShort, todayKey, weekStart } from '../../utils/format';

const schema = z.object({ title: z.string().trim().min(2, 'Title is required').max(140), description: z.string().max(1500).optional(), targetDate: z.string().min(1, 'Pick a target date') });

function GoalModal({ open, onClose, goal, weekStartKey, onSaved }) {
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });
  useEffect(() => { if (open) reset(goal ? { title: goal.title, description: goal.description, targetDate: goal.targetDate } : { title: '', description: '', targetDate: addDays(weekStartKey, 4) }); }, [open, goal, weekStartKey, reset]);
  const submit = async (v) => {
    try {
      if (goal) await patch(`/weekly-goals/${goal._id}`, v); else await post('/weekly-goals', { ...v, weekStart: weekStartKey });
      toast.success(goal ? 'Goal updated' : 'Goal created');
      onSaved(); onClose();
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Modal open={open} onClose={onClose} title={goal ? 'Edit weekly goal' : 'New weekly goal'} description={`Week of ${fmtDay(weekStartKey, { day: 'numeric', month: 'long' })}`}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={handleSubmit(submit)} loading={isSubmitting}>Save</Button></>}>
      <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
        <Field label="Goal title" error={errors.title?.message}><Input autoFocus {...register('title')} /></Field>
        <Field label="Description"><Textarea {...register('description')} /></Field>
        <Field label="Target completion date" error={errors.targetDate?.message}><Input type="date" min={weekStartKey} {...register('targetDate')} /></Field>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}

function GoalCard({ g, onChange, onEdit, onDelete }) {
  const [val, setVal] = useState(g.progress);
  useEffect(() => setVal(g.progress), [g.progress]);
  const save = async (p) => {
    try { await patch(`/weekly-goals/${g._id}`, { progress: p }); onChange(); } catch (e) { toast.error(errMsg(e)); }
  };
  const ts = g.taskStats;
  return (
    <Card>
      <CardBody>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-semibold">{g.title}</h3>
            {g.description && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{g.description}</p>}
          </div>
          <div className="flex shrink-0">
            <Button variant="ghost" size="icon" onClick={() => onEdit(g)} aria-label="Edit"><Pencil className="h-4 w-4" /></Button>
            <Button variant="ghost" size="icon" onClick={() => onDelete(g)} aria-label="Delete"><Trash2 className="h-4 w-4 text-destructive" /></Button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <Badge tone={g.status === 'completed' ? 'green' : g.status === 'in_progress' ? 'blue' : 'gray'}>{g.status.replace('_', ' ')}</Badge>
          <span className="text-muted-foreground">Target {fmtDayShort(g.targetDate)}</span>
          {ts?.total > 0 && <span className="text-muted-foreground">· {ts.completed}/{ts.total} linked tasks done</span>}
        </div>
        <div className="mt-4 flex items-center gap-3">
          <ProgressBar value={val} tone={val >= 100 ? 'green' : 'primary'} />
          <span className="w-10 text-right text-sm font-semibold tabular-nums">{val}%</span>
        </div>
        <input type="range" min="0" max="100" step="5" value={val} onChange={(e) => setVal(Number(e.target.value))} onMouseUp={() => val !== g.progress && save(val)} onTouchEnd={() => val !== g.progress && save(val)} onKeyUp={() => val !== g.progress && save(val)} className="mt-2 w-full accent-[hsl(var(--primary))]" aria-label="Progress" />
        {ts?.suggestedProgress != null && ts.suggestedProgress !== g.progress && (
          <button onClick={() => save(ts.suggestedProgress)} className="mt-1 inline-flex items-center gap-1 text-xs text-primary hover:underline"><RefreshCw className="h-3 w-3" /> Sync from linked tasks ({ts.suggestedProgress}%)</button>
        )}
      </CardBody>
    </Card>
  );
}

export default function WeeklyGoals() {
  const [ws, setWs] = useState(weekStart(todayKey()));
  const { data, loading, reload } = useFetch('/weekly-goals/me', { weekStart: ws });
  const [modal, setModal] = useState({ open: false, goal: null });
  const [delGoal, setDelGoal] = useState(null);
  const current = ws === weekStart(todayKey());
  const confirmDelete = async () => {
    try { await del(`/weekly-goals/${delGoal._id}`); toast.success('Goal deleted'); setDelGoal(null); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <>
      <PageHeader title="Weekly Goals" description="Set goals at the start of the week (Monday – Sunday) and track progress."
        actions={<Button onClick={() => setModal({ open: true, goal: null })}><Plus className="h-4 w-4" /> Add goal</Button>} />
      <Card className="mb-4">
        <CardBody className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={() => setWs(addDays(ws, -7))} aria-label="Previous week"><ChevronLeft className="h-4 w-4" /></Button>
            <div className="min-w-[200px] text-center"><div className="font-medium">{fmtDay(ws, { day: 'numeric', month: 'short' })} – {fmtDay(addDays(ws, 6), { day: 'numeric', month: 'short', year: 'numeric' })}</div><div className="text-xs text-muted-foreground">{current ? 'This week' : 'Other week'}</div></div>
            <Button variant="outline" size="icon" onClick={() => setWs(addDays(ws, 7))} aria-label="Next week"><ChevronRight className="h-4 w-4" /></Button>
            {!current && <Button variant="ghost" size="sm" onClick={() => setWs(weekStart(todayKey()))}>This week</Button>}
          </div>
          <div className="w-full max-w-xs">
            <div className="mb-1 flex justify-between text-xs"><span className="text-muted-foreground">Weekly progress</span><b>{data?.progressPct ?? 0}%</b></div>
            <ProgressBar value={data?.progressPct} tone="green" />
          </div>
        </CardBody>
      </Card>
      {loading && !data ? <div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-40" /><Skeleton className="h-40" /></div> : data?.goals?.length ? (
        <div className="grid gap-4 md:grid-cols-2">{data.goals.map((g) => <GoalCard key={g._id} g={g} onChange={reload} onEdit={(x) => setModal({ open: true, goal: x })} onDelete={setDelGoal} />)}</div>
      ) : (
        <Card><EmptyState icon={CalendarRange} title="No goals for this week" description="Add the goals you want to achieve this week, then link your daily tasks to them." action={<Button onClick={() => setModal({ open: true, goal: null })}><Plus className="h-4 w-4" /> Add goal</Button>} /></Card>
      )}
      <GoalModal open={modal.open} goal={modal.goal} weekStartKey={ws} onClose={() => setModal({ open: false, goal: null })} onSaved={reload} />
      <ConfirmDialog open={!!delGoal} onClose={() => setDelGoal(null)} onConfirm={confirmDelete} danger title="Delete goal?" message="Linked daily tasks will be kept but unlinked." confirmLabel="Delete" />
    </>
  );
}
