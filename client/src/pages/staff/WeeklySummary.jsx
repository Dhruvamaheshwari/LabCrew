import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Send, ChevronLeft, ChevronRight } from 'lucide-react';
import { PageHeader } from '../../components/ui/Blocks';
import { Badge, Button, Card, CardBody, CardHeader, Field, ProgressBar, Skeleton, Textarea } from '../../components/ui';
import { useFetch } from '../../hooks/useFetch';
import { put } from '../../services/api';
import { addDays, errMsg, fmtDateTime, fmtDay, todayKey, weekStart } from '../../utils/format';

const schema = z.object({ summary: z.string().trim().min(5, 'Write a short summary of your week'), achievements: z.string().optional(), challenges: z.string().optional(), nextWeekPlan: z.string().optional() });

export default function WeeklySummary() {
  const [ws, setWs] = useState(weekStart(todayKey()));
  const { data, loading, reload } = useFetch('/weekly-reports/me', { weekStart: ws });
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });
  useEffect(() => { if (data) reset(data.report ? { summary: data.report.summary, achievements: data.report.achievements, challenges: data.report.challenges, nextWeekPlan: data.report.nextWeekPlan } : { summary: '', achievements: '', challenges: '', nextWeekPlan: '' }); }, [data, reset]);
  const submit = async (v) => {
    try { await put('/weekly-reports/me', { ...v, weekStart: ws }); toast.success('Weekly summary saved'); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  const gs = data?.goalStats;
  const future = ws > weekStart(todayKey());
  return (
    <>
      <PageHeader title="Weekly Summary" description="Wrap up your week: what went well, what didn't, and what's next." />
      <div className="mb-4 flex items-center gap-2">
        <Button variant="outline" size="icon" onClick={() => setWs(addDays(ws, -7))}><ChevronLeft className="h-4 w-4" /></Button>
        <div className="min-w-[210px] text-center font-medium">{fmtDay(ws, { day: 'numeric', month: 'short' })} – {fmtDay(addDays(ws, 6), { day: 'numeric', month: 'short', year: 'numeric' })}</div>
        <Button variant="outline" size="icon" onClick={() => setWs(addDays(ws, 7))}><ChevronRight className="h-4 w-4" /></Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Summary" action={data?.report ? <Badge tone="green">Submitted</Badge> : <Badge>Not submitted</Badge>} />
          <CardBody>
            {loading && !data ? <Skeleton className="h-64" /> : (
              <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
                <Field label="Weekly summary" error={errors.summary?.message}><Textarea rows={4} {...register('summary')} /></Field>
                <Field label="Key achievements"><Textarea rows={3} {...register('achievements')} /></Field>
                <Field label="Challenges faced"><Textarea rows={3} {...register('challenges')} /></Field>
                <Field label="Plan for next week"><Textarea rows={3} {...register('nextWeekPlan')} /></Field>
                <div className="flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">{data?.report ? `Last saved ${fmtDateTime(data.report.submittedAt)}` : ''}</p>
                  <Button type="submit" loading={isSubmitting} disabled={future}><Send className="h-4 w-4" /> {data?.report ? 'Update summary' : 'Submit summary'}</Button>
                </div>
              </form>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Goals this week" />
          <CardBody className="space-y-4 text-sm">
            <div><div className="mb-1 flex justify-between text-xs"><span className="text-muted-foreground">Average progress</span><b>{gs?.averageProgress ?? 0}%</b></div><ProgressBar value={gs?.averageProgress} tone="green" /></div>
            <div className="text-xs text-muted-foreground">{gs?.completed ?? 0} of {gs?.total ?? 0} goals completed</div>
            <div className="space-y-2 border-t border-border pt-3">
              {data?.goals?.map((g) => <div key={g._id} className="flex items-center justify-between gap-2 text-xs"><span className="truncate">{g.title}</span><b>{g.progress}%</b></div>)}
              {!data?.goals?.length && <p className="text-xs text-muted-foreground">No goals were set for this week.</p>}
            </div>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
