import * as React from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Box,
  CalendarDays,
  CheckSquare,
  Clapperboard,
  Film,
  FolderKanban,
  Kanban,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  MessageSquareOff,
  Settings,
  SlidersHorizontal,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../packages/auth/AuthContext.tsx';
import { Link, useRouter } from '../packages/shared/router.tsx';
import { useWorkspace } from '../packages/shared/WorkspaceContext.tsx';
import type { AppRoute } from '../packages/shared/types.ts';
import { Button } from '../packages/ui/components.tsx';
import { cn } from '../packages/ui/utils.ts';
import { useDepartmentBriefing } from './DepartmentBriefingOverlay.tsx';
import { CommandLogo } from './command-ui/CommandLogo.tsx';

const MissionShredderModal = React.lazy(() =>
  import('./missions/MissionShredderModal.tsx').then((m) => ({
    default: m.MissionShredderModal,
  }))
);

interface NavItem {
  label: string;
  route: AppRoute;
  icon: React.ComponentType<{ className?: string }>;
}

const SIDEBAR_ITEMS: NavItem[] = [
  { label: 'Dashboard', route: '/dashboard', icon: LayoutDashboard },
  { label: 'Mission Control', route: '/mission-control', icon: Terminal },
  { label: 'Projects', route: '/projects', icon: FolderKanban },
  { label: 'Workflow', route: '/workflow', icon: Kanban },
  { label: 'Content Calendar', route: '/content-calendar', icon: CalendarDays },
  { label: 'Production', route: '/production', icon: Film },
  { label: 'Knowledge', route: '/knowledge', icon: BookOpen },
  { label: 'Video Studio', route: '/video-studio', icon: Clapperboard },
  { label: 'AI Workforce', route: '/workforce', icon: Users },
  { label: '3D Deck', route: '/command-deck', icon: Box },
  { label: 'Approvals', route: '/approvals', icon: CheckSquare },
  { label: 'Analytics', route: '/analytics', icon: BarChart3 },
  { label: 'AI Router', route: '/ai-router', icon: SlidersHorizontal },
  { label: 'Settings', route: '/settings', icon: Settings },
];

