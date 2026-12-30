import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminSelect, PageHeader, StaffSelect, useBase } from '../../components/ui/Blocks';
import { Badge, Card, CardBody, CardHeader, Input, ProgressBar } from '../../components/ui';
import { DataTable, FilterBar, FilterField, TableCard } from '../../components/ui/DataTable';
import { StaffComparisonChart } from '../../components/charts/Charts';
import { useFetch } from '../../hooks/useFetch';
import { addDays, fmtDay, todayKey } from '../../utils/format';
import { ExportButton } from './Monitors';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const preset = (days) => ({ from: addDays(todayKey(), -days + 1), to: todayKey() });

export default function Analytics() {
  const base = useBase();
  const [f, setF] = useState({ ...preset(30), staffId: '', adminId: '' });
  const { data, loading } = useFetch('/analytics/performance', f);
  const rows = data?.rows ?? [];
  const chart = rows.map((r) => ({ name: r.staff.name, attendancePct: r.attendancePct, taskPct: r.taskPct, score: r.score, hours: r.hours }));
  const tone = (s) => (s >= 75 ? 'green' : s >= 50 ? 'amber' : 'red');
  return (
    <>
      <PageHeader title="Reports & Analytics" description="Attendance, working hours and task performance. Score = 40% attendance + 40% task completion + 20% daily reports."
        actions={<ExportButton type="performance" params={f} label="Export performance" />} />
      <TableCard className="mb-4">
        <FilterBar>
          <AdminSelect value={f.adminId} onChange={(v) => setF((x) => ({ ...x, adminId: v, staffId: '' }))} />
          <StaffSelect value={f.staffId} onChange={(v) => setF((x) => ({ ...x, staffId: v }))} adminId={f.adminId} />
          <FilterField label="From"><Input type="date" value={f.from} onChange={(e) => setF((x) => ({ ...x, from: e.target.value }))} /></FilterField>
          <FilterField label="To"><Input type="date" value={f.to} onChange={(e) => setF((x) => ({ ...x, to: e.target.value }))} /></FilterField>
          <div className="flex gap-1.5 pb-0.5">
            {[['7d', 7], ['30d', 30], ['90d', 90]].map(([l, d]) => <button key={l} onClick={() => setF((x) => ({ ...x, ...preset(d) }))} className="rounded-md border border-border px-2.5 py-1.5 text-xs hover:bg-muted">{l}</button>)}
          </div>
        </FilterBar>
        {data && <div className="px-5 py-2 text-xs text-muted-foreground">{fmtDay(data.from)} → {fmtDay(data.to)} · {data.workdays} working day(s)</div>}
      </TableCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader title="Staff comparison" description="Attendance %, task completion % and score" /><CardBody><StaffComparisonChart data={chart} /></CardBody></Card>
        <Card>
          <CardHeader title="Working hours by staff" description="Total hours in the period" />
          <CardBody>
            <div style={{ height: 300 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart.map((c) => ({ ...c, short: c.name.split(' ')[0] }))} layout="vertical" margin={{ left: 10, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" />
                  <XAxis type="number" tickLine={false} axisLine={false} unit="h" />
                  <YAxis type="category" dataKey="short" tickLine={false} axisLine={false} width={60} />
                  <Tooltip contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }} cursor={{ fill: 'hsl(var(--muted) / 0.5)' }} formatter={(v) => [`${v} h`, 'Hours']} />
                  <Bar dataKey="hours" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardBody>
        </Card>
      </div>

      <TableCard className="mt-4">
        <DataTable loading={loading} rows={rows.map((r) => ({ ...r, _id: r.staff._id }))} dense
          columns={[
            { key: 'n', header: 'Staff', render: (r) => <Link to={`${base}/staff/${r.staff._id}`} className="font-medium hover:underline">{r.staff.name}{!r.staff.isActive && <span className="ml-1 text-xs text-muted-foreground">(inactive)</span>}</Link> },
            { key: 'a', header: 'Attendance', render: (r) => `${r.attendanceDays}/${r.workdays} (${r.attendancePct}%)` },
            { key: 'h', header: 'Hours', render: (r) => <span>{r.hours}h <span className="text-xs text-muted-foreground">avg {r.avgHours}</span></span> },
            { key: 'l', header: 'Late', render: (r) => r.late },
            { key: 'e', header: 'Early', render: (r) => r.earlyLeave },
            { key: 't', header: 'Tasks', render: (r) => `${r.tasksCompleted}/${r.tasksTotal} (${r.taskPct}%)` },
            { key: 'r', header: 'Reports', render: (r) => <span>{r.reportsSubmitted}{r.reportsLate > 0 && <span className="text-xs text-warning"> ({r.reportsLate} late)</span>}</span> },
            { key: 's', header: 'Score', className: 'min-w-[140px]', render: (r) => <div className="flex items-center gap-2"><ProgressBar value={r.score} tone={r.score >= 75 ? 'green' : r.score >= 50 ? 'primary' : 'amber'} /><Badge tone={tone(r.score)}>{r.score}</Badge></div> },
          ].map((c) => c)} />
      </TableCard>
    </>
  );
}
