import { useState } from 'react';
import { toast } from 'sonner';
import { KeyRound, Pencil, Plus, Power, Trash2, UserCog } from 'lucide-react';
import { PageHeader } from '../../components/ui/Blocks';
import { Avatar, Badge, Button, EmptyState, Select as FormSelect, Field } from '../../components/ui';
import { DataTable, FilterBar, FilterField, SearchInput, Select, TableCard } from '../../components/ui/DataTable';
import { ConfirmDialog, CredentialsModal, Modal } from '../../components/ui/Modal';
import UserForm from '../../components/UserForm';
import { useDebounce, useFetch } from '../../hooks/useFetch';
import { del, patch, post } from '../../services/api';
import { errMsg, fmtDateTime } from '../../utils/format';

export default function AdminManagement() {
  const [q, setQ] = useState({ page: 1, search: '', status: '' });
  const search = useDebounce(q.search);
  const { data, loading, reload } = useFetch('/admins', { page: q.page, status: q.status, search, limit: 10 });
  const all = useFetch('/admins', { limit: 100 });
  const [form, setForm] = useState({ open: false, admin: null });
  const [creds, setCreds] = useState(null);
  const [confirm, setConfirm] = useState(null); // {type, admin}
  const [reassign, setReassign] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (v) => {
    try {
      const body = { ...v, email: v.email || '', password: v.password || '' };
      if (form.admin) { await patch(`/admins/${form.admin._id}`, body); toast.success('Admin updated'); }
      else { const r = await post('/admins', body); setCreds({ username: r.user.username, password: r.temporaryPassword, title: 'Admin created' }); toast.success('Admin created'); }
      setForm({ open: false, admin: null }); reload(); all.reload();
    } catch (e) { toast.error(errMsg(e)); }
  };

  const run = async () => {
    const { type, admin } = confirm;
    setBusy(true);
    try {
      if (type === 'status') { await patch(`/admins/${admin._id}/status`, { isActive: !admin.isActive }); toast.success(admin.isActive ? 'Admin deactivated' : 'Admin activated'); }
      if (type === 'reset') { const r = await post(`/admins/${admin._id}/reset-password`, {}); setCreds({ username: admin.username, password: r.temporaryPassword, title: 'Password reset' }); }
      if (type === 'delete') { await del(`/admins/${admin._id}`, { reassignTo: reassign }); toast.success('Admin deleted'); }
      setConfirm(null); setReassign(''); reload(); all.reload();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  const msg = {
    status: (a) => (a?.isActive ? `${a.name} will be signed out and unable to log in until reactivated.` : `${a?.name} will be able to log in again.`),
    reset: (a) => `A new temporary password will be generated for ${a?.name}. They will be signed out everywhere and must choose a new password.`,
  };

  return (
    <>
      <PageHeader title="Admin Management" description="Create and manage Computer Lab Manager accounts." actions={<Button onClick={() => setForm({ open: true, admin: null })}><Plus className="h-4 w-4" /> New admin</Button>} />
      <TableCard>
        <FilterBar>
          <FilterField label="Search" className="min-w-[220px] flex-1"><SearchInput value={q.search} onChange={(v) => setQ((x) => ({ ...x, page: 1, search: v }))} placeholder="Name, username, email…" /></FilterField>
          <FilterField label="Status"><Select value={q.status} onChange={(e) => setQ((x) => ({ ...x, page: 1, status: e.target.value }))}><option value="">All</option><option value="active">Active</option><option value="inactive">Inactive</option></Select></FilterField>
        </FilterBar>
        <DataTable
          loading={loading} rows={data?.items} page={data?.page} pages={data?.pages} total={data?.total} onPage={(page) => setQ((x) => ({ ...x, page }))}
          empty={<EmptyState icon={UserCog} title="No admins found" description="Create the first Admin account to start managing a lab team." />}
          columns={[
            { key: 'n', header: 'Admin', render: (a) => <div className="flex items-center gap-3"><Avatar name={a.name} /><div><div className="font-medium">{a.name}</div><div className="text-xs text-muted-foreground">@{a.username}{a.email ? ` · ${a.email}` : ''}</div></div></div> },
            { key: 'd', header: 'Designation', render: (a) => a.designation || '—' },
            { key: 's', header: 'Staff', render: (a) => <span>{a.activeStaffCount}<span className="text-muted-foreground"> / {a.staffCount}</span></span> },
            { key: 'l', header: 'Last login', render: (a) => <span className="text-xs text-muted-foreground">{a.lastLoginAt ? fmtDateTime(a.lastLoginAt) : 'Never'}</span> },
            { key: 'st', header: 'Status', render: (a) => <div className="flex gap-1"><Badge tone={a.isActive ? 'green' : 'gray'}>{a.isActive ? 'Active' : 'Inactive'}</Badge>{a.mustChangePassword && <Badge tone="amber">Temp password</Badge>}</div> },
            {
              key: 'a', header: '', className: 'text-right', render: (a) => (
                <div className="flex justify-end gap-0.5">
                  <Button variant="ghost" size="icon" title="Edit" onClick={() => setForm({ open: true, admin: a })}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" title="Reset password" onClick={() => setConfirm({ type: 'reset', admin: a })}><KeyRound className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" title={a.isActive ? 'Deactivate' : 'Activate'} onClick={() => setConfirm({ type: 'status', admin: a })}><Power className={`h-4 w-4 ${a.isActive ? 'text-warning' : 'text-success'}`} /></Button>
                  <Button variant="ghost" size="icon" title="Delete" onClick={() => setConfirm({ type: 'delete', admin: a })}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              ),
            },
          ]}
        />
      </TableCard>

      <Modal open={form.open} onClose={() => setForm({ open: false, admin: null })} title={form.admin ? 'Edit admin' : 'Create admin'} size="lg"
        description={form.admin ? undefined : 'A temporary password is generated; the admin must change it at first sign-in.'}
        footer={<><Button variant="outline" onClick={() => setForm({ open: false, admin: null })}>Cancel</Button><Button type="submit" form="admin-form">{form.admin ? 'Save changes' : 'Create admin'}</Button></>}>
        <UserForm id="admin-form" initial={form.admin} onSubmit={save} hideActions designationLabel="Designation (e.g. Lab Manager)" />
      </Modal>

      <ConfirmDialog
        open={!!confirm && confirm.type !== 'delete'} onClose={() => setConfirm(null)} onConfirm={run} loading={busy}
        title={confirm?.type === 'reset' ? 'Reset password?' : confirm?.admin?.isActive ? 'Deactivate admin?' : 'Activate admin?'}
        message={confirm && msg[confirm.type]?.(confirm.admin)} confirmLabel={confirm?.type === 'reset' ? 'Reset' : confirm?.admin?.isActive ? 'Deactivate' : 'Activate'} danger={confirm?.type === 'reset' || confirm?.admin?.isActive}
      />
      <Modal open={confirm?.type === 'delete'} onClose={() => { setConfirm(null); setReassign(''); }} size="sm" title="Delete admin?"
        footer={<><Button variant="outline" onClick={() => { setConfirm(null); setReassign(''); }}>Cancel</Button><Button variant="danger" loading={busy} onClick={run}>Delete</Button></>}>
        <p className="text-sm text-muted-foreground">This permanently deletes <b className="text-foreground">{confirm?.admin?.name}</b>. This cannot be undone.</p>
        {confirm?.admin?.staffCount > 0 && (
          <Field label={`Reassign ${confirm.admin.staffCount} staff member(s) to`} className="mt-4">
            <FormSelect value={reassign} onChange={(e) => setReassign(e.target.value)}>
              <option value="">Choose an admin…</option>
              {all.data?.items?.filter((a) => a._id !== confirm.admin._id && a.isActive).map((a) => <option key={a._id} value={a._id}>{a.name}</option>)}
            </FormSelect>
          </Field>
        )}
      </Modal>
      <CredentialsModal open={!!creds} onClose={() => setCreds(null)} username={creds?.username} password={creds?.password} title={creds?.title} />
    </>
  );
}