export function WorkspaceLayout({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const { route, navigate } = useRouter();
  const { user, signOutUser } = useAuth();
  const { settings, approvals, error, refresh, shredModalEvent, dismissShredModal } =
    useWorkspace();
  const { currentBriefing, autoEnabled, replayBriefing, toggleAutoEnabled } =
    useDepartmentBriefing();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const pendingApprovals = React.useMemo(
    () => approvals.filter((a) => a.status === 'Pending'),
    [approvals]
  );
  const pendingCount = pendingApprovals.length;
  const seenPendingIdsRef = React.useRef<Set<string> | null>(null);
  const [newApprovalNotice, setNewApprovalNotice] = React.useState<{
    id: string;
    title: string;
  } | null>(null);

  React.useEffect(() => {
    const currentIds = new Set(pendingApprovals.map((a) => a.id));
    if (seenPendingIdsRef.current === null) {
      seenPendingIdsRef.current = currentIds;
      return;
    }
    const newlyAdded = pendingApprovals.find((a) => !seenPendingIdsRef.current!.has(a.id));
    seenPendingIdsRef.current = currentIds;
    if (newlyAdded) {
      setNewApprovalNotice({ id: newlyAdded.id, title: newlyAdded.title });
    }
  }, [pendingApprovals]);

  const handleSignOut = async () => {
    await signOutUser();
    navigate('/');
  };

  const renderNavLinks = (onNavigate?: () => void) => (
    <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Workspace navigation">
      {SIDEBAR_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = route === item.route;
        return (
          <Link
            key={item.route}
            to={item.route}
            onClick={onNavigate}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap',
              active
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100'
            )}
          >
            <Icon
              className={cn(
                'h-4 w-4 shrink-0',
                active ? 'text-[#2563EB]' : 'text-slate-400'
              )}
            />
            <span>{item.label}</span>
            {item.route === '/approvals' && pendingCount > 0 ? (
              <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-slate-950 tabular-nums">
                {pendingCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-slate-950 text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-800 bg-slate-900 lg:flex">
        <div className="flex h-16 items-center border-b border-slate-800 px-5">
          <Link to="/dashboard" className="whitespace-nowrap">
            <CommandLogo size="sm" tagline={false} intro />
          </Link>
        </div>

        {renderNavLinks()}

        <div className="border-t border-slate-800 p-4">
          <div className="px-2 pb-3">
            <p className="truncate text-xs font-medium text-slate-200">
              {settings.businessName || user?.displayName || 'Workspace'}
            </p>
            <p className="truncate text-xs text-slate-500">{user?.email}</p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-slate-400 hover:text-white"
            onClick={handleSignOut}
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </Button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/80"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col border-r border-slate-800 bg-slate-900">
            <div className="flex h-16 items-center justify-between border-b border-slate-800 px-5">
              <CommandLogo size="sm" tagline={false} intro />
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(() => setMobileOpen(false))}
            <div className="border-t border-slate-800 p-4">
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start text-slate-400 hover:text-white"
                onClick={handleSignOut}
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </Button>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-2 border-b border-slate-800 bg-slate-950 px-3 sm:h-16 sm:gap-4 sm:px-6">
          <div className="flex items-center gap-2 min-w-0 sm:gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                {settings.businessName || 'CommandAI'}
              </span>
              <span className="text-slate-700 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="truncate font-display text-sm font-semibold text-white">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentBriefing ? (
              <>
                <button
                  type="button"
                  onClick={replayBriefing}
                  title={`Hear ${currentBriefing.directorName} briefing`}
                  className="inline-flex h-8 items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 pl-1 pr-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-700 hover:bg-slate-800 cursor-pointer"
                >
                  <img
                    src={currentBriefing.avatarUrl}
                    alt={currentBriefing.directorName}
                    className="h-6 w-6 rounded-full object-cover object-top"
                  />
                  <span className="hidden sm:inline whitespace-nowrap">
                    {currentBriefing.directorName}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={toggleAutoEnabled}
                  aria-label={
                    autoEnabled
                      ? 'Disable automatic director briefings'
                      : 'Enable automatic director briefings'
                  }
                  title={
                    autoEnabled
                      ? 'Auto-briefings On (click to turn off)'
                      : 'Auto-briefings Off (click to turn on)'
                  }
                  className={cn(
                    'inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer',
                    autoEnabled
                      ? 'border-blue-500/35 bg-blue-950/25 text-blue-300 hover:bg-blue-950/40'
                      : 'border-slate-800 bg-slate-900 text-slate-500 hover:text-slate-300'
                  )}
                >
                  {autoEnabled ? (
                    <MessageSquare className="h-3.5 w-3.5" />
                  ) : (
                    <MessageSquareOff className="h-3.5 w-3.5" />
                  )}
                </button>
              </>
            ) : null}
            {pendingCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setNewApprovalNotice(null);
                  navigate('/approvals');
                }}
                aria-label={`${pendingCount} item${pendingCount === 1 ? '' : 's'} waiting for approval`}
                title={`${pendingCount} item${pendingCount === 1 ? '' : 's'} ready for your approval`}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-500/25 cursor-pointer"
              >
                <Bell className="h-3.5 w-3.5" />
                <span className="tabular-nums">{pendingCount}</span>
                <span className="hidden md:inline whitespace-nowrap">to approve</span>
              </button>
            ) : null}
            {route !== '/mission-control' ? (
              <Button
                size="sm"
                className="px-2.5 text-xs sm:px-3"
                onClick={() => navigate('/mission-control')}
              >
                <span className="sm:hidden">Mission</span>
                <span className="hidden sm:inline">Issue Mission</span>
              </Button>
            ) : null}
          </div>
        </header>

        <main className="min-w-0 flex-1 overflow-x-hidden px-3 py-5 sm:px-6 sm:py-8">
          <div className="mx-auto w-full min-w-0 max-w-7xl space-y-6">
            {newApprovalNotice && route !== '/approvals' ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-950/35 px-4 py-3 text-sm text-amber-100">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Bell className="h-4 w-4 shrink-0 text-amber-300" />
                  <span className="truncate">
                    Ready for your approval: <strong>{newApprovalNotice.title}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    onClick={() => {
                      setNewApprovalNotice(null);
                      navigate('/approvals');
                    }}
                  >
                    Review Now
                  </Button>
                  <button
                    type="button"
                    onClick={() => setNewApprovalNotice(null)}
                    aria-label="Dismiss notification"
                    className="rounded p-1 text-amber-200/70 hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : null}
            {error ? (
              <div className="flex items-center justify-between gap-4 rounded-xl border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-red-300">
                <span>{error}</span>
                <Button size="sm" variant="outline" onClick={() => void refresh()}>
                  Retry
                </Button>
              </div>
            ) : null}
            {children}
          </div>
        </main>
      </div>

      {shredModalEvent ? (
        <React.Suspense fallback={null}>
          <MissionShredderModal
            event={shredModalEvent}
            onClose={dismissShredModal}
            onOpenDeck={() => {
              dismissShredModal();
              navigate('/command-deck');
            }}
          />
        </React.Suspense>
      ) : null}
    </div>
  );
}
