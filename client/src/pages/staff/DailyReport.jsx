import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Send, CheckCircle2, AlarmClock } from 'lucide-react';
import { PageHeader, StatusBadge } from '../../components/ui/Blocks';
import { Badge, Button, Card, CardBody, CardHeader, Field, Input, Skeleton, Textarea } from '../../components/ui';
import { useFetch } from '../../hooks/useFetch';
import { put } from '../../services/api';
import { errMsg, fmtDateTime, fmtDay, todayKey } from '../../utils/format';

const schema = z
  .object({
    completedWork: z.string().trim().min(3, 'Describe what you completed today'),
    pendingWork: z.string().optional(),
    notCompletedWork: z.string().optional(),
    incompleteReason: z.string().optional(),
    remarks: z.string().optional(),
  })
  .refine((d) => !d.notCompletedWork?.trim() || d.incompleteReason?.trim(), { path: ['incompleteReason'], message: 'Give a reason for the incomplete work' });

export default function DailyReport() {
  const [date, setDate] = useState(todayKey());
  const { data, loading, reload } = useFetch('/daily-reports/me', { date });
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!data) return;
    const r = data.report;
    const done = data.tasks.filter((t) => t.status === 'completed').map((t) => t.title).join('\n');
    const pend = data.tasks.filter((t) => t.status === 'pending' || t.status === 'in_progress').map((t) => t.title).join('\n');
    const miss = data.tasks.filter((t) => t.status === 'not_completed').map((t) => t.title).join('\n');
    reset(r ? { completedWork: r.completedWork, pendingWork: r.pendingWork, notCompletedWork: r.notCompletedWork, incompleteReason: r.incompleteReason, remarks: r.remarks } : { completedWork: done, pendingWork: pend, notCompletedWork: miss, incompleteReason: '', remarks: '' });
  }, [data, reset]);

  const submit = async (v) => {
    try {
      const { report } = await put('/daily-reports/me', { ...v, date });
      toast.success(report.isLate ? 'Report submitted (after the deadline)' : 'Daily report submitted');
      reload();
    } catch (e) { toast.error(errMsg(e)); }
  };
  const s = data?.taskStats;
  return (
    <>
      <PageHeader title="Daily Work Report" description={`Submit before ${data?.deadline || '—'} (lab time). Reports submitted later are marked as late.`} actions={<Input type="date" value={date} max={todayKey()} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-40" />} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={fmtDay(date)} action={data?.report ? <Badge tone={data.report.isLate ? 'amber' : 'green'}>{data.report.isLate ? <AlarmClock className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}{data.report.isLate ? 'Submitted late' : 'Submitted'}</Badge> : <Badge>Not submitted</Badge>} />
          <CardBody>
            {loading && !data ? <Skeleton className="h-64" /> : (
              <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
                <Field label="Work completed today" error={errors.completedWork?.message}><Textarea rows={4} {...register('completedWork')} placeholder="What did you finish today?" /></Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Work still pending"><Textarea rows={3} {...register('pendingWork')} placeholder="Items that will continue tomorrow" /></Field>
                  <Field label="Work you could not complete"><Textarea rows={3} {...register('notCompletedWork')} placeholder="Items that were blocked or skipped" /></Field>
                </div>
                <Field label="Reason for incomplete work" error={errors.incompleteReason?.message}><Textarea rows={2} {...register('incompleteReason')} placeholder="Why could this not be completed?" /></Field>
                <Field label="Additional remarks"><Textarea rows={2} {...register('remarks')} /></Field>
                <div className="flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">{data?.report ? `Last submitted ${fmtDateTime(data.report.submittedAt)}${data.report.editCount ? ` · edited ${data.report.editCount}×` : ''}` : 'Prefilled from your task list — edit as needed.'}</p>
                  <Button type="submit" loading={isSubmitting}><Send className="h-4 w-4" /> {data?.report ? 'Update report' : 'Submit report'}</Button>
                </div>
              </form>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Task summary" description="Snapshot taken when you submit" />
          <CardBody className="space-y-2 text-sm">
            {s && [['Total', s.total], ['Completed', s.completed], ['In progress', s.inProgress], ['Pending', s.pending], ['Not completed', s.notCompleted]].map(([k, v]) => (
              <div key={k} className="flex justify-between"><span className="text-muted-foreground">{k}</span><span className="font-medium">{v}</span></div>
            ))}
            {data?.tasks?.length > 0 && <div className="!mt-4 space-y-2 border-t border-border pt-3">{data.tasks.map((t) => <div key={t._id} className="flex items-center justify-between gap-2 text-xs"><span className="truncate">{t.title}</span><StatusBadge status={t.status} /></div>)}</div>}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
