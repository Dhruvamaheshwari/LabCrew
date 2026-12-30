import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, Field, Input } from './ui';
import { passwordRule } from '../pages/auth/AuthPages';

const base = {
  name: z.string().trim().min(2, 'Enter the full name').max(80),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,30}$/, '3-30 chars: letters, numbers, . _ -'),
  email: z.string().trim().email('Invalid email').or(z.literal('')).optional(),
  phone: z.string().trim().max(20).optional(),
  designation: z.string().trim().max(80).optional(),
  salary: z.string().optional().refine((v) => !v || (!Number.isNaN(Number(v)) && Number(v) >= 0), 'Enter a valid amount'),
};
const createSchema = z.object({ ...base, password: passwordRule.or(z.literal('')).optional() });
const editSchema = z.object(base);

/** Create/edit form for Admin and Staff accounts. */
export default function UserForm({ initial, onSubmit, onCancel, submitLabel = 'Save', designationLabel = 'Designation', withSalary, id = 'user-form', hideActions }) {
  const editing = !!initial;
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(editing ? editSchema : createSchema),
    defaultValues: { name: '', username: '', email: '', phone: '', designation: '', salary: '', password: '' },
  });
  useEffect(() => { reset(initial ? { name: initial.name, username: initial.username, email: initial.email || '', phone: initial.phone || '', designation: initial.designation || '', salary: initial.salary ? String(initial.salary) : '' } : undefined); }, [initial, reset]);

  return (
    <form id={id} onSubmit={handleSubmit((v) => onSubmit({ ...v, salary: withSalary ? Number(v.salary || 0) : undefined }))} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" error={errors.name?.message}><Input {...register('name')} autoFocus /></Field>
        <Field label="Username" error={errors.username?.message} hint={editing ? undefined : 'Unique login name'}><Input {...register('username')} autoComplete="off" /></Field>
        <Field label="Email" error={errors.email?.message} hint="Optional · enables self-service password reset"><Input type="email" {...register('email')} /></Field>
        <Field label="Phone" error={errors.phone?.message}><Input {...register('phone')} /></Field>
        <Field label={designationLabel} className="sm:col-span-2"><Input {...register('designation')} /></Field>
        {withSalary && (
          <Field label="Monthly salary (₹)" error={errors.salary?.message} hint="Day = salary ÷ 30 · absences, late arrival and early leave are deducted automatically" className="sm:col-span-2">
            <Input type="number" min="0" step="100" placeholder="e.g. 25000" {...register('salary')} />
          </Field>
        )}
        {!editing && (
          <Field label="Temporary password" error={errors.password?.message} hint="Leave blank to auto-generate a strong one" className="sm:col-span-2">
            <Input {...register('password')} autoComplete="off" placeholder="Auto-generate" />
          </Field>
        )}
      </div>
      {!hideActions && (
        <div className="flex justify-end gap-2">
          {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>}
          <Button type="submit" loading={isSubmitting}>{submitLabel}</Button>
        </div>
      )}
    </form>
  );
}
