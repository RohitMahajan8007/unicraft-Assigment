import crypto from 'node:crypto';
import * as cheerio from 'cheerio';
import xpath from 'xpath';
import { DOMParser } from '@xmldom/xmldom';
import { extractRootDomain } from './urlUtils.js';

const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_REGEX =
  /(?:(?:\+|00)[1-9]\d{0,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?\d{3,4}[\s.-]?\d{3,4}|(?:\+[1-9]\d{0,3}[\s.-]?)?\d{3}[\s.-]\d{3,4}[\s.-]\d{4})/g;

const IGNORED_EMAIL_DOMAINS = [
  'example.com',
  'example.org',
  'sentry.io',
  'wixpress.com',
  'w3.org',
  'schema.org',
  'yourdomain.com',
  'domain.com',
];

const IGNORED_EMAIL_EXTENSIONS = /\.(png|jpg|jpeg|gif|svg|webp|css|js|woff2?)$/i;

const INDUSTRY_TAXONOMY = [
  { industry: 'Cloud Computing & Infrastructure', keywords: ['cloud', 'kubernetes', 'iaas', 'paas', 'devops', 'serverless', 'hosting', 'infrastructure'] },
  { industry: 'Artificial Intelligence & ML', keywords: ['ai', 'artificial intelligence', 'machine learning', 'llm', 'generative', 'neural', 'deep learning'] },
  { industry: 'Cybersecurity', keywords: ['cybersecurity', 'security', 'zero trust', 'siem', 'vulnerability', 'encryption', 'firewall', 'soc 2'] },
  { industry: 'FinTech & Payments', keywords: ['fintech', 'payments', 'banking', 'billing', 'invoice', 'crypto', 'blockchain', 'treasury'] },
  { industry: 'SaaS & Enterprise Software', keywords: ['saas', 'workflow', 'automation', 'crm', 'erp', 'analytics', 'collaboration', 'api'] },
  { industry: 'E-Commerce & Retail Tech', keywords: ['ecommerce', 'e-commerce', 'checkout', 'storefront', 'marketplace', 'retail', 'shopify'] },
  { industry: 'HealthTech & BioTech', keywords: ['healthtech', 'healthcare', 'medical', 'clinical', 'patient', 'telehealth', 'biotech'] },
  { industry: 'Developer Tools', keywords: ['developer', 'sdk', 'cli', 'open source', 'observability', 'testing', 'ci/cd', 'api platform'] },
  { industry: 'EdTech', keywords: ['edtech', 'learning', 'education', 'courses', 'students', 'lms'] },
  { industry: 'Marketing & AdTech', keywords: ['marketing', 'seo', 'advertising', 'lead generation', 'email campaign', 'attribution'] },
];

const TECH_SIGNATURES = [
  { name: 'React', category: 'Frontend', pattern: /react(?:\.min)?\.js|__REACT_DEVTOOLS|data-reactroot|_reactListening/i },
  { name: 'Next.js', category: 'Frontend', pattern: /_next\/static|__NEXT_DATA__|next\.js/i },
  { name: 'Vue.js', category: 'Frontend', pattern: /vue(?:\.runtime)?(?:\.min)?\.js|data-v-[a-f0-9]+|__VUE__/i },
  { name: 'Nuxt.js', category: 'Frontend', pattern: /_nuxt\/|__NUXT__/i },
  { name: 'Angular', category: 'Frontend', pattern: /ng-version=|angular(?:\.min)?\.js/i },
  { name: 'Svelte', category: 'Frontend', pattern: /svelte-|__svelte/i },
  { name: 'Tailwind CSS', category: 'Frontend', pattern: /tailwindcss|class="[^"]*\b(?:flex|grid|bg-slate|text-slate|px-\d|py-\d)\b/i },
  { name: 'Bootstrap', category: 'Frontend', pattern: /bootstrap(?:\.min)?\.(?:css|js)/i },
  { name: 'jQuery', category: 'Frontend', pattern: /jquery(?:-\d[\d.]*)?(?:\.min)?\.js/i },
  { name: 'TypeScript', category: 'Frontend', pattern: /typescript|\.tsx?\b/i },
  { name: 'Node.js / Express', category: 'Backend', headerKey: 'x-powered-by', headerPattern: /express/i },
  { name: 'PHP', category: 'Backend', headerKey: 'x-powered-by', headerPattern: /php/i },
  { name: 'ASP.NET', category: 'Backend', headerKey: 'x-powered-by', headerPattern: /asp\.net/i },
  { name: 'GraphQL', category: 'Backend', pattern: /\/graphql|apollo-client|urql/i },
  { name: 'WordPress', category: 'CMS', pattern: /wp-content\/|wp-includes\/|<meta[^>]*name=["']generator["'][^>]*WordPress/i },
  { name: 'Webflow', category: 'CMS', pattern: /webflow\.js|data-wf-page|website-files\.com/i },
  { name: 'Contentful', category: 'CMS', pattern: /ctfassets\.net|contentful/i },
  { name: 'Ghost', category: 'CMS', pattern: /ghost-(?:url|api)|<meta[^>]*generator[^>]*Ghost/i },
  { name: 'Shopify', category: 'Ecommerce', pattern: /cdn\.shopify\.com|Shopify\.theme/i },
  { name: 'WooCommerce', category: 'Ecommerce', pattern: /woocommerce/i },
  { name: 'Stripe', category: 'Payments', pattern: /js\.stripe\.com|stripe\.com\/v3/i },
  { name: 'PayPal', category: 'Payments', pattern: /paypal\.com\/sdk/i },
  { name: 'Google Analytics', category: 'Analytics', pattern: /googletagmanager\.com|google-analytics\.com|gtag\(/i },
  { name: 'Segment', category: 'Analytics', pattern: /cdn\.segment\.com|analytics\.load\(/i },
  { name: 'Mixpanel', category: 'Analytics', pattern: /cdn\.mxpnl\.com|mixpanel/i },
  { name: 'PostHog', category: 'Analytics', pattern: /posthog|app\.posthog\.com/i },
  { name: 'Hotjar', category: 'Analytics', pattern: /static\.hotjar\.com/i },
  { name: 'Sentry', category: 'Infrastructure', pattern: /browser\.sentry-cdn\.com|sentry\.io/i },
  { name: 'Cloudflare', category: 'Infrastructure', headerKey: 'server', headerPattern: /cloudflare/i },
  { name: 'Vercel', category: 'Infrastructure', headerKey: 'server', headerPattern: /vercel/i },
  { name: 'Netlify', category: 'Infrastructure', headerKey: 'server', headerPattern: /netlify/i },
  { name: 'Amazon AWS / CloudFront', category: 'Infrastructure', headerKey: 'via', headerPattern: /cloudfront|amazons3/i },
  { name: 'Nginx', category: 'Infrastructure', headerKey: 'server', headerPattern: /nginx/i },
  { name: 'HubSpot', category: 'Marketing', pattern: /js\.hs-scripts\.com|hubspot/i },
  { name: 'Intercom', category: 'Marketing', pattern: /widget\.intercom\.io|intercomSettings/i },
];

function uniqueClean(items, max = 50) {
  return Array.from(
    new Set(
      items
        .map((v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''))
        .filter(Boolean),
    ),
  ).slice(0, max);
}

function parseJsonLd($) {
  const blocks = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).text().trim());
      if (Array.isArray(parsed)) {
        blocks.push(...parsed);
      } else if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed['@graph'])) {
          blocks.push(...parsed['@graph']);
        } else {
          blocks.push(parsed);
        }
      }
    } catch {
      // Ignore invalid JSON-LD blocks
    }
  });
  return blocks;
}

