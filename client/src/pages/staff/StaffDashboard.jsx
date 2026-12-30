import { Link } from 'react-router-dom';
import { CheckCircle2, ListTodo, Loader, Hourglass, Target, Timer, Megaphone, AlertCircle } from 'lucide-react';
import AttendancePanel from '../../components/AttendancePanel';
import { PageHeader, StatCard, StatusBadge } from '../../components/ui/Blocks';
import { Badge, Card, CardBody, CardHeader, EmptyState, PRIORITY_TONE, ProgressBar, Skeleton } from '../../components/ui';
import { HoursChart, StatusDonut, TaskTrendChart } from '../../components/charts/Charts';
import { useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../store/AppContext';
import { fmtDay, fmtDuration } from '../../utils/format';

export default function StaffDashboard() {
  const { user } = useAuth();
  const today = useFetch('/attendance/me/today');
  const an = useFetch('/analytics/me');
  const ann = useFetch('/announcements', { limit: 3 });
  const t = an.data?.tasksToday;
  const L = an.loading && !an.data;

  return (
    <>
      <PageHeader title={`Hello, ${user.name.split(' ')[0]}`} description={`${fmtDay(an.data?.today || today.data?.date)} · here's your day at a glance`} />
      <AttendancePanel data={today.data} loading={today.loading} onChange={() => { today.reload(); an.reload(); }} />

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Today's tasks" value={t?.total ?? 0} icon={ListTodo} loading={L} hint={an.data?.carryOverCount ? `+${an.data.carryOverCount} carried over` : undefined} />
        <StatCard label="Completed" value={t?.completed ?? 0} icon={CheckCircle2} tone="green" loading={L} />
        <StatCard label="In progress" value={t?.inProgress ?? 0} icon={Loader} tone="blue" loading={L} />
        <StatCard label="Pending" value={t?.pending ?? 0} icon={Hourglass} tone="amber" loading={L} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Weekly goal progress" description="Monday – Sunday" action={<Link to="/staff/weekly-goals" className="text-xs text-primary hover:underline">Manage</Link>} />
          <CardBody>
            {L ? <Skeleton className="h-16" /> : (
              <>
                <div className="flex items-end justify-between"><span className="text-3xl font-semibold">{an.data?.weeklyProgress}%</span><span className="text-xs text-muted-foreground">{an.data?.weeklyGoalCount} goal(s)</span></div>
                <ProgressBar value={an.data?.weeklyProgress} className="mt-3" />
                <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><Timer className="h-3.5 w-3.5" /> This week: <b className="text-foreground">{an.data?.weekTotalHours}h</b> worked</div>
              </>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Today's task status" />
          <CardBody><StatusDonut completed={t?.completed} inProgress={t?.inProgress} pending={t?.pending} notCompleted={t?.notCompleted} /></CardBody>
        </Card>
        <Card>
          <CardHeader title="Working hours" description="This week" />
          <CardBody><HoursChart data={an.data?.weekHours} /></CardBody>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Task trend" description="Planned vs. completed, last 14 days" />
          <CardBody><TaskTrendChart data={an.data?.taskTrend} /></CardBody>
        </Card>
        <Card>
          <CardHeader title="Last 30 days" />
          <CardBody className="space-y-3 text-sm">
            {L ? <Skeleton className="h-24" /> : (
              <>
                <Row k="Attendance" v={`${an.data.monthSummary.daysPresent}/${an.data.monthSummary.workdays} days (${an.data.monthSummary.attendancePct}%)`} />
                <Row k="Total hours" v={`${an.data.monthSummary.totalHours}h`} />
                <Row k="Average / day" v={fmtDuration(an.data.monthSummary.avgHours * 60)} />
                <Row k="Late arrivals" v={an.data.monthSummary.lateDays} />
              </>
            )}
          </CardBody>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="Recent announcements" action={<Link to="/staff/announcements" className="text-xs text-primary hover:underline">View all</Link>} />
        {ann.data?.items?.length ? (
          <ul className="divide-y divide-border">
            {ann.data.items.map((a) => (
              <li key={a._id} className="flex items-start gap-3 px-5 py-3">
                {a.priority === 'urgent' ? <AlertCircle className="mt-0.5 h-4 w-4 text-destructive" /> : <Megaphone className="mt-0.5 h-4 w-4 text-muted-foreground" />}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 font-medium">{a.title} {a.priority !== 'normal' && <Badge tone={PRIORITY_TONE[a.priority]}>{a.priority}</Badge>}</div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{a.body}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : <EmptyState icon={Megaphone} title="No announcements" description="Instructions from your Admin will show up here." />}
      </Card>
    </>
  );
}

const Row = ({ k, v }) => <div className="flex items-center justify-between"><span className="text-muted-foreground">{k}</span><span className="font-medium">{v}</span></div>;
export { StatusBadge };
