import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { storage } from '../db/storage.js';
import { logger } from './logger.js';
import { RateLimiter } from './rateLimiter.js';
import { fetchPage } from './fetcher.js';
import {
  discoverUrlsFromQuery,
  discoverFromSeedUrls,
  discoverInternalPages,
} from './discovery.js';
import { extractCompanyProfile } from './extractors.js';
import { checkUrlReachability, normalizeAndValidateUrl } from './urlUtils.js';
import { companiesToCsv, companiesToJson } from './exporter.js';

export const jobEvents = new EventEmitter();
const cancelledJobIds = new Set();

export function normalizeScraperConfig(raw = {}) {
  const inputType = raw.inputType === 'query' ? 'query' : 'urls';
  const level = [1, 2, 3].includes(Number(raw.level)) ? Number(raw.level) : 3;
  const renderMode = ['static', 'dynamic', 'auto'].includes(raw.renderMode)
    ? raw.renderMode
    : 'auto';

  const seedUrls = Array.isArray(raw.seedUrls)
    ? raw.seedUrls.map((u) => String(u).trim()).filter(Boolean)
    : typeof raw.seedUrls === 'string'
      ? raw.seedUrls
          .split(/[\n,]+/)
          .map((u) => u.trim())
          .filter(Boolean)
      : [];

  const proxies = Array.isArray(raw.proxies)
    ? raw.proxies.map((p) => String(p).trim()).filter(Boolean)
    : typeof raw.proxies === 'string'
      ? raw.proxies
          .split(/[\n,]+/)
          .map((p) => p.trim())
          .filter(Boolean)
      : [];

  return {
    inputType,
    query: typeof raw.query === 'string' ? raw.query.trim() : '',
    seedUrls,
    level,
    renderMode,
    maxCompanies: Math.min(50, Math.max(1, Number(raw.maxCompanies) || 10)),
    maxInternalPages: Math.min(10, Math.max(0, Number(raw.maxInternalPages ?? 3))),
    maxPaginationPages: Math.min(5, Math.max(1, Number(raw.maxPaginationPages ?? 2))),
    delayMs: Math.min(10000, Math.max(0, Number(raw.delayMs ?? 600))),
    concurrency: Math.min(5, Math.max(1, Number(raw.concurrency ?? 2))),
    timeoutMs: Math.min(45000, Math.max(3000, Number(raw.timeoutMs ?? 15000))),
    proxies,
    enableEnrichment: raw.enableEnrichment !== false,
    customRules: Array.isArray(raw.customRules) ? raw.customRules : [],
  };
}

function appendJobLog(job, level, message, url) {
  const entry = logger.log(job.id, level, message, url);
  job.logs.push(entry);
  if (job.logs.length > 300) {
    job.logs = job.logs.slice(-300);
  }
  jobEvents.emit(`job:${job.id}:log`, entry);
  return entry;
}

function emitJobUpdate(job) {
  jobEvents.emit(`job:${job.id}:update`, {
    id: job.id,
    status: job.status,
    stats: job.stats,
    resultsCount: job.results.length,
    errorsCount: job.errors.length,
    completedAt: job.completedAt,
  });
}

async function runWithConcurrency(items, concurrency, worker) {
  let index = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index];
      index += 1;
      await worker(current);
    }
  });
  await Promise.all(workers);
}

/**
 * Core job execution pipeline: discovery -> fetch -> internal crawl -> Level 1-3 extraction -> persistence.
 */