function cleanCompanyName(rawTitle, domain) {
  if (!rawTitle) {
    const label = domain.split('.')[0] || domain;
    return label.charAt(0).toUpperCase() + label.slice(1);
  }
  const firstSegment = rawTitle.split(/\s*[|–—•·:]\s*|\s+-\s+/)[0].trim();
  const cleaned = firstSegment.length >= 2 && firstSegment.length <= 70 ? firstSegment : rawTitle.trim();
  return cleaned.slice(0, 80);
}

function isValidCompanyEmail(email) {
  const lower = email.toLowerCase();
  if (IGNORED_EMAIL_EXTENSIONS.test(lower)) return false;
  const domain = lower.split('@')[1] || '';
  if (IGNORED_EMAIL_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`))) {
    return false;
  }
  return true;
}

function extractCleanVisibleText($) {
  const clone = cheerio.load($.html());
  clone('script, style, noscript, svg, template').remove();
  return clone('body').text().replace(/\s+/g, ' ').trim();
}

function extractSpacedText($el) {
  if (!$el || $el.length === 0) return '';
  const html = $el.html() || '';
  return cheerio
    .load(`<div>${html.replace(/<(\/?(?:br|span|div|p|strong|em)[^>]*)>/gi, ' <$1>')}</div>`)('div')
    .text()
    .replace(/\s+/g, ' ')
    .trim();
}

function isValidPhone(raw) {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return false;
  if (/^(19|20)\d{6}$/.test(digits)) return false;
  if (/^0+$/.test(digits) || /(\d)\1{6,}/.test(digits)) return false;
  return true;
}

/**
 * Level 1 (Basic): Company Name, Website URL, Basic Contact Info (emails & phones).
 */
export function extractLevel1(pages) {
  const primary = pages[0];
  const domain = extractRootDomain(primary.url);
  const $primary = cheerio.load(primary.html || '');
  const jsonLd = parseJsonLd($primary);

  const orgBlock = jsonLd.find((b) =>
    /Organization|Corporation|LocalBusiness|SoftwareApplication/i.test(String(b['@type'] || '')),
  );

  const rawName =
    orgBlock?.name ||
    $primary('meta[property="og:site_name"]').attr('content') ||
    $primary('meta[name="application-name"]').attr('content') ||
    $primary('title').text() ||
    $primary('h1').first().text();

  const companyName = cleanCompanyName(rawName, domain);

  const emails = new Set();
  const phones = new Set();
  let contactPageUrl;

  for (const page of pages) {
    const $ = cheerio.load(page.html || '');
    if (!contactPageUrl && /contact/i.test(page.url)) {
      contactPageUrl = page.url;
    }

    $('a[href^="mailto:"]').each((_, el) => {
      const addr = ($(el).attr('href') || '').replace(/^mailto:/i, '').split('?')[0].trim();
      if (addr && isValidCompanyEmail(addr)) emails.add(addr.toLowerCase());
    });

    $('a[href^="tel:"]').each((_, el) => {
      const tel = ($(el).attr('href') || '').replace(/^tel:/i, '').split('?')[0].trim();
      if (tel && isValidPhone(tel)) phones.add(tel);
    });

    if (!contactPageUrl) {
      $('a[href]').each((_, el) => {
        const href = $(el).attr('href') || '';
        const txt = $(el).text().toLowerCase();
        if (!contactPageUrl && (href.toLowerCase().includes('contact') || txt.includes('contact'))) {
          try {
            contactPageUrl = new URL(href, page.url).toString();
          } catch {
            // Ignore malformed href
          }
        }
      });
    }

    const visibleText = extractCleanVisibleText($);
    for (const match of visibleText.matchAll(EMAIL_REGEX)) {
      if (isValidCompanyEmail(match[0])) {
        emails.add(match[0].toLowerCase());
      }
    }
    for (const match of visibleText.matchAll(PHONE_REGEX)) {
      const candidate = match[0].trim();
      if (isValidPhone(candidate)) {
        phones.add(candidate);
      }
    }
  }

  // Also grab JSON-LD email/telephone
  if (orgBlock?.email && isValidCompanyEmail(String(orgBlock.email))) {
    emails.add(String(orgBlock.email).toLowerCase());
  }
  if (orgBlock?.telephone && isValidPhone(String(orgBlock.telephone))) {
    phones.add(String(orgBlock.telephone));
  }

  return {
    companyName,
    websiteUrl: primary.url,
    domain,
    contactInfo: {
      emails: Array.from(emails).slice(0, 15),
      phones: Array.from(phones).slice(0, 10),
      contactPageUrl,
    },
  };
}

/**
 * Level 2 (Medium): Social profiles, physical addresses, overview, products/services, industry.
 */
export function extractLevel2(pages) {
  const primary = pages[0];
  const $primary = cheerio.load(primary.html || '');
  const jsonLd = parseJsonLd($primary);
  const orgBlock = jsonLd.find((b) =>
    /Organization|Corporation|LocalBusiness/i.test(String(b['@type'] || '')),
  );

  const socialLinks = {};
  const addresses = new Set();
  const locations = new Set();
  const products = new Set();
  let combinedText = '';

  const assignSocial = (href) => {
    if (!href) return;
    const lower = href.toLowerCase();
    if (!socialLinks.linkedin && lower.includes('linkedin.com/company/')) socialLinks.linkedin = href;
    else if (!socialLinks.linkedin && lower.includes('linkedin.com/')) socialLinks.linkedin = href;
    else if (
      !socialLinks.twitter &&
      (lower.includes('twitter.com/') || lower.includes('x.com/')) &&
      !lower.includes('/status/') &&
      !lower.includes('/intent/') &&
      !lower.includes('/share')
    ) {
      socialLinks.twitter = href;
    } else if (!socialLinks.github && lower.includes('github.com/')) socialLinks.github = href;
    else if (!socialLinks.facebook && lower.includes('facebook.com/')) socialLinks.facebook = href;
    else if (!socialLinks.instagram && lower.includes('instagram.com/')) socialLinks.instagram = href;
    else if (!socialLinks.youtube && lower.includes('youtube.com/')) socialLinks.youtube = href;
  };

  const NAV_NOISE = /^(pricing|docs|blog|sign in|log in|login|register|sign up|dashboard|start your project|get started|learn more|read more|home|about|contact)$/i;

  for (const page of pages) {
    const $ = cheerio.load(page.html || '');
    $('a[href]').each((_, el) => assignSocial($(el).attr('href')));
    $('address').each((_, el) => {
      const addr = $(el).text().replace(/\s+/g, ' ').trim();
      if (addr.length >= 8 && addr.length <= 180) addresses.add(addr);
    });

    // Extract product/service headings or section items
    $('h2, h3, nav a').each((_, el) => {
      const text = extractSpacedText($(el));
      if (text.length >= 3 && text.length <= 60 && !NAV_NOISE.test(text) && !/^\d+(\.\d+)?[kKmM]?$/.test(text)) {
        const href = $(el).attr('href') || '';
        const ctx = `${page.url} ${href} ${$(el).parent().attr('class') || ''}`.toLowerCase();
        if (
          ctx.includes('product') ||
          ctx.includes('service') ||
          ctx.includes('solution') ||
          ctx.includes('platform') ||
          ctx.includes('feature')
        ) {
          products.add(text);
        }
      }
    });

    combinedText += ` ${$('title').text()} ${$('meta[name="description"]').attr('content') || ''} ${extractCleanVisibleText($).slice(0, 6000)}`;
  }

  // JSON-LD social links & address
  if (Array.isArray(orgBlock?.sameAs)) {
    for (const s of orgBlock.sameAs) assignSocial(String(s));
  }
  if (orgBlock?.address) {
    const a = orgBlock.address;
    if (typeof a === 'string') {
      addresses.add(a);
    } else if (typeof a === 'object') {
      const parts = [a.streetAddress, a.addressLocality, a.addressRegion, a.postalCode, a.addressCountry]
        .filter(Boolean)
        .join(', ');
      if (parts) addresses.add(parts);
      if (a.addressLocality || a.addressCountry) {
        locations.add([a.addressLocality, a.addressCountry].filter(Boolean).join(', '));
      }
    }
  }

  // Location / HQ extraction from text
  const hqMatch = combinedText.match(
    /(?:headquartered in|based in|offices in|located in)\s+([A-Z][a-zA-Z\s,]{2,40})/i,
  );
  if (hqMatch?.[1]) {
    locations.add(hqMatch[1].split(/[.;\n]/)[0].trim());
  }

  const description =
    $primary('meta[name="description"]').attr('content')?.trim() ||
    $primary('meta[property="og:description"]').attr('content')?.trim() ||
    orgBlock?.description ||
    $primary('p').first().text().replace(/\s+/g, ' ').trim().slice(0, 260) ||
    undefined;

  const tagline =
    extractSpacedText($primary('h1').first()).slice(0, 140) ||
    $primary('meta[property="og:title"]').attr('content')?.trim() ||
    undefined;

  let foundedYear;
  if (orgBlock?.foundingDate) {
    const y = Number(String(orgBlock.foundingDate).slice(0, 4));
    if (y >= 1850 && y <= new Date().getFullYear()) foundedYear = y;
  }
  if (!foundedYear) {
    const foundedMatch = combinedText.match(
      /(?:founded in|established in|since)\s+(19\d{2}|20\d{2})/i,
    );
    if (foundedMatch) foundedYear = Number(foundedMatch[1]);
  }

  const textLower = combinedText.toLowerCase();
  const matchedIndustries = INDUSTRY_TAXONOMY.filter((entry) =>
    entry.keywords.some((kw) => textLower.includes(kw)),
  ).map((e) => e.industry);

  const operationalStatus =
    primary.statusCode >= 200 && primary.statusCode < 400 ? 'active' : 'error';

  return {
    extendedContact: {
      socialLinks,
      addresses: Array.from(addresses).slice(0, 5),
      locations: Array.from(locations).slice(0, 5),
    },
    overview: {
      tagline,
      description,
      foundedYear,
      operationalStatus,
      httpStatus: primary.statusCode,
    },
    leadGen: {
      productsOrServices: uniqueClean(Array.from(products), 12),
      industry: matchedIndustries[0] || 'Technology & Services',
      industries: matchedIndustries.length > 0 ? matchedIndustries : ['Technology & Services'],
    },
  };
}

/**
 * Level 3 (Advanced): Tech stack fingerprinting, current projects, competitors, market positioning & GitHub enrichment.
 */
export async function extractLevel3(pages, level2Data, enableEnrichment = true) {
  const techMap = new Map();
  const projects = new Set();
  const focusAreas = new Set();
  const competitors = new Set();
  let combinedHtml = '';
  let combinedText = '';

  for (const page of pages) {
    combinedHtml += `\n${page.html || ''}`;
    const $ = cheerio.load(page.html || '');
    combinedText += `\n${$('body').text()}`;

    // Header-based tech detection
    for (const sig of TECH_SIGNATURES) {
      if (sig.headerKey && page.headers) {
        const hdrVal = page.headers[sig.headerKey] || '';
        if (sig.headerPattern.test(hdrVal)) {
          techMap.set(sig.name, {
            name: sig.name,
            category: sig.category,
            confidence: 'high',
            evidence: `HTTP header ${sig.headerKey}: ${hdrVal}`,
          });
        }
      }
    }

    // Current projects / focus areas from blog, case studies, initiatives, or AI/product sections
    const isProjectPage = /blog|news|project|case-stud|changelog|research|innovation/i.test(
      page.url,
    );
    $('h2, h3, article h2, article h3').each((_, el) => {
      const heading = $(el).text().replace(/\s+/g, ' ').trim();
      if (heading.length >= 10 && heading.length <= 120) {
        if (
          isProjectPage ||
          /project|initiative|launch|platform|case study|announcing|introducing|ai|cloud/i.test(
            heading,
          )
        ) {
          projects.add(heading);
        }
      }
    });
  }

  // HTML / Script / Meta tech fingerprinting
  for (const sig of TECH_SIGNATURES) {
    if (sig.pattern && sig.pattern.test(combinedHtml) && !techMap.has(sig.name)) {
      techMap.set(sig.name, {
        name: sig.name,
        category: sig.category,
        confidence: 'medium',
        evidence: 'Detected in HTML markup / script references',
      });
    }
  }

  // Focus areas from high-signal keywords
  const focusKeywords = [
    'Cloud Migration',
    'AI & Automation',
    'API Infrastructure',
    'Developer Experience',
    'Data Analytics',
    'Cybersecurity',
    'Enterprise Scalability',
    'Open Source',
  ];
  const lowerText = combinedText.toLowerCase();
  for (const fk of focusKeywords) {
    const token = fk.toLowerCase().split(' ')[0];
    if (lowerText.includes(token)) focusAreas.add(fk);
  }

  // Competitor detection via "alternative to X", "vs X", "compare with X"
  const compPatterns = [
    /(?:alternative to|compared to|compare with|better than|switch from|migrate from)\s+([A-Z][A-Za-z0-9.&-]{2,30})/g,
    /\bvs\.?\s+([A-Z][A-Za-z0-9.&-]{2,25})/g,
  ];
  for (const rx of compPatterns) {
    for (const match of combinedText.matchAll(rx)) {
      const candidate = match[1].trim();
      if (
        candidate &&
        !/^(Us|Them|You|Our|Your|The|This|That|More|Other)$/i.test(candidate)
      ) {
        competitors.add(candidate);
      }
    }
  }

  // Market positioning signals
  const positioningSignals = [];
  if (/\benterprise\b|\bfortune 500\b|\bsoc ?2\b|\biso 27001\b/i.test(combinedText)) {
    positioningSignals.push('Enterprise-grade compliance & scale');
  }
  if (/\bopen[- ]source\b|\bmit license\b|\bapache 2\.0\b/i.test(combinedText)) {
    positioningSignals.push('Open-source ecosystem');
  }
  if (/\bdeveloper[- ]first\b|\bsdk\b|\bapi[- ]first\b|\bcli\b/i.test(combinedText)) {
    positioningSignals.push('Developer-first / API-centric');
  }
  if (/\bfree trial\b|\bself-serve\b|\bstart free\b/i.test(combinedText)) {
    positioningSignals.push('Product-led growth (PLG)');
  }
  if (/\b#1\b|\bleading\b|\bindustry leader\b|\bmarket leader\b/i.test(combinedText)) {
    positioningSignals.push('Market leader positioning');
  }

  let segment = 'Emerging / Niche Specialist';
  if (positioningSignals.includes('Enterprise-grade compliance & scale') && positioningSignals.includes('Market leader positioning')) {
    segment = 'Enterprise Market Leader';
  } else if (positioningSignals.includes('Developer-first / API-centric')) {
    segment = 'Developer-First Challenger';
  } else if (positioningSignals.includes('Product-led growth (PLG)')) {
    segment = 'Growth / Self-Serve SaaS';
  } else if (positioningSignals.includes('Enterprise-grade compliance & scale')) {
    segment = 'Enterprise Solution Provider';
  }

  // Optional GitHub Org public API enrichment when GitHub link was found
  let enrichment;
  if (enableEnrichment && level2Data?.extendedContact?.socialLinks?.github) {
    const ghUrl = level2Data.extendedContact.socialLinks.github;
    const match = ghUrl.match(/github\.com\/([A-Za-z0-9_.-]+)/i);
    if (match?.[1]) {
      const org = match[1];
      try {
        const headers = {
          'User-Agent': 'Unicraft-Company-Scraper/1.0',
          Accept: 'application/vnd.github+json',
        };
        if (process.env.GITHUB_TOKEN) {
          headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
        }
        const res = await fetch(`https://api.github.com/orgs/${encodeURIComponent(org)}`, {
          headers,
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          const data = await res.json();
          enrichment = {
            githubOrg: {
              login: data.login,
              name: data.name || data.login,
              description: data.description || undefined,
              publicRepos: data.public_repos,
              followers: data.followers,
              location: data.location || undefined,
              url: data.html_url || ghUrl,
            },
          };
        }
      } catch {
        // Enrichment is best-effort
      }
    }
  }

  return {
    technical: {
      techStack: Array.from(techMap.values()),
      currentProjects: uniqueClean(Array.from(projects), 10),
      focusAreas: Array.from(focusAreas).slice(0, 8),
    },
    competitive: {
      competitors: Array.from(competitors).slice(0, 10),
      marketPositioning: {
        segment,
        signals:
          positioningSignals.length > 0
            ? positioningSignals
            : ['Standard commercial web presence'],
      },
    },
    enrichment,
  };
}

