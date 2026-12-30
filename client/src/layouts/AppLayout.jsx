import { useEffect, useState } from 'react';
import { motion, LayoutGroup } from 'framer-motion';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Menu, Moon, Sun, LogOut, Monitor, X, UserCircle, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { NAV } from './nav';
import { useAuth, useTheme } from '../store/AppContext';
import { Avatar } from '../components/ui';
import { cn, ROLE_LABEL } from '../utils/format';

function Sidebar({ onNavigate, group = 'd' }) {
  const { user, settings } = useAuth();
  return (
    <div className="flex h-full flex-col bg-sidebar">
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Monitor className="h-4 w-4" /></div>
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-semibold">{settings?.labName || 'Computer Lab'}</div>
          <div className="text-[11px] text-muted-foreground">Staff Manager</div>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
        <LayoutGroup id={group}>
          {NAV[user.role].map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              onClick={onNavigate}
              className={({ isActive }) => cn('group relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors', isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground')}
            >
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-md bg-primary/10 ring-1 ring-primary/20" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                  {!isActive && <span className="absolute inset-0 rounded-md bg-muted opacity-0 transition-opacity group-hover:opacity-100" />}
                  <n.icon className="relative h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110" />
                  <span className="relative truncate">{n.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </LayoutGroup>
      </nav>
      <div className="border-t border-border p-3 text-[11px] text-muted-foreground">{ROLE_LABEL[user.role]} workspace</div>
    </div>
  );
}

export default function AppLayout() {
  const { user, logout, settings } = useAuth();
  const { dark, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  useEffect(() => { setOpen(false); setMenu(false); }, [loc.pathname]);

  const title = NAV[user.role].find((n) => (n.end ? loc.pathname === n.to : loc.pathname.startsWith(n.to)))?.label;
  const signOut = async () => { await logout(); toast.success('Signed out'); nav('/login'); };
  const profilePath = user.role === 'staff' ? '/staff/profile' : null;

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="hidden w-60 shrink-0 border-r border-border lg:block"><Sidebar /></aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 animate-fadeIn border-r border-border shadow-xl">
            <button className="absolute right-2 top-3 z-10 rounded-md p-1 text-muted-foreground hover:bg-muted" onClick={() => setOpen(false)}><X className="h-4 w-4" /></button>
            <Sidebar group="m" onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur">
          <button className="rounded-md p-1.5 hover:bg-muted lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <h2 className="truncate text-sm font-medium text-muted-foreground">{title}</h2>
          <div className="ml-auto flex items-center gap-1.5">
            <motion.button whileTap={{ scale: 0.85, rotate: 20 }} whileHover={{ scale: 1.1 }} onClick={toggle} className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Toggle theme">
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </motion.button>
            <div className="relative">
              <button onClick={() => setMenu((m) => !m)} className="flex items-center gap-2 rounded-md p-1 pr-2 hover:bg-muted">
                <Avatar name={user.name} />
                <div className="hidden text-left leading-tight sm:block">
                  <div className="text-xs font-medium">{user.name}</div>
                  <div className="text-[11px] text-muted-foreground">{ROLE_LABEL[user.role]}</div>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
              {menu && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
                  <div className="absolute right-0 z-40 mt-1 w-52 animate-fadeIn rounded-lg border border-border bg-card p-1 shadow-lg">
                    <div className="px-3 py-2 text-xs text-muted-foreground">
                      <div className="font-medium text-foreground">{user.name}</div>@{user.username}
                      {settings && <div className="mt-1">Timezone: {settings.timezone}</div>}
                    </div>
                    {profilePath && <button onClick={() => nav(profilePath)} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted"><UserCircle className="h-4 w-4" /> Profile</button>}
                    <button onClick={signOut} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-destructive hover:bg-muted"><LogOut className="h-4 w-4" /> Sign out</button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>
        <main className="app-bg flex-1 overflow-y-auto">
          <motion.div key={loc.pathname} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="mx-auto w-full max-w-7xl p-4 sm:p-6"><Outlet /></motion.div>
        </main>
      </div>
    </div>
  );
}