export async function executeScrapeJob(job) {
  const config = job.config;
  const rateLimiter = new RateLimiter(config.delayMs, config.proxies);
  let totalResponseMs = 0;

  job.status = 'running';
  job.startedAt = new Date().toISOString();
  appendJobLog(
    job,
    'info',
    `Starting scrape job (${config.inputType === 'query' ? `query: "${config.query}"` : `${config.seedUrls.length} seed URLs`}, Level ${config.level}, mode: ${config.renderMode})`,
  );
  await storage.saveJob(job);
  emitJobUpdate(job);

  try {
    let targetUrls = [];

    if (config.inputType === 'query') {
      const discovered = await discoverUrlsFromQuery(config.query, {
        maxCompanies: config.maxCompanies,
        maxPaginationPages: config.maxPaginationPages,
        rateLimiter,
        timeoutMs: config.timeoutMs,
        onLog: (lvl, msg, url) => appendJobLog(job, lvl, msg, url),
      });
      targetUrls = discovered.urls;
      for (const warn of discovered.warnings) {
        appendJobLog(job, 'warn', warn);
      }
      if (targetUrls.length === 0) {
        const err = {
          url: config.query,
          stage: 'discovery',
          message:
            'No company websites were discovered for this search query. Try broadening the query, adding SERPAPI_KEY, or providing seed URLs directly.',
          timestamp: new Date().toISOString(),
        };
        job.errors.push(err);
        appendJobLog(job, 'warn', err.message);
      }
    } else {
      const discovered = await discoverFromSeedUrls(config.seedUrls, {
        maxCompanies: config.maxCompanies,
        maxPaginationPages: config.maxPaginationPages,
        rateLimiter,
        timeoutMs: config.timeoutMs,
        renderMode: config.renderMode,
        onLog: (lvl, msg, url) => appendJobLog(job, lvl, msg, url),
      });
      targetUrls = discovered.urls;
      for (const err of discovered.errors) {
        job.errors.push(err);
        job.stats.failed += 1;
        appendJobLog(job, 'error', `${err.stage} error: ${err.message}`, err.url);
      }
    }

    job.stats.totalTargets = targetUrls.length + job.errors.filter((e) => e.stage === 'validation').length;
    appendJobLog(job, 'info', `Queued ${targetUrls.length} target website(s) for extraction.`);
    await storage.saveJob(job);
    emitJobUpdate(job);

    await runWithConcurrency(targetUrls, config.concurrency, async (targetUrl) => {
      if (cancelledJobIds.has(job.id)) return;

      try {
        appendJobLog(job, 'info', `Fetching homepage`, targetUrl);
        const homepage = await fetchPage(targetUrl, {
          renderMode: config.renderMode,
          rateLimiter,
          timeoutMs: config.timeoutMs,
        });

        if (homepage.statusCode >= 400) {
          throw Object.assign(new Error(`HTTP status ${homepage.statusCode}`), {
            statusCode: homepage.statusCode,
          });
        }

        const pages = [homepage];

        if (config.maxInternalPages > 0 && !cancelledJobIds.has(job.id)) {
          const internalUrls = await discoverInternalPages(homepage.url, homepage.html, {
            maxInternalPages: config.maxInternalPages,
            rateLimiter,
            timeoutMs: config.timeoutMs,
          });

          if (internalUrls.length > 0) {
            appendJobLog(
              job,
              'info',
              `Discovered ${internalUrls.length} relevant internal page(s)`,
              homepage.url,
            );
          }

          for (const intUrl of internalUrls) {
            if (cancelledJobIds.has(job.id)) break;
            try {
              const subPage = await fetchPage(intUrl, {
                renderMode: config.renderMode === 'dynamic' ? 'dynamic' : 'static',
                rateLimiter,
                timeoutMs: Math.min(10000, config.timeoutMs),
              });
              if (subPage.statusCode >= 200 && subPage.statusCode < 400) {
                pages.push(subPage);
              }
            } catch (subErr) {
              appendJobLog(
                job,
                'warn',
                `Skipped internal page (${subErr.message})`,
                intUrl,
              );
            }
          }
        }

        const profile = await extractCompanyProfile(pages, config);
        job.results.push(profile);
        job.stats.succeeded += 1;
        job.stats.processedTargets += 1;
        job.stats.emailsFound += profile.contactInfo.emails.length;
        job.stats.phonesFound += profile.contactInfo.phones.length;
        totalResponseMs += profile.metadata.responseTimeMs;
        job.stats.avgResponseTimeMs = Math.round(totalResponseMs / job.stats.succeeded);

        appendJobLog(
          job,
          'success',
          `Extracted "${profile.companyName}" (${profile.contactInfo.emails.length} emails, ${profile.contactInfo.phones.length} phones, ${profile.metadata.pagesCrawled.length} page(s))`,
          profile.websiteUrl,
        );
      } catch (err) {
        job.stats.failed += 1;
        job.stats.processedTargets += 1;
        const errItem = {
          url: targetUrl,
          stage: 'fetch',
          message: err instanceof Error ? err.message : 'Failed to process target',
          statusCode: err?.statusCode,
          timestamp: new Date().toISOString(),
        };
        job.errors.push(errItem);
        appendJobLog(job, 'error', `Failed: ${errItem.message}`, targetUrl);
      }

      await storage.saveJob(job);
      emitJobUpdate(job);
    });

    if (cancelledJobIds.has(job.id)) {
      job.status = 'cancelled';
      cancelledJobIds.delete(job.id);
      appendJobLog(job, 'warn', 'Job cancelled by user.');
    } else {
      job.status = 'completed';
      appendJobLog(
        job,
        'success',
        `Job completed: ${job.stats.succeeded} succeeded, ${job.stats.failed} failed.`,
      );
    }

    job.completedAt = new Date().toISOString();
    await storage.saveCompanies(job.id, job.results);
    await storage.saveJob(job);
    emitJobUpdate(job);
    return job;
  } catch (err) {
    job.status = 'failed';
    job.completedAt = new Date().toISOString();
    const message = err instanceof Error ? err.message : 'Unexpected job failure';
    job.errors.push({
      url: config.query || 'job',
      stage: 'discovery',
      message,
      timestamp: new Date().toISOString(),
    });
    appendJobLog(job, 'error', `Job failed: ${message}`);
    await storage.saveJob(job);
    emitJobUpdate(job);
    return job;
  }
}

