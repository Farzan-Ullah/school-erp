import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, LogOut, Menu, Moon, Sun, X, GraduationCap } from 'lucide-react';
import { toggleTheme } from '../../app/uiSlice.js';
import { clearSession } from '../../app/authSlice.js';
import { apiClient } from '../../services/apiClient.js';
import { cn } from '../../utils/cn.js';
import { isSingleOriginHost } from '../../utils/tenantContext.js';

export function AppShell({ title, subtitle, navItems, logoUrl }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const theme = useSelector((s) => s.ui.theme);
  const { user, refreshToken, realm } = useSelector((s) => s.auth);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: notifData } = useQuery({
    queryKey: ['in-app-notifications'],
    queryFn: async () => (await apiClient.get('/notifications')).data.data,
    enabled: realm === 'tenant'
  });

  const markRead = useMutation({
    mutationFn: async (id) => apiClient.patch(`/notifications/${id}/read`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['in-app-notifications'] })
  });

  async function handleLogout() {
    try {
      const logoutUrl = realm === 'platform' ? '/platform/auth/logout' : '/auth/logout';
      await apiClient.post(logoutUrl, { refreshToken });
    } catch {
      // ignore logout error and clear local session
    } finally {
      dispatch(clearSession());
      if (isSingleOriginHost()) {
        window.sessionStorage.removeItem('dev_subdomain_override');
      }
      navigate('/login');
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b px-4">
        {logoUrl ? (
          <img src={logoUrl} alt={title} className="h-7 w-7 rounded object-cover" />
        ) : (
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <GraduationCap className="h-4 w-4" />
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-none">{title}</p>
          {subtitle && <p className="mt-1 truncate text-[11px] text-muted-foreground">{subtitle}</p>}
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                )
              }
            >
              {Icon && <Icon className="h-4 w-4 shrink-0" />}
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="shrink-0 border-t bg-card p-3">
        <div className="mb-2 rounded-md bg-muted/50 px-3 py-2">
          <p className="truncate text-xs font-medium">
            {user?.name || `${user?.firstName || ''} ${user?.lastName || ''}`.trim()}
          </p>
          <p className="truncate text-[11px] text-muted-foreground">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col border-r bg-card">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="flex h-full w-64 flex-col border-r bg-card">{sidebarContent}</div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileOpen(false)}>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="m-3 rounded-md bg-card p-1.5"
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-card/80 px-4 backdrop-blur-sm lg:px-6">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-accent md:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link to="/" className="text-xs text-muted-foreground hover:text-foreground">
              {subtitle || 'Workspace'}
            </Link>
          </div>

          <div className="relative flex items-center gap-2">
            {realm === 'tenant' && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  className="relative flex h-8 w-8 items-center justify-center rounded-md border bg-background text-muted-foreground hover:text-foreground"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {(notifData?.unreadCount || 0) > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                      {notifData.unreadCount}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-lg border bg-card p-3 shadow-lg z-50">
                    <p className="mb-2 text-xs font-semibold">Notifications</p>
                    <div className="max-h-60 space-y-1.5 overflow-y-auto">
                      {(notifData?.items || []).length === 0 ? (
                        <p className="text-xs text-muted-foreground">No notifications yet.</p>
                      ) : (
                        notifData.items.slice(0, 8).map((n) => (
                          <button
                            key={n._id}
                            type="button"
                            onClick={() => !n.isRead && markRead.mutate(n._id)}
                            className={`w-full rounded-md border p-2 text-left text-xs ${
                              n.isRead ? 'opacity-60' : 'bg-primary/5 border-primary/20'
                            }`}
                          >
                            <p className="font-semibold">{n.title}</p>
                            <p className="text-[11px] text-muted-foreground">{n.message}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => dispatch(toggleTheme())}
              className="flex h-8 w-8 items-center justify-center rounded-md border bg-background text-muted-foreground hover:text-foreground"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
