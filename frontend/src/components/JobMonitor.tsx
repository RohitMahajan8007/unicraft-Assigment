import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  StopCircle,
  Terminal,
  XCircle,
} from 'lucide-react';
import type { ScrapeJob } from '../types/scraper';

interface JobMonitorProps {
  job: ScrapeJob;
  onCancel: (id: string) => Promise<void>;
}

export function JobMonitor({ job, onCancel }: JobMonitorProps) {
  const [view, setView] = useState<'logs' | 'errors'>('logs');
  const [cancelling, setCancelling] = useState(false);

  const total = Math.max(1, job.stats.totalTargets || job.stats.processedTargets || 1);
  const pct =
    job.status === 'completed'
      ? 100
      : Math.min(100, Math.round((job.stats.processedTargets / total) * 100));

  const statusBadge = {
    pending: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    running: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    completed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    failed: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    cancelled: 'bg-slate-700/40 text-slate-300 border-slate-600/40',
  }[job.status];

  const handleCancel = async () => {
    setCancelling(true);
    try {
      await onCancel(job.id);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-semibold text-white">{job.name}</h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${statusBadge}`}
            >
              {job.status === 'running' && <Loader2 className="h-3 w-3 animate-spin" />}
              {job.status === 'completed' && <CheckCircle2 className="h-3 w-3" />}
              {job.status === 'failed' && <XCircle className="h-3 w-3" />}
              {job.status}
            </span>
          </div>
          <p className="mt-0.5 font-mono text-[11px] text-slate-400">
            Job ID: {job.id} • Level {job.config.level} • Mode: {job.config.renderMode}
          </p>
        </div>

        {(job.status === 'running' || job.status === 'pending') && (
          <button
            type="button"
            onClick={handleCancel}
            disabled={cancelling}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
          >
            <StopCircle className="h-3.5 w-3.5" />
            <span>{cancelling ? 'Stopping...' : 'Stop Job'}</span>
          </button>
        )}
      </div>

      {/* Progress Bar */}
      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-xs text-slate-400">
          <span>
            Processed {job.stats.processedTargets} of {job.stats.totalTargets || '?'} targets
          </span>
          <span className="font-mono font-medium text-slate-200">{pct}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full transition-all duration-300 ${
              job.status === 'failed'
                ? 'bg-rose-500'
                : job.status === 'completed'
                  ? 'bg-emerald-500'
                  : 'bg-gradient-to-r from-indigo-500 to-cyan-400'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Summary Stats */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <div className="text-[11px] text-slate-400">Succeeded</div>
          <div className="mt-1 text-lg font-bold text-emerald-400">{job.stats.succeeded}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <div className="text-[11px] text-slate-400">Failed</div>
          <div className="mt-1 text-lg font-bold text-rose-400">{job.stats.failed}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <div className="flex items-center gap-1 text-[11px] text-slate-400">
            <Mail className="h-3 w-3" /> Emails
          </div>
          <div className="mt-1 text-lg font-bold text-cyan-400">{job.stats.emailsFound}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <div className="text-[11px] text-slate-400">Phones</div>
          <div className="mt-1 text-lg font-bold text-indigo-400">{job.stats.phonesFound}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <div className="flex items-center gap-1 text-[11px] text-slate-400">
            <Clock className="h-3 w-3" /> Avg Latency
          </div>
          <div className="mt-1 text-lg font-bold text-slate-100">
            {job.stats.avgResponseTimeMs}ms
          </div>
        </div>
      </div>

      {/* Live Logs & Errors Tabs */}
      <div className="mt-4">
        <div className="mb-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setView('logs')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ${
              view === 'logs'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            Live Logs ({job.logs.length})
          </button>
          <button
            type="button"
            onClick={() => setView('errors')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium ${
              view === 'errors'
                ? 'bg-rose-500/20 text-rose-200'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Errors ({job.errors.length})
          </button>
        </div>

        {view === 'logs' ? (
          <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-[11px]">
            {job.logs.length === 0 ? (
              <div className="text-slate-500">Waiting for logs...</div>
            ) : (
              job.logs.map((entry) => {
                const color =
                  entry.level === 'error'
                    ? 'text-rose-400'
                    : entry.level === 'warn'
                      ? 'text-amber-300'
                      : entry.level === 'success'
                        ? 'text-emerald-400'
                        : 'text-slate-300';
                return (
                  <div key={entry.id} className="leading-5">
                    <span className="text-slate-500">
                      [{new Date(entry.timestamp).toLocaleTimeString()}]
                    </span>{' '}
                    <span className={`uppercase ${color}`}>[{entry.level}]</span>{' '}
                    <span className="text-slate-200">{entry.message}</span>
                    {entry.url && (
                      <span className="text-cyan-400/80"> — {entry.url}</span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="max-h-56 space-y-2 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-3">
            {job.errors.length === 0 ? (
              <div className="text-xs text-slate-500">No errors encountered.</div>
            ) : (
              job.errors.map((err, idx) => (
                <div
                  key={`${err.url}-${idx}`}
                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-rose-200">{err.url}</span>
                    <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] uppercase text-rose-300">
                      {err.stage}
                      {err.statusCode ? ` • ${err.statusCode}` : ''}
                    </span>
                  </div>
                  <div className="mt-1 text-rose-300/90">{err.message}</div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </section>
  );
}
