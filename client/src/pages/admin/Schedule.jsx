import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Building2, Clock, RotateCcw } from 'lucide-react';
import { PageHeader } from '../../components/ui/Blocks';
import { Avatar, Badge, Button, Card, CardBody, CardHeader, Field, Input, Skeleton } from '../../components/ui';
import { DataTable, TableCard } from '../../components/ui/DataTable';
import { useFetch } from '../../hooks/useFetch';
import { put } from '../../services/api';
import { errMsg } from '../../utils/format';

function ShiftRow({ s, onSaved }) {
  const [t, setT] = useState({ workStart: s.schedule?.workStart || '', workEnd: s.schedule?.workEnd || '' });
  useEffect(() => setT({ workStart: s.schedule?.workStart || '', workEnd: s.schedule?.workEnd || '' }), [s]);
  const save = async (body) => {
    try { await put(`/schedule/staff/${s._id}`, body); toast.success(body.workStart ? 'Shift saved' : 'Using lab hours'); onSaved(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input type="time" className="w-32" value={t.workStart} onChange={(e) => setT({ ...t, workStart: e.target.value })} />
      <span className="text-muted-foreground">to</span>
      <Input type="time" className="w-32" value={t.workEnd} onChange={(e) => setT({ ...t, workEnd: e.target.value })} />
      <Button size="sm" disabled={!t.workStart || !t.workEnd} onClick={() => save(t)}>Save</Button>
      {s.schedule?.workStart && <Button size="sm" variant="ghost" title="Use lab hours" onClick={() => save({ workStart: null, workEnd: null })}><RotateCcw className="h-3.5 w-3.5" /></Button>}
    </div>
  );
}

export default function Schedule() {
  const { data, loading, reload } = useFetch('/schedule');
  const [lab, setLab] = useState({ workStart: '', workEnd: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (data) setLab({ workStart: data.lab.workStart, workEnd: data.lab.workEnd }); }, [data]);
  const saveLab = async () => {
    setBusy(true);
    try { await put('/schedule/lab', lab); toast.success('Lab hours saved'); reload(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="Lab & Shift Timings" description="Set when your lab is open and when each staff member should arrive and leave. Late arrival and early departure are calculated from these times." />
      <Card className="mb-4 max-w-3xl">
        <CardHeader title="Lab open hours" description={data ? `Default for all your staff · system default is ${data.system.workStart}–${data.system.workEnd} (${data.system.timezone})` : ''} />
        <CardBody>
          {loading && !data ? <Skeleton className="h-10" /> : (
            <div className="flex flex-wrap items-end gap-4">
              <Field label="Lab opens"><Input type="time" value={lab.workStart} onChange={(e) => setLab({ ...lab, workStart: e.target.value })} /></Field>
              <Field label="Lab closes"><Input type="time" value={lab.workEnd} onChange={(e) => setLab({ ...lab, workEnd: e.target.value })} /></Field>
              <Button onClick={saveLab} loading={busy} disabled={!lab.workStart || !lab.workEnd}><Building2 className="h-4 w-4" /> Save lab hours</Button>
            </div>
          )}
        </CardBody>
      </Card>
      <TableCard>
        <CardHeader title="Staff shifts" description="Leave a shift empty to use the lab hours. Set it to give someone a different arrival / check-out time." />
        <DataTable loading={loading} rows={data?.staff} dense
          columns={[
            { key: 'n', header: 'Staff', render: (s) => <div className="flex items-center gap-3"><Avatar name={s.name} /><div><div className="font-medium">{s.name}</div><div className="text-xs text-muted-foreground">{s.designation || `@${s.username}`}</div></div></div> },
            { key: 'e', header: 'Currently', render: (s) => <div className="flex items-center gap-2"><Clock className="h-3.5 w-3.5 text-muted-foreground" />{s.effective.workStart} – {s.effective.workEnd}<Badge tone={s.effective.custom ? 'blue' : 'gray'}>{s.effective.custom ? 'Own shift' : 'Lab hours'}</Badge></div> },
            { key: 's', header: 'Set shift (arrive – leave)', render: (s) => <ShiftRow s={s} onSaved={reload} /> },
          ]} />
      </TableCard>
    </>
  );
}
