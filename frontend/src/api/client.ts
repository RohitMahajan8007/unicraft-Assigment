import type {
  CompanyProfile,
  HealthResponse,
  ScheduledJob,
  ScrapeJob,
  ScrapeJobSummary,
  ScraperConfig,
  UrlValidationResult,
} from '../types/scraper';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

export function parseListText(text: string): string[] {
  return text
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    ...init,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getHealth: () => requestJson<HealthResponse>('/health'),

  validateUrls: (urls: string[], checkReachability = true) =>
    requestJson<{ results: UrlValidationResult[] }>('/validate-urls', {
      method: 'POST',
      body: JSON.stringify({ urls, checkReachability }),
    }),

  createJob: (payload: Partial<ScraperConfig> & { name?: string }) =>
    requestJson<{ job: ScrapeJob }>('/jobs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listJobs: () => requestJson<{ jobs: ScrapeJobSummary[] }>('/jobs'),

  getJob: (id: string) => requestJson<{ job: ScrapeJob }>(`/jobs/${encodeURIComponent(id)}`),

  cancelJob: (id: string) =>
    requestJson<{ message: string }>(`/jobs/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
    }),

  deleteJob: (id: string) =>
    requestJson<{ deleted: boolean }>(`/jobs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getJobStreamUrl: (id: string) => `${API_BASE}/jobs/${encodeURIComponent(id)}/stream`,

  getJobExportUrl: (id: string, format: 'csv' | 'json') =>
    `${API_BASE}/jobs/${encodeURIComponent(id)}/export?format=${format}`,

  listCompanies: (params?: { search?: string; industry?: string; tech?: string; jobId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.industry) qs.set('industry', params.industry);
    if (params?.tech) qs.set('tech', params.tech);
    if (params?.jobId) qs.set('jobId', params.jobId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<{ companies: CompanyProfile[]; total: number }>(`/companies${suffix}`);
  },

  getCompaniesExportUrl: (
    format: 'csv' | 'json',
    params?: { search?: string; industry?: string; tech?: string },
  ) => {
    const qs = new URLSearchParams({ format });
    if (params?.search) qs.set('search', params.search);
    if (params?.industry) qs.set('industry', params.industry);
    if (params?.tech) qs.set('tech', params.tech);
    return `${API_BASE}/companies/export?${qs.toString()}`;
  },

  listSchedules: () => requestJson<{ schedules: ScheduledJob[] }>('/schedules'),

  createSchedule: (payload: {
    name: string;
    cronExpression: string;
    config: Partial<ScraperConfig>;
    enabled?: boolean;
  }) =>
    requestJson<{ schedule: ScheduledJob }>('/schedules', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleSchedule: (id: string) =>
    requestJson<{ schedule: ScheduledJob }>(`/schedules/${encodeURIComponent(id)}/toggle`, {
      method: 'PATCH',
    }),

  triggerSchedule: (id: string) =>
    requestJson<{ job: ScrapeJob; schedule: ScheduledJob }>(
      `/schedules/${encodeURIComponent(id)}/trigger`,
      { method: 'POST' },
    ),

  deleteSchedule: (id: string) =>
    requestJson<{ deleted: boolean }>(`/schedules/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
};
