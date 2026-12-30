import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Clock, History, ListChecks } from 'lucide-react';
import { PageHeader, StatusBadge } from '../../components/ui/Blocks';
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, Field, Input, PRIORITY_TONE, ProgressBar, Select, Skeleton, Textarea } from '../../components/ui';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';
import { useFetch } from '../../hooks/useFetch';
import { del, patch, post, put } from '../../services/api';
import { addDays, errMsg, fmtDay, STATUS_LABEL, todayKey } from '../../utils/format';

const schema = z.object({
  title: z.string().trim().min(2, 'Give the task a title').max(140),
  description: z.string().max(1500).optional(),
  priority: z.enum(['low', 'medium', 'high']),
  expectedCompletionTime: z.string().optional(),
  weeklyGoal: z.string().optional(),
});

function TaskModal({ open, onClose, task, date, onSaved, weeklyGoals }) {
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { priority: 'medium' } });
  useEffect(() => {
    if (open) reset(task ? { title: task.title, description: task.description || '', priority: task.priority, expectedCompletionTime: task.expectedCompletionTime || '', weeklyGoal: task.weeklyGoal?._id || task.weeklyGoal || '' } : { title: '', description: '', priority: 'medium', expectedCompletionTime: '', weeklyGoal: '' });
  }, [open, task, reset]);
  const submit = async (v) => {
    try {
      const body = { ...v, expectedCompletionTime: v.expectedCompletionTime || '', weeklyGoal: v.weeklyGoal || null };
      if (task) await patch(`/tasks/${task._id}`, body); else await post('/tasks', { ...body, date });
      toast.success(task ? 'Task updated' : 'Task added');
      onSaved(); onClose();
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Modal open={open} onClose={onClose} title={task ? 'Edit task' : 'Add task'} description={fmtDay(date)}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={handleSubmit(submit)} loading={isSubmitting}>{task ? 'Save changes' : 'Add task'}</Button></>}>
      <form className="space-y-4" onSubmit={handleSubmit(submit)} noValidate>
        <Field label="Task title" error={errors.title?.message}><Input autoFocus {...register('title')} placeholder="e.g. Re-image Room 2 PCs" /></Field>
        <Field label="Description" error={errors.description?.message}><Textarea {...register('description')} placeholder="Details, steps, notes…" /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Priority"><Select {...register('priority')}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></Select></Field>
          <Field label="Expected completion time"><Input type="time" {...register('expectedCompletionTime')} /></Field>
        </div>
        <Field label="Link to weekly goal" hint={weeklyGoals?.length ? undefined : 'Create weekly goals first to link tasks to them.'}>
          <Select {...register('weeklyGoal')}><option value="">— None —</option>{weeklyGoals?.map((g) => <option key={g._id} value={g._id}>{g.title}</option>)}</Select>
        </Field>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}

function TaskRow({ t, onChange, onEdit, onDelete, carry, today }) {
  const setStatus = async (status) => {
    try { await patch(`/tasks/${t._id}`, { status }); onChange(); } catch (e) { toast.error(errMsg(e)); }
  };
  const canDelete = t.date >= today && t.status !== 'completed';
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={t.status === 'completed' ? 'font-medium text-muted-foreground line-through' : 'font-medium'}>{t.title}</span>
          <Badge tone={PRIORITY_TONE[t.priority]}>{t.priority}</Badge>
          {carry && <Badge tone="violet"><History className="h-3 w-3" /> from {fmtDay(t.date, { day: '2-digit', month: 'short' })}</Badge>}
          {t.weeklyGoal?.title && <Badge tone="blue">🎯 {t.weeklyGoal.title}</Badge>}
        </div>
        {t.description && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{t.description}</p>}
        {t.expectedCompletionTime && <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Clock className="h-3 w-3" /> Expected by {t.expectedCompletionTime}</p>}
      </div>
      <div className="flex items-center gap-2">
        <Select value={t.status} onChange={(e) => setStatus(e.target.value)} className="h-8 w-40 text-xs" aria-label="Task status">
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Button variant="ghost" size="icon" onClick={() => onEdit(t)} aria-label="Edit"><Pencil className="h-4 w-4" /></Button>
        {canDelete && <Button variant="ghost" size="icon" onClick={() => onDelete(t)} aria-label="Delete"><Trash2 className="h-4 w-4 text-destructive" /></Button>}
      </div>
    </li>
  );
}

