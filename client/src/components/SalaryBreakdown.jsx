import { Banknote, MinusCircle, Wallet, Info } from 'lucide-react';
import { Badge, Card, CardBody, CardHeader, EmptyState } from './ui';
import { StatCard } from './ui/Blocks';
import { DataTable } from './ui/DataTable';
import { fmtDay, fmtDuration, fmtMoney } from '../utils/format';

const TONE = { absent: 'red', missed: 'red', late: 'amber', early: 'amber' };

/** Shared by the staff "My Salary" page and the Admin detail dialog. */
export default function SalaryBreakdown({ d, loading }) {
  const L = loading && !d;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Monthly salary" value={fmtMoney(d?.monthlySalary)} icon={Banknote} loading={L} />
        <StatCard label="Total deductions" value={`− ${fmtMoney(d?.totalDeduction)}`} icon={MinusCircle} tone="red" loading={L} />
        <StatCard label="Net salary" value={fmtMoney(d?.netSalary)} icon={Wallet} tone="green" loading={L} hint="So far this month" />
        <StatCard label="Rate" value={`${fmtMoney(d?.perDay)}/day`} icon={Info} tone="gray" loading={L} hint={`${fmtMoney(d?.perHour)}/hour · ${d?.shiftHours ?? 0}h shift`} />
      </div>
      {d && d.monthlySalary === 0 && <div className="rounded-md border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">Salary has not been set yet by the Admin.</div>}
      {d?.pendingReview > 0 && <div className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs">{d.pendingReview} missed check-out(s) are awaiting Admin review. No deduction is applied until they are reviewed.</div>}
      <Card>
        <CardHeader title="Deduction details" description={d ? `Shift ${d.shift.workStart} – ${d.shift.workEnd} · day = salary ÷ 30 · hour = day ÷ ${d.shiftHours}h` : ''} />
        <div className="grid grid-cols-3 divide-x divide-border border-b border-border text-center text-sm">
          <div className="p-3"><div className="text-xs text-muted-foreground">Absent days</div><b>{d?.absentDays ?? 0}</b> <span className="text-xs text-destructive">− {fmtMoney(d?.absentDeduction)}</span></div>
          <div className="p-3"><div className="text-xs text-muted-foreground">Late arrival</div><b>{fmtDuration(d?.lateMinutes ?? 0)}</b> <span className="text-xs text-destructive">− {fmtMoney(d?.lateDeduction)}</span></div>
          <div className="p-3"><div className="text-xs text-muted-foreground">Early leave</div><b>{fmtDuration(d?.earlyMinutes ?? 0)}</b> <span className="text-xs text-destructive">− {fmtMoney(d?.earlyDeduction)}</span></div>
        </div>
        <DataTable loading={L} rows={d?.items?.map((i, k) => ({ ...i, _id: `${i.date}${i.type}${k}` }))} dense
          empty={<EmptyState icon={Wallet} title="No deductions this month" description="Full attendance on time, nothing is deducted." />}
          columns={[
            { key: 'd', header: 'Date', render: (i) => fmtDay(i.date) },
            { key: 't', header: 'Reason', render: (i) => <Badge tone={TONE[i.type]}>{i.label}</Badge> },
            { key: 'm', header: 'Time lost', render: (i) => fmtDuration(i.minutes) },
            { key: 'a', header: 'Deducted', className: 'text-right', render: (i) => <span className="font-medium text-destructive">− {fmtMoney(i.amount)}</span> },
          ]} />
      </Card>
    </div>
  );
}
