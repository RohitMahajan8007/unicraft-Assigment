export type ExtractionLevel = 1 | 2 | 3;
export type RenderMode = 'static' | 'dynamic' | 'auto';
export type JobStatus = 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface CustomRule {
  name: string;
  type: 'css' | 'xpath' | 'regex';
  pattern: string;
  attribute?: string;
  multiple?: boolean;
}

export interface ScraperConfig {
  inputType: 'query' | 'urls';
  query?: string;
  seedUrls?: string[];
  level: ExtractionLevel;
  renderMode: RenderMode;
  maxCompanies: number;
  maxInternalPages: number;
  maxPaginationPages: number;
  delayMs: number;
  concurrency: number;
  timeoutMs: number;
  proxies?: string[];
  enableEnrichment: boolean;
  customRules?: CustomRule[];
}

export interface TechStackItem {
  name: string;
  category: string;
  confidence: 'high' | 'medium';
  evidence: string;
}

export interface CompanyProfile {
  id: string;
  jobId?: string;
  companyName: string;
  websiteUrl: string;
  domain: string;
  contactInfo: {
    emails: string[];
    phones: string[];
    contactPageUrl?: string;
  };
  extendedContact?: {
    socialLinks: {
      linkedin?: string;
      twitter?: string;
      github?: string;
      facebook?: string;
      instagram?: string;
      youtube?: string;
    };
    addresses: string[];
    locations: string[];
  };
  overview?: {
    tagline?: string;
    description?: string;
    foundedYear?: number;
    operationalStatus: 'active' | 'unreachable' | 'error';
    httpStatus?: number;
  };
  leadGen?: {
    productsOrServices: string[];
    industry?: string;
    industries: string[];
  };
  technical?: {
    techStack: TechStackItem[];
    currentProjects: string[];
    focusAreas: string[];
  };
  competitive?: {
    competitors: string[];
    marketPositioning: {
      segment: string;
      signals: string[];
    };
  };
  enrichment?: {
    githubOrg?: {
      login: string;
      name?: string;
      description?: string;
      publicRepos?: number;
      followers?: number;
      location?: string;
      url: string;
    };
  };
  customFields?: Record<string, string | string[] | null>;
  metadata: {
    scrapedAt: string;
    renderMethod: 'static' | 'dynamic';
    pagesCrawled: string[];
    responseTimeMs: number;
    extractionLevel: ExtractionLevel;
    warnings: string[];
  };
}

export interface ScrapeErrorItem {
  url: string;
  stage: 'validation' | 'discovery' | 'fetch' | 'extraction';
  message: string;
  statusCode?: number;
  timestamp: string;
}

export interface JobLogEntry {
  id: string;
  jobId: string;
  level: 'info' | 'warn' | 'error' | 'success';
  message: string;
  url?: string;
  timestamp: string;
}

export interface JobStats {
  totalTargets: number;
  processedTargets: number;
  succeeded: number;
  failed: number;
  emailsFound: number;
  phonesFound: number;
  avgResponseTimeMs: number;
}

export interface ScrapeJob {
  id: string;
  name: string;
  status: JobStatus;
  config: ScraperConfig;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  stats: JobStats;
  results: CompanyProfile[];
  errors: ScrapeErrorItem[];
  logs: JobLogEntry[];
  scheduleId?: string;
}

export interface ScrapeJobSummary {
  id: string;
  name: string;
  status: JobStatus;
  config: ScraperConfig;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  stats: JobStats;
  resultsCount: number;
  errorsCount: number;
  scheduleId?: string;
}

export interface ScheduledJob {
  id: string;
  name: string;
  cronExpression: string;
  enabled: boolean;
  config: ScraperConfig;
  createdAt: string;
  lastRunAt?: string;
  lastJobId?: string;
}

export interface UrlValidationResult {
  raw: string;
  normalizedUrl: string | null;
  validFormat: boolean;
  reachable: boolean;
  statusCode?: number;
  error?: string;
  latencyMs?: number;
}

export interface HealthResponse {
  status: string;
  service: string;
  dbMode: 'mongodb' | 'local-json';
  timestamp: string;
}