export async function startScrapeJob(rawConfig, options = {}) {
  const config = normalizeScraperConfig(rawConfig);
  const name =
    options.name?.trim() ||
    (config.inputType === 'query'
      ? `Query: ${config.query}`
      : `Seeds (${config.seedUrls.length} URLs)`);

  const job = {
    id: crypto.randomUUID(),
    name,
    status: 'pending',
    config,
    createdAt: new Date().toISOString(),
    stats: {
      totalTargets: config.inputType === 'urls' ? config.seedUrls.length : 0,
      processedTargets: 0,
      succeeded: 0,
      failed: 0,
      emailsFound: 0,
      phonesFound: 0,
      avgResponseTimeMs: 0,
    },
    results: [],
    errors: [],
    logs: [],
    scheduleId: options.scheduleId,
  };

  await storage.saveJob(job);

  if (options.wait) {
    return executeScrapeJob(job);
  }

  // Launch asynchronously in background so API returns immediately and streams progress via SSE
  setImmediate(() => {
    executeScrapeJob(job).catch((err) => {
      console.error(`[Job ${job.id}] Unhandled runner error:`, err);
    });
  });

  return job;
}

// --- Express HTTP Handlers ---

export async function validateUrlsHandler(req, res) {
  const { urls, checkReachability = true, timeoutMs = 8000 } = req.body || {};
  const list = Array.isArray(urls)
    ? urls
    : typeof urls === 'string'
      ? urls
          .split(/[\n,]+/)
          .map((u) => u.trim())
          .filter(Boolean)
      : [];

  if (list.length === 0) {
    return res.status(400).json({ error: 'Provide at least one URL to validate.' });
  }

  const bounded = list.slice(0, 25);
  const results = await Promise.all(
    bounded.map((raw) =>
      checkReachability
        ? checkUrlReachability(raw, Math.min(12000, Number(timeoutMs) || 8000))
        : Promise.resolve({
            raw,
            ...normalizeAndValidateUrl(raw),
            validFormat: normalizeAndValidateUrl(raw).valid,
            reachable: false,
          }),
    ),
  );

  return res.json({ results });
}

export async function createJobHandler(req, res) {
  const config = normalizeScraperConfig(req.body || {});
  if (config.inputType === 'query' && !config.query) {
    return res.status(400).json({ error: 'Search query is required when inputType is "query".' });
  }
  if (config.inputType === 'urls' && config.seedUrls.length === 0) {
    return res.status(400).json({ error: 'At least one seed URL is required when inputType is "urls".' });
  }

  const job = await startScrapeJob(config, { name: req.body?.name });
  return res.status(201).json({ job });
}

