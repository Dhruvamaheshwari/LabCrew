import { useState } from 'react';
import AttendancePanel from '../../components/AttendancePanel';
import { PageHeader } from '../../components/ui/Blocks';
import { Badge, Input } from '../../components/ui';
import { DataTable, FilterBar, FilterField, Select, TableCard } from '../../components/ui/DataTable';
import { useFetch } from '../../hooks/useFetch';
import { fmtDay, fmtDuration, fmtTime, workedHMS } from '../../utils/format';

export const attendanceBadges = (r) => (
  <div className="flex flex-wrap gap-1">
    {r.isLate && <Badge tone="amber">Late {fmtDuration(r.lateMinutes)}</Badge>}
    {r.isEarlyLeave && <Badge tone="amber">Early {fmtDuration(r.earlyLeaveMinutes)}</Badge>}
    {r.missedCheckout && <Badge tone="red">Missed check-out</Badge>}
    {r.review?.status === 'adjusted' && <Badge tone="blue">Adjusted by Admin</Badge>}
    {r.review?.status === 'dismissed' && <Badge tone="gray">Reviewed</Badge>}
    {!r.isLate && !r.isEarlyLeave && !r.missedCheckout && r.checkOut && <Badge tone="green">On time</Badge>}
    {!r.checkOut && !r.missedCheckout && <Badge tone="blue">Working</Badge>}
  </div>
);

export default function MyAttendance() {
  const today = useFetch('/attendance/me/today');
  const [q, setQ] = useState({ page: 1, from: '', to: '', status: '' });
  const hist = useFetch('/attendance/me', { ...q, limit: 10 });
  const set = (p) => setQ((x) => ({ ...x, page: 1, ...p }));
  return (
    <>
      <PageHeader title="My Attendance" description="Check in when you start and check out when you leave. Times are recorded by the server and cannot be edited." />
      <AttendancePanel data={today.data} loading={today.loading} onChange={() => { today.reload(); hist.reload(); }} />
      <TableCard className="mt-4">
        <FilterBar>
          <FilterField label="From"><Input type="date" value={q.from} onChange={(e) => set({ from: e.target.value })} /></FilterField>
          <FilterField label="To"><Input type="date" value={q.to} onChange={(e) => set({ to: e.target.value })} /></FilterField>
          <FilterField label="Show">
            <Select value={q.status} onChange={(e) => set({ status: e.target.value })}>
              <option value="">All records</option><option value="late">Late arrivals</option><option value="early">Early departures</option><option value="missed">Missed check-outs</option>
            </Select>
          </FilterField>
        </FilterBar>
        <DataTable
          loading={hist.loading}
          rows={hist.data?.items}
          page={hist.data?.page}
          pages={hist.data?.pages}
          total={hist.data?.total}
          onPage={(page) => setQ((x) => ({ ...x, page }))}
          columns={[
            { key: 'date', header: 'Date', render: (r) => <span className="font-medium">{fmtDay(r.date)}</span> },
            { key: 'in', header: 'Check-in', render: (r) => fmtTime(r.checkIn) },
            { key: 'out', header: 'Check-out', render: (r) => fmtTime(r.checkOut) },
            { key: 'h', header: 'Hours (HH:MM:SS)', render: (r) => workedHMS(r) },
            { key: 's', header: 'Status', render: attendanceBadges },
          ]}
        />
      </TableCard>
    </>
  );
}
