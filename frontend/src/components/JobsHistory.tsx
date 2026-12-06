import { Eye, Trash2 } from 'lucide-react';
import type { ScrapeJobSummary } from '../types/scraper';

interface JobsHistoryProps {
  jobs: ScrapeJobSummary[];
  onOpenJob: (id: string) => Promise<void>;
  onDeleteJob: (id: string) => Promise<void>;
}

export function JobsHistory({ jobs, onOpenJob, onDeleteJob }: JobsHistoryProps) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-xl">
      <h2 className="mb-1 text-base font-semibold text-white">
        Scraping Job History ({jobs.length})
      </h2>
      <p className="mb-4 text-xs text-slate-400">
        Inspect past scraping runs, review errors/logs, or export results
      </p>

      {jobs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 py-12 text-center text-xs text-slate-500">
          No scraping jobs recorded yet.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                <th className="px-3 py-2.5">Job Name</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Config</th>
                <th className="px-3 py-2.5">Results / Errors</th>
                <th className="px-3 py-2.5">Created</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {jobs.map((job) => (
                <tr key={job.id} className="hover:bg-slate-800/30">
                  <td className="px-3 py-3 font-medium text-white">{job.name}</td>
                  <td className="px-3 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] capitalize ${
                        job.status === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : job.status === 'failed'
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-indigo-500/15 text-indigo-300'
                      }`}
                    >
                      {job.status}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-slate-400">
                    Level {job.config.level} • {job.config.renderMode}
                  </td>
                  <td className="px-3 py-3">
                    <span className="text-emerald-400">{job.resultsCount} ok</span>{' '}
                    <span className="text-slate-500">/</span>{' '}
                    <span className="text-rose-400">{job.errorsCount} err</span>
                  </td>
                  <td className="px-3 py-3 text-slate-400">
                    {new Date(job.createdAt).toLocaleString()}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenJob(job.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-indigo-600 hover:text-white"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Inspect
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteJob(job.id)}
                        aria-label={`Delete ${job.name}`}
                        className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-rose-400 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
