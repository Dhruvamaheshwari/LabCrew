import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Eye, KeyRound, Pencil, Plus, Power, Users } from 'lucide-react';
import { AdminSelect, PageHeader, useBase } from '../../components/ui/Blocks';
import { Avatar, Badge, Button } from '../../components/ui';
import { DataTable, FilterBar, FilterField, SearchInput, Select, TableCard } from '../../components/ui/DataTable';
import { ConfirmDialog, CredentialsModal, Modal } from '../../components/ui/Modal';
import UserForm from '../../components/UserForm';
import { EmptyState } from '../../components/ui';
import { useDebounce, useFetch } from '../../hooks/useFetch';
import { patch, post } from '../../services/api';
import { useAuth } from '../../store/AppContext';
import { errMsg, fmtDateTime } from '../../utils/format';

/** Admin: full management of own staff. Super Admin: read-only overview of everyone. */
export default function StaffManagement() {
  const { user } = useAuth();
  const base = useBase();
  const nav = useNavigate();
  const canManage = user.role === 'admin';
  const [q, setQ] = useState({ page: 1, search: '', status: '', adminId: '' });
  const search = useDebounce(q.search);
  const { data, loading, reload } = useFetch('/staff', { page: q.page, status: q.status, adminId: q.adminId, search, limit: 10 });
  const [edit, setEdit] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [creds, setCreds] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (p) => setQ((x) => ({ ...x, page: 1, ...p }));

  const saveEdit = async (v) => {
    try { await patch(`/staff/${edit._id}`, { ...v, email: v.email || '' }); toast.success('Staff updated'); setEdit(null); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  const run = async () => {
    const { type, s } = confirm;
    setBusy(true);
    try {
      if (type === 'status') { await patch(`/staff/${s._id}/status`, { isActive: !s.isActive }); toast.success(s.isActive ? 'Account deactivated' : 'Account activated'); }
      else { const r = await post(`/staff/${s._id}/reset-password`, {}); setCreds({ username: s.username, password: r.temporaryPassword, title: 'Password reset' }); }
      setConfirm(null); reload();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader
        title={canManage ? 'Staff Management' : 'Staff Overview'}
        description={canManage ? 'Create accounts, update details and control access for your lab staff.' : 'All staff across every Admin (read-only).'}
        actions={canManage && <Button onClick={() => nav('/admin/staff/new')}><Plus className="h-4 w-4" /> Create staff</Button>}
      />
      <TableCard>
        <FilterBar>
          <FilterField label="Search" className="min-w-[220px] flex-1"><SearchInput value={q.search} onChange={(v) => set({ search: v })} placeholder="Name, username, phone…" /></FilterField>
          {!canManage && <AdminSelect value={q.adminId} onChange={(v) => set({ adminId: v })} />}
          <FilterField label="Status"><Select value={q.status} onChange={(e) => set({ status: e.target.value })}><option value="">All</option><option value="active">Active</option><option value="inactive">Inactive</option></Select></FilterField>
        </FilterBar>
        <DataTable
          loading={loading} rows={data?.items} page={data?.page} pages={data?.pages} total={data?.total} onPage={(page) => setQ((x) => ({ ...x, page }))}
          empty={<EmptyState icon={Users} title="No staff found" description={canManage ? 'Create your first staff account.' : 'Try different filters.'} action={canManage && <Button onClick={() => nav('/admin/staff/new')}><Plus className="h-4 w-4" /> Create staff</Button>} />}
          columns={[
            { key: 'n', header: 'Staff', render: (s) => <Link to={`${base}/staff/${s._id}`} className="flex items-center gap-3 hover:underline"><Avatar name={s.name} /><div><div className="font-medium">{s.name}</div><div className="text-xs text-muted-foreground">@{s.username}</div></div></Link> },
            { key: 'd', header: 'Designation', render: (s) => s.designation || '—' },
            { key: 'p', header: 'Phone', render: (s) => s.phone || '—' },
            ...(!canManage ? [{ key: 'm', header: 'Admin', render: (s) => s.manager?.name || '—' }] : []),
            { key: 'l', header: 'Last login', render: (s) => <span className="text-xs text-muted-foreground">{s.lastLoginAt ? fmtDateTime(s.lastLoginAt) : 'Never'}</span> },
            { key: 'st', header: 'Status', render: (s) => <div className="flex gap-1"><Badge tone={s.isActive ? 'green' : 'gray'}>{s.isActive ? 'Active' : 'Inactive'}</Badge>{s.mustChangePassword && <Badge tone="amber">Temp password</Badge>}</div> },
            {
              key: 'a', header: '', className: 'text-right', render: (s) => (
                <div className="flex justify-end gap-0.5">
                  <Button variant="ghost" size="icon" title="View dashboard" onClick={() => nav(`${base}/staff/${s._id}`)}><Eye className="h-4 w-4" /></Button>
                  {canManage && <>
                    <Button variant="ghost" size="icon" title="Edit" onClick={() => setEdit(s)}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" title="Reset password" onClick={() => setConfirm({ type: 'reset', s })}><KeyRound className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" title={s.isActive ? 'Deactivate' : 'Activate'} onClick={() => setConfirm({ type: 'status', s })}><Power className={`h-4 w-4 ${s.isActive ? 'text-warning' : 'text-success'}`} /></Button>
                  </>}
                </div>
              ),
            },
          ]}
        />
      </TableCard>

      <Modal open={!!edit} onClose={() => setEdit(null)} title="Edit staff" size="lg" footer={<><Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button><Button type="submit" form="staff-edit">Save changes</Button></>}>
        <UserForm id="staff-edit" initial={edit} onSubmit={saveEdit} hideActions withSalary />
      </Modal>
      <ConfirmDialog
        open={!!confirm} onClose={() => setConfirm(null)} onConfirm={run} loading={busy} danger={confirm?.type === 'reset' || confirm?.s?.isActive}
        title={confirm?.type === 'reset' ? 'Reset password?' : confirm?.s?.isActive ? 'Deactivate account?' : 'Activate account?'}
        message={confirm?.type === 'reset' ? `A new temporary password will be generated for ${confirm?.s?.name}.` : confirm?.s?.isActive ? `${confirm?.s?.name} will be signed out and unable to log in. History is kept.` : `${confirm?.s?.name} will be able to log in again.`}
        confirmLabel={confirm?.type === 'reset' ? 'Reset' : confirm?.s?.isActive ? 'Deactivate' : 'Activate'}
      />
      <CredentialsModal open={!!creds} onClose={() => setCreds(null)} username={creds?.username} password={creds?.password} title={creds?.title} />
    </>
  );
}
