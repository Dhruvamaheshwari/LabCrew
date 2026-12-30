import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AnimatePresence, motion } from 'framer-motion';
import { X, AlertTriangle, Copy, Check, KeyRound } from 'lucide-react';
import { Button } from './index';
import { cn } from '../../utils/format';

export function Modal({ open, onClose, title, description, children, footer, size = 'md' }) {
  const w = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' }[size];
  return (
    <Dialog.Root open={!!open} onOpenChange={(o) => !o && onClose?.()}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[3px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} />
            </Dialog.Overlay>
            <div className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
              <Dialog.Content
                asChild
                forceMount
                onOpenAutoFocus={(e) => {
                  const el = e.target?.querySelector?.('input:not([type=hidden]),textarea,select');
                  if (el) { e.preventDefault(); el.focus(); }
                }}
                aria-describedby={undefined}
              >
                <motion.div
                  className={cn('pointer-events-auto flex max-h-[92vh] w-full flex-col rounded-t-2xl border border-border bg-card shadow-2xl sm:rounded-2xl', w)}
                  initial={{ opacity: 0, y: 40, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 24, scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                >
                  <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
                    <div>
                      <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
                      {description && <Dialog.Description className="mt-1 text-xs text-muted-foreground">{description}</Dialog.Description>}
                    </div>
                    <Dialog.Close className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground" aria-label="Close"><X className="h-4 w-4" /></Dialog.Close>
                  </div>
                  <div className="overflow-y-auto px-5 py-4">{children}</div>
                  {footer && <div className="flex justify-end gap-2 border-t border-border px-5 py-3">{footer}</div>}
                </motion.div>
              </Dialog.Content>
            </div>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirm', danger, loading }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={title}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
        </>
      }
    >
      <div className="flex gap-3">
        {danger && <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />}
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
    </Modal>
  );
}

/** Shows a temporary password exactly once after create / reset. */
export function CredentialsModal({ open, onClose, username, password, title = 'Temporary credentials' }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [open]);
  const copy = async () => {
    await navigator.clipboard?.writeText(`Username: ${username}\nTemporary password: ${password}`);
    setCopied(true);
  };
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm" description="Shown only once. The user must change it at first sign-in." footer={<Button onClick={onClose}>Done</Button>}>
      <div className="space-y-3 rounded-lg border border-border bg-muted/50 p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground"><KeyRound className="h-3.5 w-3.5" /> Share these securely</div>
        <div><div className="text-xs text-muted-foreground">Username</div><div className="font-mono text-sm">{username}</div></div>
        <div><div className="text-xs text-muted-foreground">Temporary password</div><div className="select-all font-mono text-base font-semibold">{password}</div></div>
        <Button variant="outline" size="sm" onClick={copy}>{copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? 'Copied' : 'Copy'}</Button>
      </div>
    </Modal>
  );
}
