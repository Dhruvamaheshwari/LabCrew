import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { PageHeader } from '../../components/ui/Blocks';
import { Button, Card, CardBody, CardHeader, Field, Input, Skeleton } from '../../components/ui';
import { put } from '../../services/api';
import { useAuth } from '../../store/AppContext';
import { setLabTimezone, errMsg } from '../../utils/format';

const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [7, 'Sun']];
const tz = Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : ['Asia/Kolkata', 'UTC'];
const schema = z.object({
  labName: z.string().trim().min(2).max(80),
  timezone: z.string().min(1),
  workStart: z.string().min(1), workEnd: z.string().min(1), reportDeadline: z.string().min(1),
  lateGraceMinutes: z.coerce.number().int().min(0).max(240),
  earlyLeaveGraceMinutes: z.coerce.number().int().min(0).max(240),
  workingDays: z.array(z.coerce.number()).min(1, 'Choose at least one working day'),
}).refine((d) => d.workStart < d.workEnd, { path: ['workEnd'], message: 'Must be after start time' });

export default function SystemSettings() {
  const { settings, setSettings } = useAuth();
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });
  useEffect(() => { if (settings) reset({ ...settings, workingDays: settings.workingDays.map(String) }); }, [settings, reset]);
  const submit = async (v) => {
    try {
      const { settings: s } = await put('/settings', { ...v, workingDays: v.workingDays.map(Number) });
      setSettings(s); setLabTimezone(s.timezone); toast.success('Settings saved');
    } catch (e) { toast.error(errMsg(e)); }
  };
  if (!settings) return <Skeleton className="h-96" />;
  return (
    <>
      <PageHeader title="System Settings" description="Office timings and rules used for attendance, lateness and report deadlines. All timestamps are stored in UTC and shown in the lab timezone." />
      <form onSubmit={handleSubmit(submit)} noValidate className="grid max-w-4xl gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Lab" />
          <CardBody className="space-y-4">
            <Field label="Lab name" error={errors.labName?.message}><Input {...register('labName')} /></Field>
            <Field label="Timezone" error={errors.timezone?.message} hint="IANA name, e.g. Asia/Kolkata">
              <Input list="tzlist" {...register('timezone')} /><datalist id="tzlist">{tz.map((z) => <option key={z} value={z} />)}</datalist>
            </Field>
            <Field label="Working days" error={errors.workingDays?.message}>
              <div className="flex flex-wrap gap-2">{DAYS.map(([n, l]) => (
                <label key={n} className="flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs has-[:checked]:border-primary has-[:checked]:bg-primary/10"><input type="checkbox" value={String(n)} className="accent-[hsl(var(--primary))]" {...register('workingDays')} />{l}</label>
              ))}</div>
            </Field>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Office timings" />
          <CardBody className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Work starts" error={errors.workStart?.message}><Input type="time" {...register('workStart')} /></Field>
              <Field label="Work ends" error={errors.workEnd?.message}><Input type="time" {...register('workEnd')} /></Field>
              <Field label="Late grace (min)" error={errors.lateGraceMinutes?.message}><Input type="number" min="0" {...register('lateGraceMinutes')} /></Field>
              <Field label="Early-leave grace (min)" error={errors.earlyLeaveGraceMinutes?.message}><Input type="number" min="0" {...register('earlyLeaveGraceMinutes')} /></Field>
            </div>
            <Field label="Daily report deadline" error={errors.reportDeadline?.message} hint="Reports submitted after this time are flagged late."><Input type="time" {...register('reportDeadline')} /></Field>
          </CardBody>
        </Card>
        <div className="lg:col-span-2"><Button type="submit" loading={isSubmitting}>Save settings</Button></div>
      </form>
    </>
  );
}
