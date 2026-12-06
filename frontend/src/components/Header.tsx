import { Activity, Building2, CalendarClock, History, Radar } from 'lucide-react';
import type { HealthResponse } from '../types/scraper';

export type ActiveTab = 'workspace' | 'directory' | 'scheduler' | 'history';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  health: HealthResponse | null;
  healthError: boolean;
}

export function Header({ activeTab, onTabChange, health, healthError }: HeaderProps) {
  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof Radar }> = [
    { id: 'workspace', label: 'Scraper Workspace', icon: Radar },
    { id: 'directory', label: 'Company Directory', icon: Building2 },
    { id: 'scheduler', label: 'Scheduler', icon: CalendarClock },
    { id: 'history', label: 'Job History', icon: History },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-lg shadow-indigo-500/20">
            <Radar className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
              Unicraft Scout
            </h1>
            <p className="text-xs text-slate-400">
              Company Discovery &amp; Multi-Level Web Intelligence
            </p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-1.5" aria-label="Main navigation">
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition sm:text-sm ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/90 px-3 py-1.5 text-xs">
          <Activity
            className={`h-3.5 w-3.5 ${
              healthError
                ? 'text-rose-400'
                : health
                  ? 'text-emerald-400'
                  : 'text-amber-400'
            }`}
          />
          {healthError ? (
            <span className="text-rose-300">API Offline</span>
          ) : health ? (
            <span className="text-slate-300">
              API Online <span className="text-slate-500">•</span>{' '}
              <span className="text-cyan-300">{health.dbMode}</span>
            </span>
          ) : (
            <span className="text-slate-400">Connecting...</span>
          )}
        </div>
      </div>
    </header>
  );
}
