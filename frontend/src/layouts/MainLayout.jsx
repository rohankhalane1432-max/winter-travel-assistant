import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  ChevronDown,
  CloudFog,
  GitCompareArrows,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  RefreshCw,
  Settings,
  Snowflake,
  TrainFront,
  User,
  X,
  CheckCircle2,
  AlertTriangle,
  Info,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { DataSourceBadge } from '../components/Badges.jsx';
import { formatRelativeTime } from '../utils/format.js';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/journeys/new', label: 'Add New Journey', icon: PlusCircle },
  { to: '/journeys', label: 'My Journeys', icon: TrainFront },
  { to: '/analysis', label: 'Connection Risk Analysis', icon: Activity },
  { to: '/alternatives', label: 'Alternative Connections', icon: GitCompareArrows },
  { to: '/notifications', label: 'Notifications', icon: Bell, badge: true },
  { to: '/history', label: 'Journey History', icon: History },
  { to: '/settings', label: 'Settings & Account', icon: Settings },
];

export function MainLayout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const {
    unreadCount,
    systemStatus,
    journeySummary,
    monitoring,
    runMonitorCycle,
    toasts,
    dismissToast,
  } = useApp();
  const { user, logout, authMode } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const providerMode = systemStatus?.provider?.mode || 'mock';
  const liveReady = systemStatus?.provider?.liveConfigured;
  const sourceBadgeType =
    providerMode === 'live' ? (liveReady ? 'LIVE' : 'UNAVAILABLE') : 'SAMPLE';
  const fogLabel = systemStatus?.provider?.fogScenario?.label;
  const lastUpdated =
    journeySummary?.lastSuccessfulUpdateAt ||
    systemStatus?.provider?.cacheAndUsage?.lastSuccessfulUpdateAt;

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const initials = (user?.name || user?.email || 'U')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex min-h-screen bg-slate-50">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-slate-950 text-slate-100 transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 shadow-lg shadow-sky-500/20">
              <Snowflake className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-tight text-white">RailGuard Winter</h1>
              <p className="text-[11px] font-medium text-sky-300/80">Connection Risk AI</p>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map(({ to, label, icon: Icon, badge }) => {
            const isActive =
              to === '/'
                ? location.pathname === '/'
                : to === '/journeys'
                ? location.pathname === '/journeys'
                : location.pathname.startsWith(to);

            return (
              <NavLink
                key={to}
                to={to}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-sky-500/15 text-sky-300 ring-1 ring-inset ring-sky-500/30'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  {label}
                </span>
                {badge && unreadCount > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Sidebar Data Source Summary */}
        <div className="border-t border-slate-800/80 p-4">
          <div className="rounded-xl bg-slate-900/90 p-3.5 ring-1 ring-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Data Source
              </span>
              <DataSourceBadge source={sourceBadgeType} />
            </div>
            <p className="mt-1.5 truncate text-xs font-semibold text-slate-200">
              {providerMode === 'mock' ? 'MockTrainProvider' : 'RailwayApiProvider'}
            </p>
            {lastUpdated && (
              <p className="mt-1 text-[10px] text-slate-400">
                Updated {formatRelativeTime(lastUpdated)}
              </p>
            )}
            {fogLabel && (
              <div className="mt-2 flex items-center gap-1.5 text-[11px] text-sky-300">
                <CloudFog className="h-3.5 w-3.5" />
                <span>{fogLabel}</span>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2.5">
              <DataSourceBadge source={sourceBadgeType} size="sm" />
              <span className="text-xs text-slate-500">
                {providerMode === 'mock'
                  ? 'Sample schedules active'
                  : liveReady
                  ? 'Connected to external Railway API'
                  : 'Live API unavailable'}
                {lastUpdated ? ` · Last updated ${formatRelativeTime(lastUpdated)}` : ''}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => runMonitorCycle({ skipCache: true })}
              disabled={monitoring}
              className="btn-secondary !py-2 !px-3.5 text-xs"
              title="Refresh train status for your active journeys"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${monitoring ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">{monitoring ? 'Refreshing...' : 'Refresh Train Status'}</span>
            </button>

            <NavLink
              to="/notifications"
              className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 shadow-sm hover:bg-slate-50"
              title="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </NavLink>

            {/* User Profile Menu */}
            <div className="relative">
              <button
                onClick={() => setProfileOpen((v) => !v)}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white py-1.5 pl-2 pr-2.5 shadow-sm hover:bg-slate-50"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-600 text-[11px] font-bold text-white">
                  {initials}
                </span>
                <span className="hidden sm:block max-w-[120px] truncate text-xs font-semibold text-slate-800">
                  {user?.name || 'Traveler'}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {profileOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setProfileOpen(false)} />
                  <div className="absolute right-0 z-50 mt-2 w-60 rounded-2xl border border-slate-200 bg-white p-2 shadow-elevated">
                    <div className="border-b border-slate-100 px-3 py-2.5">
                      <p className="truncate text-xs font-bold text-slate-900">{user?.name}</p>
                      <p className="truncate text-[11px] text-slate-500">{user?.email}</p>
                      <p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-sky-600">
                        {authMode === 'cognito' ? 'Amazon Cognito' : 'Local Mock Auth'}
                      </p>
                    </div>
                    <NavLink
                      to="/settings"
                      onClick={() => setProfileOpen(false)}
                      className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <User className="h-4 w-4 text-slate-400" />
                      Profile & Settings
                    </NavLink>
                    <button
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign Out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Toast Stack */}
      <div className="fixed bottom-4 right-4 z-[60] flex max-w-sm flex-col gap-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium shadow-elevated backdrop-blur-sm ${
              toast.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : toast.type === 'warning'
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : toast.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-800'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            ) : toast.type === 'error' || toast.type === 'warning' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
            )}
            <span className="flex-1 text-xs leading-relaxed">{toast.message}</span>
            <button onClick={() => dismissToast(toast.id)} className="text-slate-400 hover:text-slate-700">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