export async function listJobsHandler(_req, res) {
  const jobs = await storage.listJobs();
  const summaries = jobs.map((j) => ({
    id: j.id,
    name: j.name,
    status: j.status,
    config: j.config,
    createdAt: j.createdAt,
    startedAt: j.startedAt,
    completedAt: j.completedAt,
    stats: j.stats,
    resultsCount: j.results?.length ?? 0,
    errorsCount: j.errors?.length ?? 0,
    scheduleId: j.scheduleId,
  }));
  return res.json({ jobs: summaries });
}

export async function getJobHandler(req, res) {
  const job = await storage.getJob(req.params.id);
  if (!job) {
    return res.status(404).json({ error: 'Job not found' });
  }
  return res.json({ job });
}

export async function cancelJobHandler(req, res) {
  const job = await storage.getJob(req.params.id);
  if (!job) {
    return res.status(404).json({ error: 'Job not found' });
  }
  if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
    return res.json({ job, message: `Job is already ${job.status}` });
  }
  cancelledJobIds.add(job.id);
  return res.json({ message: 'Cancellation requested', jobId: job.id });
}

export async function deleteJobHandler(req, res) {
  cancelledJobIds.add(req.params.id);
  const deleted = await storage.deleteJob(req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Job not found' });
  }
  return res.json({ deleted: true });
}

export async function streamJobHandler(req, res) {
  const job = await storage.getJob(req.params.id);
  if (!job) {
    return res.status(404).json({ error: 'Job not found' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event, payload) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  sendEvent('snapshot', {
    id: job.id,
    status: job.status,
    stats: job.stats,
    logs: (job.logs || []).slice(-50),
  });

  if (['completed', 'failed', 'cancelled'].includes(job.status)) {
    sendEvent('done', { status: job.status, stats: job.stats });
    return res.end();
  }

  const onLog = (entry) => sendEvent('log', entry);
  const onUpdate = (payload) => {
    sendEvent('update', payload);
    if (['completed', 'failed', 'cancelled'].includes(payload.status)) {
      cleanup();
      sendEvent('done', payload);
      res.end();
    }
  };

  const cleanup = () => {
    jobEvents.off(`job:${job.id}:log`, onLog);
    jobEvents.off(`job:${job.id}:update`, onUpdate);
  };

  jobEvents.on(`job:${job.id}:log`, onLog);
  jobEvents.on(`job:${job.id}:update`, onUpdate);
  req.on('close', cleanup);
}

export async function exportJobHandler(req, res) {
  const job = await storage.getJob(req.params.id);
  if (!job) {
    return res.status(404).json({ error: 'Job not found' });
  }

  const format = String(req.query.format || 'json').toLowerCase();
  const safeName = job.id.slice(0, 8);

  if (format === 'csv') {
    const csv = companiesToCsv(job.results || []);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="companies-${safeName}.csv"`,
    );
    return res.send(csv);
  }

  const json = companiesToJson(job.results || []);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="companies-${safeName}.json"`,
  );
  return res.send(json);
}

export async function listCompaniesHandler(req, res) {
  const companies = await storage.listCompanies({
    search: req.query.search,
    industry: req.query.industry,
    tech: req.query.tech,
    jobId: req.query.jobId,
  });
  return res.json({ companies, total: companies.length });
}

export async function exportCompaniesHandler(req, res) {
  const companies = await storage.listCompanies({
    search: req.query.search,
    industry: req.query.industry,
    tech: req.query.tech,
    jobId: req.query.jobId,
  });
  const format = String(req.query.format || 'json').toLowerCase();

  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="companies-export.csv"');
    return res.send(companiesToCsv(companies));
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="companies-export.json"');
  return res.send(companiesToJson(companies));
}

export function getRecentLogsHandler(req, res) {
  const limit = Math.min(500, Math.max(10, Number(req.query.limit) || 100));
  return res.json({ logs: logger.readRecentLogs(limit) });
}
