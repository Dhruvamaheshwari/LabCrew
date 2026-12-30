import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtDayShort, fmtWeekday } from '../../utils/format';
import { EmptyState } from '../ui';
import { BarChart3 } from 'lucide-react';

const C = {
  primary: 'hsl(var(--primary))',
  green: 'hsl(var(--success))',
  amber: 'hsl(var(--warning))',
  red: 'hsl(var(--destructive))',
  gray: 'hsl(var(--muted-foreground) / 0.4)',
  blue: 'hsl(217 91% 60%)',
};
const grid = <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />;
const tipStyle = { contentStyle: { background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 }, cursor: { fill: 'hsl(var(--muted) / 0.5)' } };

const Box = ({ height = 260, empty, children }) =>
  empty ? <EmptyState icon={BarChart3} title="No data yet" description="Charts appear once there is activity in this period." /> : (
    <div style={{ height }} className="w-full"><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>
  );

/** Daily tasks completed vs. remaining, last 7 days */
export function WeeklyProductivityChart({ data = [] }) {
  const d = data.map((x) => ({ ...x, label: fmtWeekday(x.date) }));
  return (
    <Box empty={!d.some((x) => x.total)}>
      <BarChart data={d} margin={{ left: -20, right: 4, top: 8 }}>
        {grid}
        <XAxis dataKey="label" tickLine={false} axisLine={false} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
        <Tooltip {...tipStyle} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="completed" name="Completed" stackId="a" fill={C.green} radius={[0, 0, 0, 0]} />
        <Bar dataKey="pending" name="Remaining" stackId="a" fill={C.gray} radius={[4, 4, 0, 0]} />
      </BarChart>
    </Box>
  );
}

/** Attendance per day, last 30 days */
export function MonthlyAttendanceChart({ data = [] }) {
  const d = data.map((x) => ({ ...x, label: fmtDayShort(x.date) }));
  return (
    <Box empty={!d.some((x) => x.present)}>
      <AreaChart data={d} margin={{ left: -20, right: 4, top: 8 }}>
        {grid}
        <XAxis dataKey="label" tickLine={false} axisLine={false} interval={4} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
        <Tooltip {...tipStyle} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Area type="monotone" dataKey="onTime" name="On time" stackId="1" stroke={C.primary} fill={C.primary} fillOpacity={0.25} />
        <Area type="monotone" dataKey="late" name="Late" stackId="1" stroke={C.amber} fill={C.amber} fillOpacity={0.35} />
      </AreaChart>
    </Box>
  );
}

/** Staff-wise comparison: score / attendance / task completion */
export function StaffComparisonChart({ data = [], height = 300 }) {
  const d = data.map((x) => ({ ...x, short: x.name.split(' ')[0] }));
  return (
    <Box empty={!d.length} height={height}>
      <BarChart data={d} margin={{ left: -20, right: 4, top: 8 }}>
        {grid}
        <XAxis dataKey="short" tickLine={false} axisLine={false} />
        <YAxis domain={[0, 100]} tickLine={false} axisLine={false} unit="%" />
        <Tooltip {...tipStyle} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="attendancePct" name="Attendance" fill={C.blue} radius={[3, 3, 0, 0]} />
        <Bar dataKey="taskPct" name="Tasks done" fill={C.green} radius={[3, 3, 0, 0]} />
        <Bar dataKey="score" name="Score" fill={C.primary} radius={[3, 3, 0, 0]} />
      </BarChart>
    </Box>
  );
}

export function HoursChart({ data = [], height = 220, dataKey = 'hours', byDay = true }) {
  const d = data.map((x) => ({ ...x, label: byDay ? fmtWeekday(x.date) : fmtDayShort(x.date) }));
  return (
    <Box empty={!d.some((x) => x[dataKey])} height={height}>
      <BarChart data={d} margin={{ left: -20, right: 4, top: 8 }}>
        {grid}
        <XAxis dataKey="label" tickLine={false} axisLine={false} />
        <YAxis tickLine={false} axisLine={false} unit="h" />
        <Tooltip {...tipStyle} formatter={(v) => [`${v} h`, 'Worked']} />
        <Bar dataKey={dataKey} fill={C.primary} radius={[4, 4, 0, 0]} />
      </BarChart>
    </Box>
  );
}

export function TaskTrendChart({ data = [], height = 220 }) {
  const d = data.map((x) => ({ ...x, label: fmtDayShort(x.date) }));
  return (
    <Box empty={!d.some((x) => x.total)} height={height}>
      <AreaChart data={d} margin={{ left: -20, right: 4, top: 8 }}>
        {grid}
        <XAxis dataKey="label" tickLine={false} axisLine={false} interval={2} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
        <Tooltip {...tipStyle} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Area type="monotone" dataKey="total" name="Planned" stroke={C.gray} fill={C.gray} fillOpacity={0.2} />
        <Area type="monotone" dataKey="completed" name="Completed" stroke={C.green} fill={C.green} fillOpacity={0.3} />
      </AreaChart>
    </Box>
  );
}

export function StatusDonut({ completed = 0, inProgress = 0, pending = 0, notCompleted = 0, height = 200 }) {
  const d = [
    { name: 'Completed', value: completed, color: C.green },
    { name: 'In progress', value: inProgress, color: C.blue },
    { name: 'Pending', value: pending, color: C.amber },
    { name: 'Not completed', value: notCompleted, color: C.red },
  ].filter((x) => x.value > 0);
  return (
    <Box empty={!d.length} height={height}>
      <PieChart>
        <Pie data={d} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="85%" paddingAngle={2} stroke="none">
          {d.map((x) => <Cell key={x.name} fill={x.color} />)}
        </Pie>
        <Tooltip {...tipStyle} />
        <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </Box>
  );
}
