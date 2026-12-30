import { useState } from 'react';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight, Eye } from 'lucide-react';
import { AdminSelect, PageHeader } from '../../components/ui/Blocks';
import { Avatar, Badge, Button, Card, ErrorState, Input } from '../../components/ui';
import { DataTable, TableCard } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import SalaryBreakdown from '../../components/SalaryBreakdown';
import { useFetch } from '../../hooks/useFetch';
import { put } from '../../services/api';
import { useAuth } from '../../store/AppContext';
import { errMsg, fmtMoney, fmtMonth, monthKey, shiftMonth } from '../../utils/format';

function SalaryInput({ row, onSaved }) {
  const [v, setV] = useState(String(row.monthlySalary || ''));
  const dirty = Number(v || 0) !== row.monthlySalary;
  const save = async () => {
    try { await put(`/salary/staff/${row.staff._id}`, { monthlySalary: Number(v || 0) }); toast.success('Salary saved'); onSaved(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="flex items-center gap-2">
      <div className="relative"><span className="absolute left-2.5 top-2 text-muted-foreground">₹</span><Input type="number" min="0" step="100" className="w-32 pl-6" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && dirty && save()} /></div>
      <Button size="sm" disabled={!dirty} onClick={save}>Save</Button>
    </div>
  );
}

export default function Salary() {
  const { user } = useAuth();
  const canEdit = user.role === 'admin';
  const [month, setMonth] = useState(monthKey());
  const [adminId, setAdminId] = useState('');
  const { data, loading, error, reload } = useFetch('/salary', { month, adminId });
  const [view, setView] = useState(null);
  const detail = useFetch(view ? `/salary/staff/${view._id}` : null, { month }, { enabled: !!view });
  const t = data?.totals;
  return (
    <>
      <PageHeader title="Salary" description="Set each staff member's monthly salary. Day = salary ÷ 30, hour = day ÷ shift hours. Absences, late arrival and early leave are deducted automatically."
        actions={<div className="flex items-center gap-2"><Button variant="outline" size="icon" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft className="h-4 w-4" /></Button><span className="min-w-[130px] text-center font-medium">{fmtMonth(month)}</span><Button variant="outline" size="icon" disabled={month >= monthKey()} onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight className="h-4 w-4" /></Button></div>} />
      {error && <div className="mb-4"><ErrorState message={`${error}. If you just updated the app, restart the API server.`} onRetry={reload} /></div>}
      <div className="mb-4 grid grid-cols-3 gap-3">
        {[['Monthly payroll', t?.payroll], ['Deductions', t?.deductions], ['Net payable', t?.net]].map(([k, v]) => <Card key={k} className="p-4"><div className="text-xs text-muted-foreground">{k}</div><div className="mt-1 text-xl font-semibold">{fmtMoney(v)}</div></Card>)}
      </div>
      <TableCard>
        {!canEdit && <div className="border-b border-border px-5 py-3"><div className="w-48"><AdminSelect value={adminId} onChange={setAdminId} /></div></div>}
        <DataTable loading={loading} rows={data?.rows?.map((r) => ({ ...r, _id: r.staff._id }))}
          columns={[
            { key: 'n', header: 'Staff', render: (r) => <div className="flex items-center gap-3"><Avatar name={r.staff.name} /><div><div className="font-medium">{r.staff.name}{!r.staff.isActive && <span className="ml-1 text-xs text-muted-foreground">(inactive)</span>}</div><div className="text-xs text-muted-foreground">{r.shift.workStart}–{r.shift.workEnd} · {fmtMoney(r.perHour)}/hr</div></div></div> },
            { key: 's', header: 'Monthly salary', render: (r) => (canEdit ? <SalaryInput key={`${r.staff._id}${r.monthlySalary}`} row={r} onSaved={reload} /> : fmtMoney(r.monthlySalary)) },
            { key: 'a', header: 'Absent', render: (r) => (r.absentDays ? <span className="text-destructive">{r.absentDays}d · −{fmtMoney(r.absentDeduction)}</span> : '—') },
            { key: 'l', header: 'Late / early', render: (r) => (r.lateDeduction + r.earlyDeduction ? <span className="text-warning">−{fmtMoney(r.lateDeduction + r.earlyDeduction)}</span> : '—') },
            { key: 'p', header: '', render: (r) => (r.pendingReview ? <Badge tone="amber">{r.pendingReview} to review</Badge> : null) },
            { key: 'net', header: 'Net salary', render: (r) => <b>{fmtMoney(r.netSalary)}</b> },
            { key: 'v', header: '', className: 'text-right', render: (r) => <Button variant="ghost" size="icon" onClick={() => setView(r.staff)} aria-label="Details"><Eye className="h-4 w-4" /></Button> },
          ]} />
      </TableCard>
      <Modal open={!!view} onClose={() => setView(null)} size="lg" title={`${view?.name} · ${fmtMonth(month)}`}>
        <SalaryBreakdown d={detail.data} loading={detail.loading} />
      </Modal>
    </>
  );
}
