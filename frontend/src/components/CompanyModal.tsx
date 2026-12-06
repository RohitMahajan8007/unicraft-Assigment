import { useState } from 'react';
import {
  Building2,
  Cpu,
  ExternalLink,
  FileCode2,
  Globe,
  Info,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import type { CompanyProfile } from '../types/scraper';

interface CompanyModalProps {
  company: CompanyProfile | null;
  onClose: () => void;
}

export function CompanyModal({ company, onClose }: CompanyModalProps) {
  const [tab, setTab] = useState<'overview' | 'raw'>('overview');

  if (!company) return null;

  const socials = company.extendedContact?.socialLinks || {};

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 bg-slate-900/90 px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-lg font-bold text-white">{company.companyName}</h3>
              <span className="rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-xs font-medium text-indigo-300">
                Level {company.metadata.extractionLevel}
              </span>
              {company.overview?.operationalStatus && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                    company.overview.operationalStatus === 'active'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-rose-500/15 text-rose-300'
                  }`}
                >
                  {company.overview.operationalStatus}
                  {company.overview.httpStatus ? ` (${company.overview.httpStatus})` : ''}
                </span>
              )}
            </div>
            <a
              href={company.websiteUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1.5 text-xs text-cyan-400 hover:underline"
            >
              <Globe className="h-3.5 w-3.5" />
              {company.websiteUrl}
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTab('overview')}
                className={`rounded-md px-2.5 py-1 ${
                  tab === 'overview' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                }`}
              >
                Intel View
              </button>
              <button
                type="button"
                onClick={() => setTab('raw')}
                className={`rounded-md px-2.5 py-1 ${
                  tab === 'raw' ? 'bg-indigo-600 text-white' : 'text-slate-400'
                }`}
              >
                Raw JSON
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-6">
          {tab === 'raw' ? (
            <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900 p-4 font-mono text-xs text-slate-200">
              {JSON.stringify(company, null, 2)}
            </pre>
          ) : (
            <div className="space-y-5">
              {/* Level 1: Basic Contact Info */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                <h4 className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-indigo-300 uppercase">
                  <Mail className="h-3.5 w-3.5" /> Level 1 — Basic Contact Information
                </h4>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <div className="text-xs font-medium text-slate-400">Emails</div>
                    {company.contactInfo.emails.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {company.contactInfo.emails.map((e) => (
                          <span
                            key={e}
                            className="rounded-md bg-slate-800 px-2 py-1 font-mono text-xs text-cyan-300"
                          >
                            {e}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-xs text-slate-500">No public email found</p>
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-400">Phones</div>
                    {company.contactInfo.phones.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {company.contactInfo.phones.map((p) => (
                          <span
                            key={p}
                            className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 font-mono text-xs text-slate-200"
                          >
                            <Phone className="h-3 w-3 text-emerald-400" />
                            {p}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-xs text-slate-500">No phone number found</p>
                    )}
                  </div>
                </div>
                {company.contactInfo.contactPageUrl && (
                  <div className="mt-3 text-xs text-slate-400">
                    Contact Page:{' '}
                    <a
                      href={company.contactInfo.contactPageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-cyan-400 hover:underline"
                    >
                      {company.contactInfo.contactPageUrl}
                    </a>
                  </div>
                )}
              </div>

              {/* Level 2: Enhanced Details */}
              {(company.overview || company.extendedContact || company.leadGen) && (
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                  <h4 className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-cyan-300 uppercase">
                    <Info className="h-3.5 w-3.5" /> Level 2 — Overview, Socials &amp; Lead-Gen Details
                  </h4>
                  {company.overview?.tagline && (
                    <div className="mb-2 text-sm font-semibold text-white">
                      {company.overview.tagline}
                    </div>
                  )}
                  {company.overview?.description && (
                    <p className="text-xs leading-relaxed text-slate-300">
                      {company.overview.description}
                    </p>
                  )}

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <div className="text-xs font-medium text-slate-400">Industry &amp; Founded</div>
                      <div className="mt-1 text-xs text-slate-200">
                        {company.leadGen?.industry || 'N/A'}
                        {company.overview?.foundedYear
                          ? ` • Founded ${company.overview.foundedYear}`
                          : ''}
                      </div>
                      {company.extendedContact?.addresses &&
                        company.extendedContact.addresses.length > 0 && (
                          <div className="mt-2 flex items-start gap-1.5 text-xs text-slate-300">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                            <span>{company.extendedContact.addresses[0]}</span>
                          </div>
                        )}
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-400">Social Profiles</div>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {Object.entries(socials).map(([net, url]) =>
                          url ? (
                            <a
                              key={net}
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs capitalize text-slate-200 hover:border-cyan-500 hover:text-cyan-300"
                            >
                              {net}
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          ) : null,
                        )}
                      </div>
                    </div>
                  </div>

                  {company.leadGen?.productsOrServices &&
                    company.leadGen.productsOrServices.length > 0 && (
                      <div className="mt-4">
                        <div className="mb-1.5 text-xs font-medium text-slate-400">
                          Primary Products / Services
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {company.leadGen.productsOrServices.map((item) => (
                            <span
                              key={item}
                              className="rounded-md bg-slate-800/90 px-2.5 py-1 text-xs text-slate-200"
                            >
                              {item}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              )}

              {/* Level 3: Comprehensive Insights */}
              {(company.technical || company.competitive || company.enrichment) && (
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                  <h4 className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-emerald-300 uppercase">
                    <Cpu className="h-3.5 w-3.5" /> Level 3 — Technical &amp; Competitive Insights
                  </h4>

                  {company.technical?.techStack && company.technical.techStack.length > 0 && (
                    <div className="mb-4">
                      <div className="mb-1.5 text-xs font-medium text-slate-400">
                        Detected Tech Stack
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {company.technical.techStack.map((t) => (
                          <span
                            key={t.name}
                            title={t.evidence}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-xs text-indigo-200"
                          >
                            <span className="font-medium">{t.name}</span>
                            <span className="text-[10px] text-indigo-300/70">{t.category}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <div className="mb-1.5 flex items-center gap-1 text-xs font-medium text-slate-400">
                        <Target className="h-3.5 w-3.5" /> Market Positioning &amp; Competitors
                      </div>
                      <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs">
                        <div className="font-semibold text-white">
                          {company.competitive?.marketPositioning.segment || 'N/A'}
                        </div>
                        <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-slate-400">
                          {(company.competitive?.marketPositioning.signals || []).map((s) => (
                            <li key={s}>{s}</li>
                          ))}
                        </ul>
                        {company.competitive?.competitors &&
                          company.competitive.competitors.length > 0 && (
                            <div className="mt-2 pt-2 border-t border-slate-800">
                              <span className="text-slate-400">Competitors mentioned: </span>
                              <span className="text-amber-300">
                                {company.competitive.competitors.join(', ')}
                              </span>
                            </div>
                          )}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center gap-1 text-xs font-medium text-slate-400">
                        <Building2 className="h-3.5 w-3.5" /> Current Projects &amp; Focus Areas
                      </div>
                      <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs">
                        {company.technical?.currentProjects &&
                        company.technical.currentProjects.length > 0 ? (
                          <ul className="list-disc space-y-1 pl-4 text-slate-300">
                            {company.technical.currentProjects.slice(0, 5).map((p) => (
                              <li key={p}>{p}</li>
                            ))}
                          </ul>
                        ) : (
                          <div className="text-slate-500">No project headings extracted</div>
                        )}
                      </div>
                    </div>
                  </div>

                  {company.enrichment?.githubOrg && (
                    <div className="mt-4 rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-3 text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-cyan-300">
                        <Sparkles className="h-3.5 w-3.5" /> GitHub Org Enrichment (
                        {company.enrichment.githubOrg.login})
                      </div>
                      <div className="mt-1 text-slate-300">
                        {company.enrichment.githubOrg.description}
                      </div>
                      <div className="mt-1.5 text-slate-400">
                        Public Repos: {company.enrichment.githubOrg.publicRepos ?? 'N/A'} •
                        Followers: {company.enrichment.githubOrg.followers ?? 'N/A'}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Custom Fields */}
              {company.customFields && Object.keys(company.customFields).length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                  <h4 className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wider text-amber-300 uppercase">
                    <FileCode2 className="h-3.5 w-3.5" /> Custom Extracted Fields
                  </h4>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {Object.entries(company.customFields).map(([k, v]) => (
                      <div
                        key={k}
                        className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs"
                      >
                        <div className="font-mono text-slate-400">{k}</div>
                        <div className="mt-0.5 text-slate-100">
                          {Array.isArray(v) ? v.join(', ') : (v ?? 'null')}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Crawl Metadata */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/30 p-3 text-[11px] text-slate-400">
                <div>
                  Render: <span className="text-slate-200">{company.metadata.renderMethod}</span> •
                  Response Time:{' '}
                  <span className="text-slate-200">{company.metadata.responseTimeMs}ms</span> •
                  Pages Crawled ({company.metadata.pagesCrawled.length}):{' '}
                  <span className="font-mono text-slate-300">
                    {company.metadata.pagesCrawled.join(', ')}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
