import { useEffect, useRef, useState } from 'react';
import { LogIn, LogOut, AlertTriangle, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Skeleton } from './ui';
import { post } from '../services/api';
import { errMsg, fmtDateTime, fmtDay, fmtHMS, fmtTime } from '../utils/format';
import { useAuth } from '../store/AppContext';

/** Check in / check out card. All timestamps come from the server; the browser clock is never trusted. */
export default function AttendancePanel({ data, loading, onChange }) {
  const { settings } = useAuth();
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const offset = useRef(0);
  useEffect(() => { if (data?.serverTime) offset.current = new Date(data.serverTime).getTime() - Date.now(); }, [data?.serverTime]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  const a = data?.attendance;
  const act = async (path, msg) => {
    setBusy(true);
    try { await post(`/attendance/${path}`); toast.success(msg); await onChange?.(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  let state = 'out';
  if (a) state = a.checkOut ? 'done' : 'working';
  const elapsed = a ? (a.checkOut ? new Date(a.checkOut) - new Date(a.checkIn) : now + offset.current - new Date(a.checkIn).getTime()) : null;
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: settings?.timezone, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(now + offset.current);

  if (loading && !data) return <Card className="p-5"><Skeleton className="h-28 w-full" /></Card>;
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><Clock className="h-3.5 w-3.5" /> {data?.date ? fmtDay(data.date) : ''} · lab time{data?.schedule && <span> · Your shift <b className="text-foreground">{data.schedule.workStart} – {data.schedule.workEnd}</b></span>}</div>
          <div className="mt-1 font-mono text-3xl font-semibold tracking-tight tabular-nums">{clock}</div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {state === 'out' && <Badge tone="gray">Not checked in</Badge>}
            {state === 'working' && <Badge tone="blue">Currently working</Badge>}
            {state === 'done' && <Badge tone="green">Day complete</Badge>}
            {a?.isLate && <Badge tone="amber">Late by {a.lateMinutes} min</Badge>}
            {a?.isEarlyLeave && <Badge tone="amber">Left {a.earlyLeaveMinutes} min early</Badge>}
          </div>
        </div>
        <div className="flex items-center gap-6 text-sm">
          <div><div className="text-xs text-muted-foreground">Check-in</div><div className="font-medium">{fmtTime(a?.checkIn)}</div></div>
          <div><div className="text-xs text-muted-foreground">Check-out</div><div className="font-medium">{fmtTime(a?.checkOut)}</div></div>
          <div><div className="text-xs text-muted-foreground">Worked</div><div className="font-medium tabular-nums">{a ? fmtHMS(elapsed) : '—'}</div></div>
        </div>
        <div>
          {state === 'out' && <Button size="lg" onClick={() => act('check-in', 'Checked in')} loading={busy}><LogIn className="h-4 w-4" /> Check In</Button>}
          {state === 'working' && <Button size="lg" variant="danger" onClick={() => act('check-out', 'Checked out')} loading={busy}><LogOut className="h-4 w-4" /> Check Out</Button>}
          {state === 'done' && <Button size="lg" variant="outline" disabled>Done for today</Button>}
        </div>
      </div>
      {data?.pendingMissedCheckout && (
        <div className="mt-4 flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <span>You did not check out on <b>{fmtDay(data.pendingMissedCheckout.date)}</b> (checked in {fmtDateTime(data.pendingMissedCheckout.checkIn)}). Your Admin will review and correct it.</span>
        </div>
      )}
    </Card>
  );
}
