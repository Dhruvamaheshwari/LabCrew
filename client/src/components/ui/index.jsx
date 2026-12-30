import { forwardRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cva } from 'class-variance-authority';
import { Loader2, Inbox } from 'lucide-react';
import { cn } from '../../utils/format';

const buttonVariants = cva(
  'btn-shine relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-md text-sm font-medium transition-[background-color,box-shadow,border-color] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap',
  {
    variants: {
      variant: {
        primary: 'bg-gradient-to-b from-primary to-primary/85 text-primary-foreground shadow-sm shadow-primary/30 hover:shadow-md hover:shadow-primary/40',
        outline: 'border border-border bg-card hover:bg-muted hover:border-primary/40',
        ghost: 'hover:bg-muted',
        danger: 'bg-destructive text-white shadow-sm shadow-destructive/30 hover:shadow-md hover:shadow-destructive/40',
        soft: 'bg-primary/10 text-primary hover:bg-primary/20',
      },
      size: { sm: 'h-8 px-3 text-xs', md: 'h-9 px-4', lg: 'h-10 px-5', icon: 'h-8 w-8' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  }
);

/** Animated button: springs up on hover, presses in on click, shine sweep on primary/danger. */
export const Button = forwardRef(function Button({ variant, size, loading, className, children, disabled, ...p }, ref) {
  const off = disabled || loading;
  return (
    <motion.button
      ref={ref}
      disabled={off}
      whileHover={off ? undefined : { y: -1, scale: size === 'icon' ? 1.1 : 1.03 }}
      whileTap={off ? undefined : { scale: 0.94 }}
      transition={{ type: 'spring', stiffness: 500, damping: 28 }}
      className={cn(buttonVariants({ variant, size }), className)}
      {...p}
    >
      <AnimatePresence initial={false}>
        {loading && (
          <motion.span key="spin" initial={{ width: 0, opacity: 0 }} animate={{ width: 16, opacity: 1 }} exit={{ width: 0, opacity: 0 }} className="inline-flex overflow-hidden">
            <Loader2 className="h-4 w-4 animate-spin" />
          </motion.span>
        )}
      </AnimatePresence>
      {children}
    </motion.button>
  );
});

export const Card = forwardRef(function Card({ className, children, ...p }, ref) {
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={cn('rounded-xl border border-border bg-card shadow-sm transition-colors hover:border-border/80', className)}
      {...p}
    >
      {children}
    </motion.div>
  );
});
export const CardHeader = ({ title, description, action, className }) => (
  <div className={cn('flex items-start justify-between gap-3 border-b border-border px-5 py-4', className)}>
    <div>
      <h3 className="font-semibold leading-none">{title}</h3>
      {description && <p className="mt-1.5 text-xs text-muted-foreground">{description}</p>}
    </div>
    {action}
  </div>
);
export const CardBody = ({ className, children }) => <div className={cn('p-5', className)}>{children}</div>;

const tones = {
  gray: 'bg-muted text-muted-foreground',
  blue: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  green: 'bg-success/10 text-success',
  amber: 'bg-warning/15 text-warning',
  red: 'bg-destructive/10 text-destructive',
  violet: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
};
export const Badge = ({ tone = 'gray', className, children }) => (
  <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', tones[tone], className)}>{children}</span>
);

export const STATUS_TONE = { pending: 'gray', in_progress: 'blue', completed: 'green', not_completed: 'red', present: 'green', late: 'amber', working: 'blue', absent: 'red', off: 'gray', active: 'green', inactive: 'gray' };
export const PRIORITY_TONE = { low: 'gray', medium: 'amber', high: 'red', normal: 'gray', important: 'amber', urgent: 'red' };

const field = 'w-full rounded-md border border-border bg-card px-3 text-sm placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:border-primary disabled:opacity-60 disabled:bg-muted';
export const Input = forwardRef(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cn(field, 'h-9', className)} {...p} />;
});
export const Textarea = forwardRef(function Textarea({ className, rows = 3, ...p }, ref) {
  return <textarea ref={ref} rows={rows} className={cn(field, 'py-2 resize-y', className)} {...p} />;
});
export const Select = forwardRef(function Select({ className, children, ...p }, ref) {
  return <select ref={ref} className={cn(field, 'h-9 pr-8', className)} {...p}>{children}</select>;
});

export function Field({ label, error, hint, children, className }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && <label className="text-xs font-medium text-foreground/80">{label}</label>}
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export const Skeleton = ({ className }) => <div className={cn('animate-pulse rounded-md bg-muted', className)} />;
export const Spinner = ({ className }) => <Loader2 className={cn('h-5 w-5 animate-spin text-muted-foreground', className)} />;

export function EmptyState({ icon: Icon = Inbox, title = 'Nothing here yet', description, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 animate-float items-center justify-center rounded-full bg-muted"><Icon className="h-5 w-5 text-muted-foreground" /></div>
      <p className="font-medium">{title}</p>
      {description && <p className="mt-1 max-w-sm text-xs text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
      {message || 'Failed to load data.'} {onRetry && <button onClick={onRetry} className="ml-2 underline">Retry</button>}
    </div>
  );
}

export function ProgressBar({ value = 0, className, tone = 'primary' }) {
  const color = { primary: 'bg-primary', green: 'bg-success', amber: 'bg-warning' }[tone];
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-muted', className)}>
      <motion.div className={cn('h-full rounded-full', color)} initial={{ width: 0 }} animate={{ width: `${Math.min(100, Math.max(0, value))}%` }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} />
    </div>
  );
}

export function Avatar({ name, className }) {
  const i = (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('');
  return <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary', className)}>{i}</div>;
}
