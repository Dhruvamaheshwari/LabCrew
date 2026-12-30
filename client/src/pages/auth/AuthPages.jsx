import { useState } from 'react';
import { motion } from 'framer-motion';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Monitor, Moon, Sun, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { Button, Field, Input } from '../../components/ui';
import { useAuth, useTheme } from '../../store/AppContext';
import { post } from '../../services/api';
import { errMsg, ROLE_HOME } from '../../utils/format';

export const passwordRule = z
  .string()
  .min(8, 'At least 8 characters')
  .regex(/[A-Za-z]/, 'Include a letter')
  .regex(/\d/, 'Include a number');

function Shell({ title, subtitle, children, back }) {
  const { dark, toggle } = useTheme();
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-muted/40 p-4">
      <motion.div aria-hidden className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-primary/20 blur-3xl" animate={{ x: [0, 40, 0], y: [0, 30, 0] }} transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }} />
      <motion.div aria-hidden className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full bg-success/15 blur-3xl" animate={{ x: [0, -40, 0], y: [0, -30, 0] }} transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }} />
      <button onClick={toggle} className="absolute right-4 top-4 rounded-md p-2 text-muted-foreground hover:bg-muted" aria-label="Toggle theme">
        {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>
      <motion.div className="relative w-full max-w-sm" initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
        <div className="mb-6 flex flex-col items-center text-center">
          <motion.div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/40" initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', delay: 0.15, stiffness: 300, damping: 15 }}><Monitor className="h-5 w-5" /></motion.div>
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card/90 p-6 shadow-xl shadow-black/5 backdrop-blur">{children}</div>
        {back && <Link to="/login" className="mt-4 flex items-center justify-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ArrowLeft className="h-3 w-3" /> Back to sign in</Link>}
      </motion.div>
    </div>
  );
}

const PasswordInput = ({ reg, ...p }) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input type={show ? 'text' : 'password'} className="pr-9" {...reg} {...p} />
      <button type="button" tabIndex={-1} onClick={() => setShow((s) => !s)} className="absolute right-2 top-2 text-muted-foreground hover:text-foreground" aria-label="Show password">
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
};
export { PasswordInput };

export function LoginPage() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [err, setErr] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(z.object({ username: z.string().min(1, 'Enter your username'), password: z.string().min(1, 'Enter your password') })),
  });
  if (user) return <Navigate to={ROLE_HOME[user.role]} replace />;
  const submit = async (v) => {
    setErr('');
    try {
      const u = await login(v.username.trim(), v.password);
      toast.success(`Welcome back, ${u.name.split(' ')[0]}`);
      nav(ROLE_HOME[u.role], { replace: true });
    } catch (e) { setErr(errMsg(e)); }
  };
  return (
    <Shell title="Sign in" subtitle="Computer Lab Staff Manager">
      <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
        {err && <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">{err}</div>}
        <Field label="Username" error={errors.username?.message}><Input autoFocus autoComplete="username" placeholder="e.g. priya" {...register('username')} /></Field>
        <Field label="Password" error={errors.password?.message}><PasswordInput autoComplete="current-password" reg={register('password')} placeholder="••••••••" /></Field>
        <Button type="submit" className="w-full" loading={isSubmitting}>Sign in</Button>
        <div className="text-center"><Link to="/forgot-password" className="text-xs text-primary hover:underline">Forgot password?</Link></div>
      </form>
    </Shell>
  );
}

export function ForgotPasswordPage() {
  const [done, setDone] = useState(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ identifier: z.string().min(3, 'Enter your username or email') })) });
  const submit = async (v) => {
    try { setDone(await post('/auth/forgot-password', v)); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Shell title="Reset your password" subtitle="We’ll issue a reset link valid for 30 minutes" back>
      {done ? (
        <div className="space-y-3 text-sm">
          <p className="text-muted-foreground">{done.message}</p>
          {done.devResetLink && (
            <div className="rounded-md border border-border bg-muted/50 p-3 text-xs">
              <div className="mb-1 font-medium">Development mode</div>No mail server is configured, so the link is shown here (and printed in the server console):
              <a className="mt-1 block break-all text-primary underline" href={done.devResetLink.replace(/^https?:\/\/[^/]+/, '')}>{done.devResetLink}</a>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
          <Field label="Username or email" error={errors.identifier?.message} hint="Staff without an email on file should ask their Admin for a password reset.">
            <Input autoFocus {...register('identifier')} />
          </Field>
          <Button type="submit" className="w-full" loading={isSubmitting}>Send reset link</Button>
        </form>
      )}
    </Shell>
  );
}

const pwSchema = z.object({ password: passwordRule, confirm: z.string() }).refine((d) => d.password === d.confirm, { path: ['confirm'], message: 'Passwords do not match' });

export function ResetPasswordPage() {
  const { token } = useParams();
  const nav = useNavigate();
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(pwSchema) });
  const submit = async (v) => {
    try {
      await post(`/auth/reset-password/${token}`, { password: v.password });
      toast.success('Password updated. Please sign in.');
      nav('/login');
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Shell title="Choose a new password" subtitle="Use at least 8 characters with a letter and a number" back>
      <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
        <Field label="New password" error={errors.password?.message}><PasswordInput reg={register('password')} autoComplete="new-password" /></Field>
        <Field label="Confirm password" error={errors.confirm?.message}><PasswordInput reg={register('confirm')} autoComplete="new-password" /></Field>
        <Button type="submit" className="w-full" loading={isSubmitting}>Reset password</Button>
      </form>
    </Shell>
  );
}

/** Shown instead of the app while a temporary password is still in use. */
export function ForceChangePassword() {
  const { setUser, logout, reloadSettings } = useAuth();
  const schema = z.object({ currentPassword: z.string().min(1, 'Required'), newPassword: passwordRule, confirm: z.string() }).refine((d) => d.newPassword === d.confirm, { path: ['confirm'], message: 'Passwords do not match' });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });
  const submit = async (v) => {
    try {
      const r = await post('/auth/change-password', { currentPassword: v.currentPassword, newPassword: v.newPassword });
      toast.success('Password changed');
      setUser(r.user);
      await reloadSettings();
    } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <Shell title="Set a new password" subtitle="Your account uses a temporary password. Choose your own to continue.">
      <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
        <Field label="Temporary password" error={errors.currentPassword?.message}><PasswordInput reg={register('currentPassword')} autoComplete="current-password" /></Field>
        <Field label="New password" error={errors.newPassword?.message}><PasswordInput reg={register('newPassword')} autoComplete="new-password" /></Field>
        <Field label="Confirm new password" error={errors.confirm?.message}><PasswordInput reg={register('confirm')} autoComplete="new-password" /></Field>
        <Button type="submit" className="w-full" loading={isSubmitting}>Update password</Button>
        <button type="button" onClick={logout} className="w-full text-center text-xs text-muted-foreground hover:text-foreground">Sign out</button>
      </form>
    </Shell>
  );
}
