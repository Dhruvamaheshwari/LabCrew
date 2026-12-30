import { useState } from 'react';
import { Link } from 'react-router-dom';
import { UserCog, Users, UserCheck, ClipboardList, Percent, CalendarCheck, UserX, Activity, AlarmClock, CheckCircle2, Hourglass, AlertTriangle } from 'lucide-react';
import { AdminSelect, PageHeader, StatCard, useBase } from '../../components/ui/Blocks';
import { Badge, Button, Card, CardBody, CardHeader, ErrorState, ProgressBar, Skeleton } from '../../components/ui';
import { MonthlyAttendanceChart, StaffComparisonChart, WeeklyProductivityChart } from '../../components/charts/Charts';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../store/AppContext';
import { fmtDay } from '../../utils/format';

function Leaderboard({ rows = [], base }) {
  const sorted = [...rows].sort((a, b) => b.score - a.score);
  if (!sorted.length) return <p className="p-5 text-sm text-muted-foreground">No active staff yet.</p>;
  return (
    <ul className="divide-y divide-border">
      {sorted.slice(0, 8).map((r, i) => (
        <li key={r.id} className="flex items-center gap-3 px-5 py-2.5">
          <span className="w-4 text-xs text-muted-foreground">{i + 1}</span>
          <Link to={`${base}/staff/${r.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">{r.name}</Link>
          <div className="hidden w-28 sm:block"><ProgressBar value={r.score} tone={r.score >= 75 ? 'green' : r.score >= 50 ? 'primary' : 'amber'} /></div>
          <span className="w-9 text-right text-sm font-semibold tabular-nums">{r.score}</span>
        </li>
      ))}
    </ul>
  );
}

export default function Overview({ superMode }) {
  const base = useBase();
  const { user } = useAuth();
  const [adminId, setAdminId] = useState('');
  const { data, loading, error, reload } = useFetch('/analytics/overview', { adminId });
  const L = loading && !data;
  const at = data?.attendanceToday;
  return (
    <>
      <PageHeader
        title={superMode ? 'System overview' : `Welcome back, ${user.name.split(' ')[0]}`}
        description={`${data ? fmtDay(data.today) : ''} · ${superMode ? 'all admins and staff' : 'your lab team'}`}
        actions={superMode && <div className="w-48"><AdminSelect value={adminId} onChange={setAdminId} /></div>}
      />
      {error && <ErrorState message={error} onRetry={reload} />}

      {data?.pendingMissedCheckouts > 0 && !superMode && (
        <Link to={`${base}/attendance`} className="mb-4 flex items-center gap-2 rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm">
          <AlertTriangle className="h-4 w-4 text-warning" /> <b>{data.pendingMissedCheckouts}</b> missed check-out{data.pendingMissedCheckouts > 1 ? 's' : ''} waiting for your review →
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {superMode && <StatCard label="Total admins" value={data?.totals.totalAdmins} hint={`${data?.totals.activeAdmins ?? 0} active`} icon={UserCog} loading={L} />}
        <StatCard label="Total staff" value={data?.totals.totalStaff} icon={Users} tone="blue" loading={L} hint={`${data?.totals.activeStaff ?? 0} active`} />
        {superMode && <StatCard label="Active staff" value={data?.totals.activeStaff} icon={UserCheck} tone="green" loading={L} />}
        {superMode && <StatCard label="Total tasks" value={data?.tasksAll.total} icon={ClipboardList} tone="gray" loading={L} />}
        {superMode && <StatCard label="Task completion" value={`${data?.tasksAll.completionPct ?? 0}%`} icon={Percent} tone="green" loading={L} />}
        <StatCard label="Present today" value={at?.present} icon={CalendarCheck} tone="green" loading={L} />
        {!superMode && <StatCard label="Absent today" value={at?.absent} icon={UserX} tone="red" loading={L} />}
        {!superMode && <StatCard label="Currently working" value={at?.working} icon={Activity} tone="blue" loading={L} />}
        {!superMode && <StatCard label="Late arrivals" value={at?.late} icon={AlarmClock} tone="amber" loading={L} />}
        {!superMode && <StatCard label="Tasks completed today" value={data?.tasksToday.completed} icon={CheckCircle2} tone="green" loading={L} />}
        {!superMode && <StatCard label="Tasks pending today" value={data?.tasksToday.pending} icon={Hourglass} tone="amber" loading={L} />}
      </div>

      {superMode && (
        <Card className="mt-4">
          <CardHeader title="Today's attendance" description="Across all active staff" />
          <CardBody className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[['Present', at?.present, 'green'], ['Working now', at?.working, 'blue'], ['Late', at?.late, 'amber'], ['Absent', at?.absent, 'red']].map(([k, v, t]) => (
              <div key={k}>{L ? <Skeleton className="h-8 w-12" /> : <div className="text-2xl font-semibold">{v}</div>}<Badge tone={t} className="mt-1">{k}</Badge></div>
            ))}
          </CardBody>
        </Card>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card><CardHeader title="Weekly productivity" description="Tasks completed vs. remaining, last 7 days" /><CardBody>{L ? <Skeleton className="h-60" /> : <WeeklyProductivityChart data={data?.weeklyProductivity} />}</CardBody></Card>
        <Card><CardHeader title="Monthly attendance" description="Staff present per day, last 30 days" /><CardBody>{L ? <Skeleton className="h-60" /> : <MonthlyAttendanceChart data={data?.monthlyAttendance} />}</CardBody></Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Staff performance comparison" description="Attendance, task completion and overall score · last 30 days" action={<Link to={`${base}/analytics`}><Button variant="outline" size="sm">Full analytics</Button></Link>} />
          <CardBody>{L ? <Skeleton className="h-64" /> : <StaffComparisonChart data={data?.staffPerformance} />}</CardBody>
        </Card>
        <Card>
          <CardHeader title="Top performers" description="Score = 40% attendance, 40% tasks, 20% reports" />
          {L ? <div className="p-5"><Skeleton className="h-40" /></div> : <Leaderboard rows={data?.staffPerformance} base={base} />}
        </Card>
      </div>
    </>
  );
}
