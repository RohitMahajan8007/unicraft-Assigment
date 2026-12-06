import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api/client';
import { Header, type ActiveTab } from './components/Header';
import { JobForm } from './components/JobForm';
import { JobMonitor } from './components/JobMonitor';
import { ResultsTable } from './components/ResultsTable';
import { CompanyModal } from './components/CompanyModal';
import { SchedulerPanel } from './components/SchedulerPanel';
import { JobsHistory } from './components/JobsHistory';
import type {
  CompanyProfile,
  HealthResponse,
  JobLogEntry,
  ScheduledJob,
  ScrapeJob,
  ScrapeJobSummary,
  ScraperConfig,
} from './types/scraper';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('workspace');
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);

  const [activeJob, setActiveJob] = useState<ScrapeJob | null>(null);
  const [jobs, setJobs] = useState<ScrapeJobSummary[]>([]);
  const [companies, setCompanies] = useState<CompanyProfile[]>([]);
  const [schedules, setSchedules] = useState<ScheduledJob[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<CompanyProfile | null>(null);
  const [submittingJob, setSubmittingJob] = useState(false);

  const streamRef = useRef<EventSource | null>(null);

  const refreshLists = useCallback(async () => {
    try {
      const [jobsRes, companiesRes, schedRes] = await Promise.all([
        api.listJobs(),
        api.listCompanies(),
        api.listSchedules(),
      ]);
      setJobs(jobsRes.jobs);
      setCompanies(companiesRes.companies);
      setSchedules(schedRes.schedules);
    } catch {
      // Keep existing UI state if refresh transiently fails
    }
  }, []);

  useEffect(() => {
    api
      .getHealth()
      .then((res) => {
        setHealth(res);
        setHealthError(false);
      })
      .catch(() => setHealthError(true));

    refreshLists();
  }, [refreshLists]);

  const attachJobStream = useCallback(
    (jobId: string) => {
      if (streamRef.current) {
        streamRef.current.close();
        streamRef.current = null;
      }

      if (typeof EventSource === 'undefined') return;

      const es = new EventSource(api.getJobStreamUrl(jobId));
      streamRef.current = es;

      es.addEventListener('log', (evt) => {
        try {
          const entry = JSON.parse((evt as MessageEvent).data) as JobLogEntry;
          setActiveJob((prev) =>
            prev && prev.id === jobId
              ? { ...prev, logs: [...prev.logs.slice(-299), entry] }
              : prev,
          );
        } catch {
          // Ignore malformed SSE payload
        }
      });

      es.addEventListener('update', async (evt) => {
        try {
          const payload = JSON.parse((evt as MessageEvent).data);
          setActiveJob((prev) =>
            prev && prev.id === jobId
              ? {
                  ...prev,
                  status: payload.status,
                  stats: payload.stats,
                  completedAt: payload.completedAt,
                }
              : prev,
          );
          // Fetch full results incrementally so the ResultsTable updates live
          const full = await api.getJob(jobId);
          setActiveJob(full.job);
        } catch {
          // Ignore transient polling error
        }
      });

      es.addEventListener('done', async () => {
        es.close();
        streamRef.current = null;
        try {
          const full = await api.getJob(jobId);
          setActiveJob(full.job);
        } finally {
          refreshLists();
        }
      });

      es.onerror = () => {
        es.close();
        streamRef.current = null;
      };
    },
    [refreshLists],
  );

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.close();
      }
    };
  }, []);

  const handleStartJob = async (config: Partial<ScraperConfig> & { name?: string }) => {
    setSubmittingJob(true);
    try {
      const res = await api.createJob(config);
      setActiveJob(res.job);
      attachJobStream(res.job.id);
      refreshLists();
    } finally {
      setSubmittingJob(false);
    }
  };

  const handleCancelJob = async (id: string) => {
    await api.cancelJob(id);
    const full = await api.getJob(id);
    setActiveJob(full.job);
    refreshLists();
  };

  const handleOpenJob = async (id: string) => {
    const full = await api.getJob(id);
    setActiveJob(full.job);
    setActiveTab('workspace');
    if (full.job.status === 'running' || full.job.status === 'pending') {
      attachJobStream(full.job.id);
    }
  };

  const handleDeleteJob = async (id: string) => {
    await api.deleteJob(id);
    if (activeJob?.id === id) setActiveJob(null);
    refreshLists();
  };

  const handleCreateSchedule = async (payload: {
    name: string;
    cronExpression: string;
    config: Partial<ScraperConfig>;
  }) => {
    await api.createSchedule(payload);
    refreshLists();
  };

  const handleToggleSchedule = async (id: string) => {
    await api.toggleSchedule(id);
    refreshLists();
  };

  const handleTriggerSchedule = async (id: string) => {
    const res = await api.triggerSchedule(id);
    setActiveJob(res.job);
    setActiveTab('workspace');
    attachJobStream(res.job.id);
    refreshLists();
  };

  const handleDeleteSchedule = async (id: string) => {
    await api.deleteSchedule(id);
    refreshLists();
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        health={health}
        healthError={healthError}
      />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {activeTab === 'workspace' && (
          <>
            <JobForm onStartJob={handleStartJob} isSubmitting={submittingJob} />
            {activeJob && (
              <>
                <JobMonitor job={activeJob} onCancel={handleCancelJob} />
                <ResultsTable
                  companies={activeJob.results}
                  title={`Job Results — ${activeJob.name}`}
                  csvExportUrl={api.getJobExportUrl(activeJob.id, 'csv')}
                  jsonExportUrl={api.getJobExportUrl(activeJob.id, 'json')}
                  onSelectCompany={setSelectedCompany}
                />
              </>
            )}
          </>
        )}

        {activeTab === 'directory' && (
          <ResultsTable
            companies={companies}
            title="All Discovered Companies"
            csvExportUrl={api.getCompaniesExportUrl('csv')}
            jsonExportUrl={api.getCompaniesExportUrl('json')}
            onSelectCompany={setSelectedCompany}
          />
        )}

        {activeTab === 'scheduler' && (
          <SchedulerPanel
            schedules={schedules}
            onCreateSchedule={handleCreateSchedule}
            onToggleSchedule={handleToggleSchedule}
            onTriggerSchedule={handleTriggerSchedule}
            onDeleteSchedule={handleDeleteSchedule}
          />
        )}

        {activeTab === 'history' && (
          <JobsHistory
            jobs={jobs}
            onOpenJob={handleOpenJob}
            onDeleteJob={handleDeleteJob}
          />
        )}
      </main>

      <CompanyModal
        company={selectedCompany}
        onClose={() => setSelectedCompany(null)}
      />
    </div>
  );
}

export default App;