export default function DailyGoals() {
  const today = todayKey();
  const [date, setDate] = useState(today);
  const board = useFetch('/tasks/board', { date });
  const wg = useFetch('/weekly-goals/me', { weekStart: date });
  const [modal, setModal] = useState({ open: false, task: null });
  const [delTask, setDelTask] = useState(null);
  const [objective, setObjective] = useState('');
  const [savingObj, setSavingObj] = useState(false);
  useEffect(() => { setObjective(board.data?.goal?.objective || ''); }, [board.data]);

  const stats = board.data?.stats;
  const pct = stats?.total ? Math.round((stats.completed / stats.total) * 100) : 0;
  const isPast = date < today;

  const saveObjective = async () => {
    setSavingObj(true);
    try { await put('/tasks/goal', { date, objective }); toast.success('Daily goal saved'); board.reload(); } catch (e) { toast.error(errMsg(e)); } finally { setSavingObj(false); }
  };
  const confirmDelete = async () => {
    try { await del(`/tasks/${delTask._id}`); toast.success('Task deleted'); setDelTask(null); board.reload(); } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <>
      <PageHeader
        title="Daily Goals"
        description="Plan your day, add tasks and keep their status up to date."
        actions={
          <>
            <Input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-40" />
            <Button variant="outline" onClick={() => setDate(addDays(today, 1))}>Plan tomorrow</Button>
            <Button onClick={() => setModal({ open: true, task: null })} disabled={isPast}><Plus className="h-4 w-4" /> Add task</Button>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={`Today's objective`} description={fmtDay(date)} />
          <CardBody className="space-y-3">
            <Textarea rows={2} value={objective} onChange={(e) => setObjective(e.target.value)} placeholder="What is the main goal for this day?" />
            <div className="flex justify-end"><Button size="sm" variant="outline" onClick={saveObjective} loading={savingObj}>Save objective</Button></div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Progress" />
          <CardBody>
            {board.loading && !board.data ? <Skeleton className="h-16" /> : (
              <>
                <div className="flex items-end justify-between"><span className="text-3xl font-semibold">{pct}%</span><span className="text-xs text-muted-foreground">{stats?.completed}/{stats?.total} done</span></div>
                <ProgressBar value={pct} tone="green" className="mt-3" />
                <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                  <Badge tone="blue">{stats?.inProgress} in progress</Badge><Badge tone="gray">{stats?.pending} pending</Badge><Badge tone="red">{stats?.notCompleted} not completed</Badge>
                </div>
              </>
            )}
          </CardBody>
        </Card>
      </div>

      {board.data?.carryOver?.length > 0 && (
        <Card className="mt-4 border-violet-500/30">
          <CardHeader title="Carried over" description="Unfinished tasks from earlier days stay here until completed or reviewed by your Admin." />
          <ul className="divide-y divide-border">
            {board.data.carryOver.map((t) => <TaskRow key={t._id} t={t} carry today={today} onChange={board.reload} onEdit={(x) => setModal({ open: true, task: x })} onDelete={setDelTask} />)}
          </ul>
        </Card>
      )}

      <Card className="mt-4">
        <CardHeader title={`Tasks · ${fmtDay(date, { weekday: 'long', day: 'numeric', month: 'long' })}`} />
        {board.loading && !board.data ? <div className="space-y-3 p-5"><Skeleton className="h-10" /><Skeleton className="h-10" /></div> : board.data?.tasks?.length ? (
          <ul className="divide-y divide-border">
            {board.data.tasks.map((t) => <TaskRow key={t._id} t={t} today={today} onChange={() => { board.reload(); wg.reload(); }} onEdit={(x) => setModal({ open: true, task: x })} onDelete={setDelTask} />)}
          </ul>
        ) : (
          <EmptyState icon={ListChecks} title="No tasks for this day" description={isPast ? 'Tasks cannot be added to past days.' : 'Add your first task to start planning.'} action={!isPast && <Button onClick={() => setModal({ open: true, task: null })}><Plus className="h-4 w-4" /> Add task</Button>} />
        )}
      </Card>

      <TaskModal open={modal.open} task={modal.task} date={modal.task?.date || date} weeklyGoals={wg.data?.goals} onClose={() => setModal({ open: false, task: null })} onSaved={board.reload} />
      <ConfirmDialog open={!!delTask} onClose={() => setDelTask(null)} onConfirm={confirmDelete} danger title="Delete task?" message={`"${delTask?.title}" will be removed.`} confirmLabel="Delete" />
    </>
  );
}
export { StatusBadge };
