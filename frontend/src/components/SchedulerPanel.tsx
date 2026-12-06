import { useState } from 'react';
import { CalendarClock, Pause, Play, Plus, Trash2, Zap } from 'lucide-react';
import type { ExtractionLevel, ScheduledJob, ScraperConfig } from '../types/scraper';

interface SchedulerPanelProps {
  schedules: ScheduledJob[];
  onCreateSchedule: (payload: {
    name: string;
    cronExpression: string;
    config: Partial<ScraperConfig>;
  }) => Promise<void>;
  onToggleSchedule: (id: string) => Promise<void>;
  onTriggerSchedule: (id: string) => Promise<void>;
  onDeleteSchedule: (id: string) => Promise<void>;
}

const CRON_PRESETS = [
  { label: 'Every 15 mins', expr: '*/15 * * * *' },
  { label: 'Hourly', expr: '0 * * * *' },
  { label: 'Daily 9:00 AM', expr: '0 9 * * *' },
  { label: 'Weekly Mon', expr: '0 9 * * 1' },
];

export function SchedulerPanel({
  schedules,
  onCreateSchedule,
  onToggleSchedule,
  onTriggerSchedule,
  onDeleteSchedule,
}: SchedulerPanelProps) {
  const [name, setName] = useState('');
  const [cronExpression, setCronExpression] = useState('0 * * * *');
  const [inputType, setInputType] = useState<'urls' | 'query'>('urls');
  const [targetText, setTargetText] = useState('https://vercel.com');
  const [level, setLevel] = useState<ExtractionLevel>(3);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!targetText.trim()) {
      setError('Enter a search query or seed URL(s).');
      return;
    }

    setSubmitting(true);
    try {
      const seedUrls =
        inputType === 'urls'
          ? targetText
              .split(/[\n,]+/)
              .map((u) => u.trim())
              .filter(Boolean)
          : undefined;

      await onCreateSchedule({
        name: name.trim() || `Scheduled Scrape (${cronExpression})`,
        cronExpression: cronExpression.trim(),
        config: {
          inputType,
          query: inputType === 'query' ? targetText.trim() : undefined,
          seedUrls,
          level,
          renderMode: 'auto',
        },
      });
      setName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create schedule');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <form
        onSubmit={handleCreate}
        className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-xl lg:col-span-2"
      >
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <CalendarClock className="h-4 w-4 text-indigo-400" />
            Create Recurring Schedule
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Automate periodic company monitoring using cron expressions
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">Schedule Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Daily AI Startups Monitor"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs font-medium text-slate-300">Cron Expression</label>
            <div className="flex flex-wrap gap-1">
              {CRON_PRESETS.map((p) => (
                <button
                  key={p.expr}
                  type="button"
                  onClick={() => setCronExpression(p.expr)}
                  className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <input
            type="text"
            value={cronExpression}
            onChange={(e) => setCronExpression(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-cyan-300"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">Input Type</label>
            <select
              value={inputType}
              onChange={(e) => setInputType(e.target.value as 'urls' | 'query')}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
            >
              <option value="urls">Seed URLs</option>
              <option value="query">Search Query</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Extraction Level
            </label>
            <select
              value={level}
              onChange={(e) => setLevel(Number(e.target.value) as ExtractionLevel)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
            >
              <option value={1}>Level 1 (Basic)</option>
              <option value={2}>Level 2 (Medium)</option>
              <option value={3}>Level 3 (Advanced)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">
            {inputType === 'urls' ? 'Seed URLs' : 'Search Query'}
          </label>
          <textarea
            rows={3}
            value={targetText}
            onChange={(e) => setTargetText(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          {submitting ? 'Creating...' : 'Create Schedule'}
        </button>
      </form>

      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-xl lg:col-span-3">
        <h2 className="mb-4 text-base font-semibold text-white">
          Scheduled Jobs ({schedules.length})
        </h2>

        {schedules.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 py-12 text-center text-xs text-slate-500">
            No scheduled jobs yet. Create a recurring schedule on the left.
          </div>
        ) : (
          <div className="space-y-3">
            {schedules.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/80 p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-white">{s.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        s.enabled
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-slate-700/40 text-slate-400'
                      }`}
                    >
                      {s.enabled ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-xs text-cyan-300">
                    Cron: {s.cronExpression} • Level {s.config.level}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    Target:{' '}
                    {s.config.inputType === 'query'
                      ? s.config.query
                      : (s.config.seedUrls || []).join(', ')}
                  </div>
                  {s.lastRunAt && (
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      Last run: {new Date(s.lastRunAt).toLocaleString()}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onTriggerSchedule(s.id)}
                    title="Run now"
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-xs text-indigo-300 hover:bg-indigo-500/20"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    Run Now
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleSchedule(s.id)}
                    title={s.enabled ? 'Pause schedule' : 'Resume schedule'}
                    className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
                  >
                    {s.enabled ? (
                      <Pause className="h-3.5 w-3.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSchedule(s.id)}
                    title="Delete schedule"
                    className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-rose-400 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
