import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Globe,
  Layers,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  CustomRule,
  ExtractionLevel,
  RenderMode,
  ScraperConfig,
  UrlValidationResult,
} from '../types/scraper';

interface JobFormProps {
  onStartJob: (config: Partial<ScraperConfig> & { name?: string }) => Promise<void>;
  isSubmitting: boolean;
}

const PRESET_SEED_URLS = [
  'https://vercel.com',
  'https://supabase.com',
  'https://linear.app',
].join('\n');

export function JobForm({ onStartJob, isSubmitting }: JobFormProps) {
  const [jobName, setJobName] = useState('');
  const [inputType, setInputType] = useState<'urls' | 'query'>('urls');
  const [query, setQuery] = useState('cloud computing startups in Europe');
  const [seedUrlsText, setSeedUrlsText] = useState(PRESET_SEED_URLS);
  const [level, setLevel] = useState<ExtractionLevel>(3);
  const [renderMode, setRenderMode] = useState<RenderMode>('auto');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [maxCompanies, setMaxCompanies] = useState(10);
  const [maxInternalPages, setMaxInternalPages] = useState(3);
  const [maxPaginationPages, setMaxPaginationPages] = useState(2);
  const [delayMs, setDelayMs] = useState(600);
  const [concurrency, setConcurrency] = useState(2);
  const [timeoutMs, setTimeoutMs] = useState(15000);
  const [proxiesText, setProxiesText] = useState('');
  const [enableEnrichment, setEnableEnrichment] = useState(true);
  const [customRules, setCustomRules] = useState<CustomRule[]>([]);

  const [validating, setValidating] = useState(false);
  const [validationResults, setValidationResults] = useState<UrlValidationResult[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const parseSeedUrls = () =>
    seedUrlsText
      .split(/[\n,]+/)
      .map((u) => u.trim())
      .filter(Boolean);

  const handleValidateUrls = async () => {
    const urls = parseSeedUrls();
    if (urls.length === 0) {
      setFormError('Enter at least one seed URL before validating.');
      return;
    }
    setFormError(null);
    setValidating(true);
    try {
      const res = await api.validateUrls(urls, true);
      setValidationResults(res.results);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Validation request failed');
    } finally {
      setValidating(false);
    }
  };

  const handleAddRule = () => {
    setCustomRules((prev) => [
      ...prev,
      { name: '', type: 'css', pattern: '', attribute: 'text', multiple: false },
    ]);
  };

  const handleUpdateRule = (idx: number, patch: Partial<CustomRule>) => {
    setCustomRules((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const handleRemoveRule = (idx: number) => {
    setCustomRules((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const seedUrls = parseSeedUrls();
    if (inputType === 'query' && !query.trim()) {
      setFormError('Please enter a search query.');
      return;
    }
    if (inputType === 'urls' && seedUrls.length === 0) {
      setFormError('Please enter at least one seed URL.');
      return;
    }

    const cleanRules = customRules.filter((r) => r.name.trim() && r.pattern.trim());
    const proxies = proxiesText
      .split(/[\n,]+/)
      .map((p) => p.trim())
      .filter(Boolean);

    try {
      await onStartJob({
        name: jobName.trim() || undefined,
        inputType,
        query: inputType === 'query' ? query.trim() : undefined,
        seedUrls: inputType === 'urls' ? seedUrls : undefined,
        level,
        renderMode,
        maxCompanies,
        maxInternalPages,
        maxPaginationPages,
        delayMs,
        concurrency,
        timeoutMs,
        proxies,
        enableEnrichment,
        customRules: cleanRules,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to start job');
    }
  };

  const levelDescriptions: Record<ExtractionLevel, { title: string; desc: string }> = {
    1: {
      title: 'Level 1 — Basic',
      desc: 'Company Name, Website URL, Emails, Phones & Contact Page',
    },
    2: {
      title: 'Level 2 — Medium',
      desc: '+ Socials, Physical Address, Tagline, Founded Year, Products & Industry',
    },
    3: {
      title: 'Level 3 — Advanced',
      desc: '+ Tech Stack, Current Projects, Competitors, Positioning & GitHub Enrichment',
    },
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-xl"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">New Scraping Job</h2>
          <p className="text-xs text-slate-400">
            Discover companies from a search query or extract intelligence from seed URLs
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-1">
          <button
            type="button"
            onClick={() => setInputType('urls')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              inputType === 'urls'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Seed URLs
          </button>
          <button
            type="button"
            onClick={() => setInputType('query')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              inputType === 'query'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            Search Query
          </button>
        </div>
      </div>

      {formError && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{formError}</span>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <label className="mb-1.5 block text-xs font-medium text-slate-300">
            Job Name (Optional)
          </label>
          <input
            type="text"
            value={jobName}
            onChange={(e) => setJobName(e.target.value)}
            placeholder="e.g., European Cloud Startups Q4 Lead List"
            className="w-full rounded-xl border border-slate-700/80 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        {inputType === 'query' ? (
          <div className="md:col-span-2">
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Search Query
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder='e.g., "cloud computing startups in Europe"'
                className="w-full rounded-xl border border-slate-700/80 bg-slate-950 py-2 pr-3.5 pl-10 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Discovers non-aggregator company domains via DuckDuckGo/Bing (or SerpAPI if configured).
            </p>
          </div>
        ) : (
          <div className="md:col-span-2">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-slate-300">
                Seed URLs (one per line or comma-separated)
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSeedUrlsText(PRESET_SEED_URLS)}
                  className="text-[11px] text-indigo-400 hover:text-indigo-300"
                >
                  Load sample URLs
                </button>
                <button
                  type="button"
                  onClick={handleValidateUrls}
                  disabled={validating}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" />
                  {validating ? 'Checking...' : 'Validate & Check Reachability'}
                </button>
              </div>
            </div>
            <textarea
              rows={4}
              value={seedUrlsText}
              onChange={(e) => {
                setSeedUrlsText(e.target.value);
                if (validationResults.length > 0) setValidationResults([]);
              }}
              placeholder="https://vercel.com&#10;https://supabase.com"
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />

            {validationResults.length > 0 && (
              <div className="mt-2.5 space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/90 p-3">
                <div className="text-[11px] font-medium text-slate-400">
                  URL Reachability Report
                </div>
                {validationResults.map((v, i) => (
                  <div
                    key={`${v.raw}-${i}`}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      {v.validFormat && v.reachable ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 text-rose-400" />
                      )}
                      <span className="font-mono text-slate-200">{v.raw}</span>
                    </div>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] ${
                        v.validFormat && v.reachable
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {v.validFormat && v.reachable
                        ? `HTTP ${v.statusCode} • ${v.latencyMs}ms`
                        : v.error || 'Unreachable'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="md:col-span-2">
          <label className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <Layers className="h-3.5 w-3.5 text-indigo-400" />
            Data Extraction Level
          </label>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {([1, 2, 3] as ExtractionLevel[]).map((lvl) => {
              const info = levelDescriptions[lvl];
              const selected = level === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevel(lvl)}
                  className={`rounded-xl border p-3 text-left transition ${
                    selected
                      ? 'border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500/50'
                      : 'border-slate-800 bg-slate-950/80 hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-semibold text-white">{info.title}</div>
                  <div className="mt-1 text-[11px] leading-relaxed text-slate-400">
                    {info.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Advanced & Optional Enhancements Toggle */}
      <div className="mt-4 border-t border-slate-800 pt-3">
        <button
          type="button"
          onClick={() => setShowAdvanced((s) => !s)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white"
        >
          {showAdvanced ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
          <span>
            Advanced Crawler, Headless Browser, Rate Limit, Proxy &amp; Custom Selectors
          </span>
        </button>

        {showAdvanced && (
          <div className="mt-4 space-y-4 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Render Mode
                </label>
                <select
                  value={renderMode}
                  onChange={(e) => setRenderMode(e.target.value as RenderMode)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="auto">Auto (Static + Playwright SPA Fallback)</option>
                  <option value="static">Static Only (Fast Fetch)</option>
                  <option value="dynamic">Dynamic Only (Headless Browser)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Max Companies
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={maxCompanies}
                  onChange={(e) => setMaxCompanies(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Internal Pages / Company
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={maxInternalPages}
                  onChange={(e) => setMaxInternalPages(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Pagination Depth
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={maxPaginationPages}
                  onChange={(e) => setMaxPaginationPages(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Rate Limit Delay (ms)
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  step={100}
                  value={delayMs}
                  onChange={(e) => setDelayMs(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Concurrency / Timeout (ms)
                </label>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={concurrency}
                    onChange={(e) => setConcurrency(Number(e.target.value))}
                    className="w-1/3 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                  />
                  <input
                    type="number"
                    min={3000}
                    max={45000}
                    step={1000}
                    value={timeoutMs}
                    onChange={(e) => setTimeoutMs(Number(e.target.value))}
                    className="w-2/3 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">
                  Proxy Rotation URLs (Optional, one per line)
                </label>
                <textarea
                  rows={2}
                  value={proxiesText}
                  onChange={(e) => setProxiesText(e.target.value)}
                  placeholder="http://user:pass@proxy-host:8080"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-white placeholder-slate-500"
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2.5">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-white">
                    <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                    GitHub Org API Enrichment
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Augment Level 3 data with public repos &amp; followers
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={enableEnrichment}
                  onChange={(e) => setEnableEnrichment(e.target.checked)}
                  className="h-4 w-4 accent-indigo-500"
                />
              </div>
            </div>

            {/* Custom CSS / XPath / Regex Extraction Rules */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  Custom Extraction Rules (CSS / XPath / Regex)
                </span>
                <button
                  type="button"
                  onClick={handleAddRule}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                >
                  <Plus className="h-3 w-3" /> Add Rule
                </button>
              </div>
              {customRules.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  No custom rules configured. Add CSS selectors, XPath expressions, or Regex patterns to extract bespoke fields.
                </p>
              ) : (
                <div className="space-y-2">
                  {customRules.map((rule, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 p-2"
                    >
                      <input
                        type="text"
                        placeholder="Field name"
                        value={rule.name}
                        onChange={(e) => handleUpdateRule(idx, { name: e.target.value })}
                        className="col-span-3 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                      />
                      <select
                        value={rule.type}
                        onChange={(e) =>
                          handleUpdateRule(idx, {
                            type: e.target.value as CustomRule['type'],
                          })
                        }
                        className="col-span-2 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
                      >
                        <option value="css">CSS</option>
                        <option value="xpath">XPath</option>
                        <option value="regex">Regex</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Pattern (e.g., h1 or //meta/@content)"
                        value={rule.pattern}
                        onChange={(e) => handleUpdateRule(idx, { pattern: e.target.value })}
                        className="col-span-4 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-white"
                      />
                      <input
                        type="text"
                        placeholder="Attr (text)"
                        value={rule.attribute || ''}
                        disabled={rule.type !== 'css'}
                        onChange={(e) => handleUpdateRule(idx, { attribute: e.target.value })}
                        className="col-span-2 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white disabled:opacity-40"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveRule(idx)}
                        aria-label="Remove rule"
                        className="col-span-1 flex justify-center text-rose-400 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="mt-5 flex justify-end">
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:from-indigo-500 hover:to-cyan-500 disabled:opacity-50"
        >
          <Play className="h-4 w-4" />
          <span>{isSubmitting ? 'Starting Job...' : 'Start Scraping Job'}</span>
        </button>
      </div>
    </form>
  );
}
