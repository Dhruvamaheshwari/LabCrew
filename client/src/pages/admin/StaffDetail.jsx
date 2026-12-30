import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ArrowLeft, CheckCircle2, Hourglass, ListTodo, Loader, Timer, Trophy } from 'lucide-react';
import { PageHeader, StatCard, StatusBadge, useBase } from '../../components/ui/Blocks';
import { Avatar, Badge, Card, CardBody, CardHeader, EmptyState, ErrorState, ProgressBar, PRIORITY_TONE, Skeleton } from '../../components/ui';
import SalaryBreakdown from '../../components/SalaryBreakdown';
import { Button } from '../../components/ui';
import { HoursChart, StatusDonut, TaskTrendChart } from '../../components/charts/Charts';
import { useFetch } from '../../hooks/useFetch';
import { fmtDay, fmtMonth, fmtTime, monthKey, shiftMonth, workedHMS } from '../../utils/format';

export default function StaffDetail() {
  const { id } = useParams();
  const base = useBase();
  const { data, loading, error, reload } = useFetch(`/analytics/staff/${id}`);
  const [month, setMonth] = useState(monthKey());
  const salary = useFetch(`/salary/staff/${id}`, { month });
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const L = loading && !data;
  const a = data?.analytics;
  const p = data?.performance;
  const t = a?.tasksToday;
  return (
    <>
      <Link to={`${base}/staff`} className="mb-3 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="h-3 w-3" /> Back to staff</Link>
      <PageHeader
        title={data?.staff?.name || 'Staff member'}
        description={data ? `@${data.staff.username} · ${data.staff.designation || 'No designation'}${data.staff.phone ? ` · ${data.staff.phone}` : ''}` : ''}
        actions={data && <Badge tone={data.staff.isActive ? 'green' : 'gray'}>{data.staff.isActive ? 'Active' : 'Inactive'}</Badge>}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Performance score" value={p?.score ?? '—'} hint="Last 30 days" icon={Trophy} loading={L} />
        <StatCard label="Today's tasks" value={t?.total} icon={ListTodo} tone="blue" loading={L} hint={`${t?.completed ?? 0} completed`} />
        <StatCard label="Attendance (30d)" value={`${a?.monthSummary.attendancePct ?? 0}%`} icon={CheckCircle2} tone="green" loading={L} hint={`${a?.monthSummary.daysPresent ?? 0}/${a?.monthSummary.workdays ?? 0} days`} />
        <StatCard label="Hours this week" value={`${a?.weekTotalHours ?? 0}h`} icon={Timer} tone="amber" loading={L} />
      </div>
      <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="text-base font-semibold">Salary</h2><p className="text-xs text-muted-foreground">Monthly salary, absences, late arrival and early-leave deductions</p></div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft className="h-4 w-4" /></Button>
          <span className="min-w-[120px] text-center text-sm font-medium">{fmtMonth(month)}</span>
          <Button variant="outline" size="icon" disabled={month >= monthKey()} onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight className="h-4 w-4" /></Button>
          {base === '/admin' && <Link to="/admin/salary"><Button variant="soft" size="sm">Edit salary</Button></Link>}
        </div>
      </div>
      {salary.error ? <ErrorState message={salary.error} onRetry={salary.reload} /> : <SalaryBreakdown d={salary.data} loading={salary.loading} />}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card><CardHeader title="Today's task status" /><CardBody><StatusDonut completed={t?.completed} inProgress={t?.inProgress} pending={t?.pending} notCompleted={t?.notCompleted} /></CardBody></Card>
        <Card><CardHeader title="Working hours" description="This week" /><CardBody><HoursChart data={a?.weekHours} /></CardBody></Card>
        <Card>
          <CardHeader title="Weekly goals" description="Current week" />
          <CardBody>{L ? <Skeleton className="h-20" /> : <><div className="text-3xl font-semibold">{a?.weeklyProgress}%</div><ProgressBar value={a?.weeklyProgress} className="mt-3" tone="green" /><p className="mt-2 text-xs text-muted-foreground">{a?.weeklyGoalCount} goal(s) · {a?.carryOverCount} carried-over task(s)</p></>}</CardBody>
        </Card>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card><CardHeader title="Task trend" description="Last 14 days" /><CardBody><TaskTrendChart data={a?.taskTrend} /></CardBody></Card>
        <Card>
          <CardHeader title="Performance breakdown" description="Last 30 days" />
          <CardBody className="space-y-3 text-sm">
            {p ? [['Attendance', `${p.attendanceDays}/${p.workdays} days (${p.attendancePct}%)`], ['Total hours', `${p.hours}h · avg ${p.avgHours}h/day`], ['Late arrivals', p.late], ['Early departures', p.earlyLeave], ['Missed check-outs', p.missedCheckouts], ['Tasks completed', `${p.tasksCompleted}/${p.tasksTotal} (${p.taskPct}%)`], ['Daily reports', `${p.reportsSubmitted} (${p.reportsLate} late)`]].map(([k, v]) => (
              <div key={k} className="flex justify-between"><span className="text-muted-foreground">{k}</span><span className="font-medium">{v}</span></div>
            )) : <Skeleton className="h-40" />}
          </CardBody>
        </Card>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Open tasks" description="Pending, in progress or not completed — until completed or reviewed" />
          {data?.openTasks?.length ? <ul className="divide-y divide-border">{data.openTasks.map((x) => (
            <li key={x._id} className="flex items-center justify-between gap-2 px-5 py-2.5"><div className="min-w-0"><div className="truncate font-medium">{x.title}</div><div className="text-xs text-muted-foreground">{fmtDay(x.date, { day: '2-digit', month: 'short' })}</div></div><div className="flex gap-1"><Badge tone={PRIORITY_TONE[x.priority]}>{x.priority}</Badge><StatusBadge status={x.status} /></div></li>
          ))}</ul> : <EmptyState icon={Hourglass} title="No open tasks" />}
        </Card>
        <Card>
          <CardHeader title="Recent attendance" />
          {data?.lastAttendance?.length ? <ul className="divide-y divide-border">{data.lastAttendance.map((r) => (
            <li key={r._id} className="flex items-center justify-between gap-2 px-5 py-2.5 text-sm"><span className="font-medium">{fmtDay(r.date, { weekday: 'short', day: '2-digit', month: 'short' })}</span><span className="text-xs text-muted-foreground">{fmtTime(r.checkIn)} → {fmtTime(r.checkOut)}</span><span className="flex items-center gap-1">{r.isLate && <Badge tone="amber">Late</Badge>}{r.missedCheckout && <Badge tone="red">Missed</Badge>}<b className="tabular-nums">{workedHMS(r)}</b></span></li>
          ))}</ul> : <EmptyState icon={Loader} title="No attendance yet" />}
        </Card>
      </div>
    </>
  );
}
