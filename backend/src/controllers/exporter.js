function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value).replace(/\r?\n/g, ' ');
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function companiesToJson(companies) {
  return JSON.stringify(companies, null, 2);
}

export function companiesToCsv(companies) {
  const list = Array.isArray(companies) ? companies : [];
  const customKeys = Array.from(
    new Set(list.flatMap((c) => (c.customFields ? Object.keys(c.customFields) : []))),
  );

  const headers = [
    'Company Name',
    'Website URL',
    'Domain',
    'Emails',
    'Phones',
    'Contact Page',
    'LinkedIn',
    'Twitter',
    'GitHub',
    'Facebook',
    'Instagram',
    'YouTube',
    'Addresses',
    'Locations',
    'Tagline',
    'Description',
    'Founded Year',
    'Operational Status',
    'HTTP Status',
    'Primary Products/Services',
    'Industry',
    'Tech Stack',
    'Current Projects/Focus Areas',
    'Competitors',
    'Market Positioning',
    'GitHub Org URL',
    'Pages Crawled',
    'Render Method',
    'Response Time (ms)',
    'Extraction Level',
    'Scraped At',
    ...customKeys.map((k) => `Custom: ${k}`),
  ];

  const rows = list.map((c) => {
    const base = [
      c.companyName,
      c.websiteUrl,
      c.domain,
      (c.contactInfo?.emails || []).join('; '),
      (c.contactInfo?.phones || []).join('; '),
      c.contactInfo?.contactPageUrl ?? '',
      c.extendedContact?.socialLinks?.linkedin ?? '',
      c.extendedContact?.socialLinks?.twitter ?? '',
      c.extendedContact?.socialLinks?.github ?? '',
      c.extendedContact?.socialLinks?.facebook ?? '',
      c.extendedContact?.socialLinks?.instagram ?? '',
      c.extendedContact?.socialLinks?.youtube ?? '',
      (c.extendedContact?.addresses || []).join(' | '),
      (c.extendedContact?.locations || []).join('; '),
      c.overview?.tagline ?? '',
      c.overview?.description ?? '',
      c.overview?.foundedYear ?? '',
      c.overview?.operationalStatus ?? '',
      c.overview?.httpStatus ?? '',
      (c.leadGen?.productsOrServices || []).join('; '),
      c.leadGen?.industry ?? '',
      (c.technical?.techStack || []).map((t) => t.name).join('; '),
      (c.technical?.currentProjects || []).join(' | '),
      (c.competitive?.competitors || []).join('; '),
      c.competitive?.marketPositioning?.segment ?? '',
      c.enrichment?.githubOrg?.url ?? '',
      (c.metadata?.pagesCrawled || []).join('; '),
      c.metadata?.renderMethod ?? '',
      c.metadata?.responseTimeMs ?? '',
      c.metadata?.extractionLevel ?? '',
      c.metadata?.scrapedAt ?? '',
    ];

    const customVals = customKeys.map((k) => {
      const val = c.customFields?.[k];
      return Array.isArray(val) ? val.join('; ') : (val ?? '');
    });

    return [...base, ...customVals].map(escapeCsvCell).join(',');
  });

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}
