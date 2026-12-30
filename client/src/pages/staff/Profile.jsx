import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { PageHeader } from '../../components/ui/Blocks';
import { Avatar, Badge, Button, Card, CardBody, CardHeader, Field, Input } from '../../components/ui';
import { PasswordInput, passwordRule } from '../auth/AuthPages';
import { useAuth } from '../../store/AppContext';
import { patch, post } from '../../services/api';
import { errMsg, fmtDateTime, ROLE_LABEL } from '../../utils/format';

export default function Profile() {
  const { user, setUser } = useAuth();
  const prof = useForm({ resolver: zodResolver(z.object({ name: z.string().trim().min(2), phone: z.string().max(20).optional(), email: z.string().email('Invalid email').or(z.literal('')).optional() })), defaultValues: { name: user.name, phone: user.phone || '', email: user.email || '' } });
  const pw = useForm({ resolver: zodResolver(z.object({ currentPassword: z.string().min(1, 'Required'), newPassword: passwordRule, confirm: z.string() }).refine((d) => d.newPassword === d.confirm, { path: ['confirm'], message: 'Passwords do not match' })) });

  const saveProfile = async (v) => {
    try { const r = await patch('/auth/profile', v); setUser((u) => ({ ...u, ...r.user })); toast.success('Profile updated'); } catch (e) { toast.error(errMsg(e)); }
  };
  const savePw = async (v) => {
    try { await post('/auth/change-password', { currentPassword: v.currentPassword, newPassword: v.newPassword }); toast.success('Password changed'); pw.reset(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <>
      <PageHeader title="My Profile" description="Your details and account security." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Personal information" description="Username and designation are managed by your Admin." />
          <CardBody>
            <div className="mb-5 flex items-center gap-3"><Avatar name={user.name} className="h-12 w-12 text-base" />
              <div><div className="font-medium">{user.name}</div><div className="flex gap-2 text-xs text-muted-foreground">@{user.username} <Badge>{ROLE_LABEL[user.role]}</Badge></div></div></div>
            <form onSubmit={prof.handleSubmit(saveProfile)} className="space-y-4" noValidate>
              <Field label="Full name" error={prof.formState.errors.name?.message}><Input {...prof.register('name')} /></Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Phone"><Input {...prof.register('phone')} /></Field>
                <Field label="Designation"><Input value={user.designation || '—'} disabled readOnly /></Field>
              </div>
              <Field label="Email" error={prof.formState.errors.email?.message} hint="Needed for self-service password reset."><Input type="email" {...prof.register('email')} /></Field>
              <p className="text-xs text-muted-foreground">Last sign-in: {fmtDateTime(user.lastLoginAt)}{user.manager?.name ? ` · Manager: ${user.manager.name}` : ''}</p>
              <Button type="submit" loading={prof.formState.isSubmitting}>Save changes</Button>
            </form>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Change password" />
          <CardBody>
            <form onSubmit={pw.handleSubmit(savePw)} className="space-y-4" noValidate>
              <Field label="Current password" error={pw.formState.errors.currentPassword?.message}><PasswordInput reg={pw.register('currentPassword')} autoComplete="current-password" /></Field>
              <Field label="New password" error={pw.formState.errors.newPassword?.message}><PasswordInput reg={pw.register('newPassword')} autoComplete="new-password" /></Field>
              <Field label="Confirm new password" error={pw.formState.errors.confirm?.message}><PasswordInput reg={pw.register('confirm')} autoComplete="new-password" /></Field>
              <Button type="submit" loading={pw.formState.isSubmitting}>Update password</Button>
            </form>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
