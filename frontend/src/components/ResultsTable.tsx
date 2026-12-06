import { useMemo, useState } from 'react';
import {
  Download,
  Eye,
  ExternalLink,
  Mail,
  Phone,
  Search,
} from 'lucide-react';
import type { CompanyProfile } from '../types/scraper';

interface ResultsTableProps {
  companies: CompanyProfile[];
  title?: string;
  csvExportUrl?: string;
  jsonExportUrl?: string;
  onSelectCompany: (company: CompanyProfile) => void;
}

export function ResultsTable({
  companies,
  title = 'Extracted Companies',
  csvExportUrl,
  jsonExportUrl,
  onSelectCompany,
}: ResultsTableProps) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter((c) => {
      const hay = [
        c.companyName,
        c.domain,
        c.leadGen?.industry,
        ...(c.contactInfo.emails || []),
        ...(c.technical?.techStack.map((t) => t.name) || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [companies, search]);

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            {title} ({filtered.length})
          </h2>
          <p className="text-xs text-slate-400">
            Inspect extracted Level 1-3 company profiles or export structured data
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter companies, tech, email..."
              className="rounded-xl border border-slate-700/80 bg-slate-950 py-1.5 pr-3 pl-8 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {csvExportUrl && (
            <a
              href={csvExportUrl}
              download
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" />
              Export CSV
            </a>
          )}
          {jsonExportUrl && (
            <a
              href={jsonExportUrl}
              download
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5 text-cyan-400" />
              Export JSON
            </a>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 py-10 text-center text-xs text-slate-500">
          No extracted companies to display yet. Launch a scraping job to populate results.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                <th className="px-3 py-2.5">Company</th>
                <th className="px-3 py-2.5">Contact (Level 1)</th>
                <th className="px-3 py-2.5">Industry &amp; Location</th>
                <th className="px-3 py-2.5">Tech Stack (Level 3)</th>
                <th className="px-3 py-2.5">Crawl Info</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.map((company) => (
                <tr key={company.id} className="transition hover:bg-slate-800/30">
                  <td className="px-3 py-3 align-top">
                    <div className="font-semibold text-white">{company.companyName}</div>
                    <a
                      href={company.websiteUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:underline"
                    >
                      {company.domain}
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </td>
                  <td className="px-3 py-3 align-top">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1 text-slate-300">
                        <Mail className="h-3 w-3 text-cyan-400" />
                        <span>
                          {company.contactInfo.emails[0] || (
                            <span className="text-slate-500">None</span>
                          )}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-slate-300">
                        <Phone className="h-3 w-3 text-emerald-400" />
                        <span>
                          {company.contactInfo.phones[0] || (
                            <span className="text-slate-500">None</span>
                          )}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 align-top">
                    <div className="text-slate-200">
                      {company.leadGen?.industry || <span className="text-slate-500">—</span>}
                    </div>
                    {company.extendedContact?.locations?.[0] && (
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {company.extendedContact.locations[0]}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3 align-top">
                    {company.technical?.techStack && company.technical.techStack.length > 0 ? (
                      <div className="flex max-w-xs flex-wrap gap-1">
                        {company.technical.techStack.slice(0, 4).map((t) => (
                          <span
                            key={t.name}
                            className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] text-indigo-300"
                          >
                            {t.name}
                          </span>
                        ))}
                        {company.technical.techStack.length > 4 && (
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                            +{company.technical.techStack.length - 4}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                  <td className="px-3 py-3 align-top text-[11px] text-slate-400">
                    <div>{company.metadata.pagesCrawled.length} page(s)</div>
                    <div>
                      {company.metadata.renderMethod} • {company.metadata.responseTimeMs}ms
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right align-top">
                    <button
                      type="button"
                      onClick={() => onSelectCompany(company)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-indigo-600 hover:border-indigo-500 hover:text-white"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Details
                    </button>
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
