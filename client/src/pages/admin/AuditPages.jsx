import { useState } from 'react';
import { PageHeader, StaffSelect } from '../../components/ui/Blocks';
import { Badge, Input } from '../../components/ui';
import { DataTable, FilterBar, FilterField, SearchInput, Select, TableCard } from '../../components/ui/DataTable';
import { useDebounce, useFetch } from '../../hooks/useFetch';
import { useAuth } from '../../store/AppContext';
import { fmtDateTime, ROLE_LABEL } from '../../utils/format';

const actionTone = (a) => (a.includes('delete') || a.includes('failed') || a.includes('deactivate') ? 'red' : a.includes('reset') || a.includes('password') ? 'amber' : a.includes('create') || a.includes('login') ? 'green' : 'gray');

export function AuditLogs() {
  const [f, setF] = useState({ page: 1, action: '', from: '', to: '', search: '' });
  const search = useDebounce(f.search);
  const { data, loading } = useFetch('/audit', { ...f, search, limit: 20 });
  const set = (p) => setF((x) => ({ ...x, page: 1, ...p }));
  return (
    <>
      <PageHeader title="Audit Logs" description="A tamper-evident trail of sensitive actions across the system." />
      <TableCard>
        <FilterBar>
          <FilterField label="Search" className="min-w-[200px] flex-1"><SearchInput value={f.search} onChange={(v) => set({ search: v })} placeholder="Search summaries…" /></FilterField>
          <FilterField label="Action"><Select value={f.action} onChange={(e) => set({ action: e.target.value })}><option value="">All actions</option>{data?.actions?.map((a) => <option key={a} value={a}>{a.replace(/_/g, ' ')}</option>)}</Select></FilterField>
          <FilterField label="From"><Input type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} /></FilterField>
          <FilterField label="To"><Input type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} /></FilterField>
        </FilterBar>
        <DataTable loading={loading} rows={data?.items} page={data?.page} pages={data?.pages} total={data?.total} onPage={(page) => setF((x) => ({ ...x, page }))} dense
          columns={[
            { key: 't', header: 'When', render: (l) => <span className="whitespace-nowrap text-xs">{fmtDateTime(l.createdAt)}</span> },
            { key: 'a', header: 'Actor', render: (l) => <div><div className="font-medium">{l.actorName || 'System'}</div><div className="text-xs text-muted-foreground">{ROLE_LABEL[l.actorRole] || ''}</div></div> },
            { key: 'x', header: 'Action', render: (l) => <Badge tone={actionTone(l.action)}>{l.action.replace(/_/g, ' ')}</Badge> },
            { key: 's', header: 'Details', render: (l) => <span className="text-muted-foreground">{l.summary}</span> },
            { key: 'i', header: 'IP', render: (l) => <span className="font-mono text-xs text-muted-foreground">{l.ip}</span> },
          ]} />
      </TableCard>
    </>
  );
}

export function LoginHistory() {
  const { user } = useAuth();
  const [f, setF] = useState({ page: 1, actorId: '', action: '', from: '', to: '' });
  const { data, loading } = useFetch('/audit/logins', { ...f, limit: 20 });
  const set = (p) => setF((x) => ({ ...x, page: 1, ...p }));
  return (
    <>
      <PageHeader title="Login History" description={user.role === 'admin' ? 'Sign-in and sign-out activity of your staff.' : 'Sign-in and sign-out activity for every account.'} />
      <TableCard>
        <FilterBar>
          {user.role === 'admin' && <StaffSelect label="Staff member" value={f.actorId} onChange={(v) => set({ actorId: v })} />}
          <FilterField label="Event"><Select value={f.action} onChange={(e) => set({ action: e.target.value })}><option value="">All events</option><option value="login">Sign-in</option><option value="logout">Sign-out</option><option value="login_failed">Failed attempts</option></Select></FilterField>
          <FilterField label="From"><Input type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} /></FilterField>
          <FilterField label="To"><Input type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} /></FilterField>
        </FilterBar>
        <DataTable loading={loading} rows={data?.items} page={data?.page} pages={data?.pages} total={data?.total} onPage={(page) => setF((x) => ({ ...x, page }))} dense
          columns={[
            { key: 't', header: 'When', render: (l) => <span className="whitespace-nowrap text-xs">{fmtDateTime(l.createdAt)}</span> },
            { key: 'a', header: 'User', render: (l) => <div><div className="font-medium">{l.actorName}</div><div className="text-xs text-muted-foreground">{ROLE_LABEL[l.actorRole]}</div></div> },
            { key: 'e', header: 'Event', render: (l) => <Badge tone={l.action === 'login' ? 'green' : l.action === 'logout' ? 'gray' : 'red'}>{l.action === 'login' ? 'Signed in' : l.action === 'logout' ? 'Signed out' : 'Failed attempt'}</Badge> },
            { key: 'i', header: 'IP', render: (l) => <span className="font-mono text-xs text-muted-foreground">{l.ip}</span> },
            { key: 'u', header: 'Device', render: (l) => <span className="line-clamp-1 max-w-[260px] text-xs text-muted-foreground">{l.userAgent}</span> },
          ]} />
      </TableCard>
    </>
  );
}
