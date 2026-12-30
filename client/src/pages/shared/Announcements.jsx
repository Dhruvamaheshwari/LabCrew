import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Megaphone, Pencil, Pin, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '../../components/ui/Blocks';
import { Badge, Button, Card, EmptyState, Field, Input, PRIORITY_TONE, Select, Skeleton, Textarea } from '../../components/ui';
import { ConfirmDialog, Modal } from '../../components/ui/Modal';
import { Pagination } from '../../components/ui/DataTable';
import { useFetch } from '../../hooks/useFetch';
import { del, patch, post } from '../../services/api';
import { useAuth } from '../../store/AppContext';
import { errMsg, fmtDateTime } from '../../utils/format';

const schema = z.object({ title: z.string().trim().min(2, 'Title is required').max(140), body: z.string().trim().min(2, 'Write the announcement').max(4000), priority: z.enum(['normal', 'important', 'urgent']), pinned: z.boolean().optional(), expiresAt: z.string().optional() });

function FormModal({ open, onClose, item, onSaved }) {
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });
  useEffect(() => {
    if (open) reset(item ? { title: item.title, body: item.body, priority: item.priority, pinned: item.pinned, expiresAt: item.expiresAt ? item.expiresAt.slice(0, 10) : '' } : { title: '', body: '', priority: 'normal', pinned: false, expiresAt: '' });
  }, [open, item, reset]);
  const submit = async (v) => {
    const body = { ...v, pinned: !!v.pinned, expiresAt: v.expiresAt ? new Date(`${v.expiresAt}T23:59:59`).toISOString() : null };
    try {
      if (item) await patch(`/announcements/${item._id}`, body); else await post('/announcements', body);
      toast.success(item ? 'Announcement updated' : 'Announcement published');
      onSaved(); onClose();
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Modal open={open} onClose={onClose} title={item ? 'Edit announcement' : 'New announcement'} description="Visible to the staff you manage."
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={handleSubmit(submit)} loading={isSubmitting}>{item ? 'Save' : 'Publish'}</Button></>}>
      <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
        <Field label="Title" error={errors.title?.message}><Input autoFocus {...register('title')} /></Field>
        <Field label="Message" error={errors.body?.message}><Textarea rows={5} {...register('body')} /></Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Priority"><Select {...register('priority')}><option value="normal">Normal</option><option value="important">Important</option><option value="urgent">Urgent</option></Select></Field>
          <Field label="Expires (optional)"><Input type="date" {...register('expiresAt')} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-[hsl(var(--primary))]" {...register('pinned')} /> Pin to the top</label>
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  );
}

export default function Announcements() {
  const { user } = useAuth();
  const canWrite = user.role !== 'staff';
  const [page, setPage] = useState(1);
  const { data, loading, reload } = useFetch('/announcements', { page, limit: 8 });
  const [modal, setModal] = useState({ open: false, item: null });
  const [delItem, setDelItem] = useState(null);
  const canEdit = (a) => user.role === 'super_admin' || a.author?._id === user._id;
  const remove = async () => {
    try { await del(`/announcements/${delItem._id}`); toast.success('Announcement deleted'); setDelItem(null); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <>
      <PageHeader title="Announcements" description={canWrite ? 'Share important instructions with your staff.' : 'Updates and instructions from your Admin.'}
        actions={canWrite && <Button onClick={() => setModal({ open: true, item: null })}><Plus className="h-4 w-4" /> New announcement</Button>} />
      <div className="space-y-3">
        {loading && !data ? <><Skeleton className="h-24" /><Skeleton className="h-24" /></> : data?.items?.length ? data.items.map((a) => (
          <Card key={a._id} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {a.pinned && <Pin className="h-3.5 w-3.5 text-primary" />}
                  <h3 className="font-semibold">{a.title}</h3>
                  {a.priority !== 'normal' && <Badge tone={PRIORITY_TONE[a.priority]}>{a.priority}</Badge>}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">{a.author?.name} · {fmtDateTime(a.createdAt)}{a.expiresAt ? ` · expires ${fmtDateTime(a.expiresAt)}` : ''}</p>
              </div>
              {canWrite && canEdit(a) && (
                <div className="flex shrink-0">
                  <Button variant="ghost" size="icon" onClick={() => setModal({ open: true, item: a })} aria-label="Edit"><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" onClick={() => setDelItem(a)} aria-label="Delete"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              )}
            </div>
            <p className="mt-3 whitespace-pre-wrap text-sm">{a.body}</p>
          </Card>
        )) : <Card><EmptyState icon={Megaphone} title="No announcements" description={canWrite ? 'Publish your first announcement.' : 'Nothing to show right now.'} /></Card>}
      </div>
      {data?.pages > 1 && <Card className="mt-3"><Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} /></Card>}
      <FormModal open={modal.open} item={modal.item} onClose={() => setModal({ open: false, item: null })} onSaved={reload} />
      <ConfirmDialog open={!!delItem} onClose={() => setDelItem(null)} onConfirm={remove} danger title="Delete announcement?" message={`"${delItem?.title}" will be removed for everyone.`} confirmLabel="Delete" />
    </>
  );
}