/**
 * Custom Extraction Rules Engine: evaluates CSS selectors, XPath expressions, and Regex patterns.
 */
export function evaluateCustomRules(html, customRules = []) {
  if (!Array.isArray(customRules) || customRules.length === 0) {
    return undefined;
  }

  const results = {};
  const $ = cheerio.load(html || '');
  let xmlDoc = null;

  for (const rule of customRules) {
    const name = String(rule.name || '').trim();
    const pattern = String(rule.pattern || '').trim();
    if (!name || !pattern) continue;

    try {
      if (rule.type === 'css') {
        const matches = $(pattern);
        if (matches.length === 0) {
          results[name] = rule.multiple ? [] : null;
        } else if (rule.multiple) {
          const vals = [];
          matches.each((_, el) => {
            const val =
              rule.attribute && rule.attribute !== 'text'
                ? $(el).attr(rule.attribute)
                : $(el).text();
            if (val) vals.push(val.replace(/\s+/g, ' ').trim());
          });
          results[name] = vals;
        } else {
          const first = matches.first();
          const val =
            rule.attribute && rule.attribute !== 'text'
              ? first.attr(rule.attribute)
              : first.text();
          results[name] = val ? val.replace(/\s+/g, ' ').trim() : null;
        }
      } else if (rule.type === 'xpath') {
        if (!xmlDoc) {
          // Normalize HTML5 void tags & entities to well-formed XML without XHTML namespace
          const xhtml = $.xml() || '<html></html>';
          xmlDoc = new DOMParser({
            errorHandler: {
              warning: () => {},
              error: () => {},
              fatalError: () => {},
            },
          }).parseFromString(xhtml, 'text/xml');
        }
        const nodes = xpath.select(pattern, xmlDoc);
        if (Array.isArray(nodes)) {
          const extracted = nodes
            .map((n) => (n.value ?? n.textContent ?? n.nodeValue ?? '').trim())
            .filter(Boolean);
          results[name] = rule.multiple ? extracted : (extracted[0] ?? null);
        } else {
          results[name] = nodes ? String(nodes).trim() : null;
        }
      } else if (rule.type === 'regex') {
        const rx = new RegExp(pattern, rule.multiple ? 'gi' : 'i');
        if (rule.multiple) {
          const matches = [];
          for (const m of (html || '').matchAll(rx)) {
            matches.push((m[1] ?? m[0]).trim());
          }
          results[name] = Array.from(new Set(matches));
        } else {
          const m = (html || '').match(rx);
          results[name] = m ? (m[1] ?? m[0]).trim() : null;
        }
      }
    } catch (err) {
      results[name] = `Rule error: ${err.message}`;
    }
  }

  return results;
}

/**
 * Runs Level 1 -> Level 2 -> Level 3 + Custom Rules extraction over crawled pages for a single company.
 */
export async function extractCompanyProfile(pages, config) {
  const level = Number(config?.level || 3);
  const level1 = extractLevel1(pages);

  const profile = {
    id: crypto.randomUUID(),
    ...level1,
    metadata: {
      scrapedAt: new Date().toISOString(),
      renderMethod: pages[0].renderMethod || 'static',
      pagesCrawled: pages.map((p) => p.url),
      responseTimeMs: pages.reduce((acc, p) => acc + (p.responseTimeMs || 0), 0),
      extractionLevel: level,
      warnings: [],
    },
  };

  let level2Data;
  if (level >= 2) {
    level2Data = extractLevel2(pages);
    profile.extendedContact = level2Data.extendedContact;
    profile.overview = level2Data.overview;
    profile.leadGen = level2Data.leadGen;
  }

  if (level >= 3) {
    const level3Data = await extractLevel3(
      pages,
      level2Data,
      config?.enableEnrichment !== false,
    );
    profile.technical = level3Data.technical;
    profile.competitive = level3Data.competitive;
    if (level3Data.enrichment) {
      profile.enrichment = level3Data.enrichment;
    }
  }

  if (Array.isArray(config?.customRules) && config.customRules.length > 0) {
    profile.customFields = evaluateCustomRules(pages[0].html, config.customRules);
  }

  return profile;
}
