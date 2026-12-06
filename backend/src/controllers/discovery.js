import * as cheerio from 'cheerio';
import { fetchPage, fetchStaticPage } from './fetcher.js';
import { normalizeAndValidateUrl, extractRootDomain } from './urlUtils.js';

const AGGREGATOR_DOMAINS = new Set([
  'google.com',
  'bing.com',
  'duckduckgo.com',
  'yahoo.com',
  'wikipedia.org',
  'en.wikipedia.org',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'facebook.com',
  'instagram.com',
  'youtube.com',
  'reddit.com',
  'quora.com',
  'medium.com',
  'github.com',
  'crunchbase.com',
  'g2.com',
  'capterra.com',
  'clutch.co',
  'glassdoor.com',
  'indeed.com',
  'ycombinator.com',
  'techcrunch.com',
  'forbes.com',
  'bloomberg.com',
  'amazon.com',
]);

const RELEVANT_PAGE_KEYWORDS = [
  'about',
  'company',
  'contact',
  'team',
  'product',
  'products',
  'service',
  'services',
  'solution',
  'solutions',
  'platform',
  'feature',
  'features',
  'pricing',
  'tech',
  'technology',
  'project',
  'projects',
  'case-study',
  'case-studies',
  'customer',
  'customers',
  'career',
  'careers',
  'blog',
  'news',
  'compare',
  'alternative',
  'imprint',
  'legal',
];

function unwrapRedirectUrl(rawHref) {
  if (!rawHref) return null;
  try {
    // DuckDuckGo wraps URLs in //duckduckgo.com/l/?uddg=...
    if (rawHref.includes('uddg=')) {
      const fixed = rawHref.startsWith('//') ? `https:${rawHref}` : rawHref;
      const parsed = new URL(fixed);
      const target = parsed.searchParams.get('uddg');
      if (target) return decodeURIComponent(target);
    }
    if (rawHref.startsWith('//')) {
      return `https:${rawHref}`;
    }
    return rawHref;
  } catch {
    return rawHref;
  }
}

export function isLikelyAggregator(urlString) {
  const domain = extractRootDomain(urlString);
  return AGGREGATOR_DOMAINS.has(domain);
}

/**
 * Discovers candidate company URLs from a natural-language search query.
 * Supports optional SERPAPI_KEY and built-in DuckDuckGo HTML + Bing fallback.
 */
export async function discoverUrlsFromQuery(query, options = {}) {
  const {
    maxCompanies = 10,
    maxPaginationPages = 2,
    rateLimiter,
    timeoutMs = 15000,
    onLog,
  } = options;

  const discovered = new Map(); // domain -> homepageUrl
  const warnings = [];

  const addCandidate = (rawUrl) => {
    const unwrapped = unwrapRedirectUrl(rawUrl);
    if (!unwrapped) return;
    const check = normalizeAndValidateUrl(unwrapped);
    if (!check.valid || !check.normalizedUrl) return;
    const domain = extractRootDomain(check.normalizedUrl);
    if (isLikelyAggregator(check.normalizedUrl)) return;
    if (!discovered.has(domain)) {
      const origin = new URL(check.normalizedUrl).origin;
      discovered.set(domain, origin);
    }
  };

  // 1. Optional SerpAPI if user supplied key
  if (process.env.SERPAPI_KEY) {
    try {
      const apiUrl = `https://serpapi.com/search.json?q=${encodeURIComponent(query)}&num=${Math.min(20, maxCompanies * 2)}&api_key=${encodeURIComponent(process.env.SERPAPI_KEY)}`;
      const res = await fetch(apiUrl, { signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) {
        const data = await res.json();
        for (const item of data.organic_results || []) {
          addCandidate(item.link);
          if (discovered.size >= maxCompanies) break;
        }
      }
    } catch (err) {
      warnings.push(`SerpAPI fallback triggered: ${err.message}`);
    }
  }

  // 2. Built-in DuckDuckGo HTML search with pagination
  if (discovered.size < maxCompanies) {
    try {
      let nextParams = new URLSearchParams({ q: query });
      for (let pageIdx = 0; pageIdx < maxPaginationPages; pageIdx += 1) {
        const searchUrl = `https://html.duckduckgo.com/html/?${nextParams.toString()}`;
        onLog?.('info', `Searching DuckDuckGo (page ${pageIdx + 1}) for "${query}"`, searchUrl);
        const page = await fetchStaticPage(searchUrl, {
          rateLimiter,
          timeoutMs,
          retries: 1,
        });
        const $ = cheerio.load(page.html);
        const anchors = $('a.result__a, a.result__url, .results a[href]');
        anchors.each((_, el) => {
          const href = $(el).attr('href');
          if (href && !href.startsWith('/')) {
            addCandidate(href);
          } else if (href && href.includes('uddg=')) {
            addCandidate(href);
          }
        });

        if (discovered.size >= maxCompanies) break;

        // Check DuckDuckGo "Next" pagination form inputs
        const nextForm = $('form').filter((_, form) =>
          $(form).find('input[value="Next"]').length > 0,
        );
        if (nextForm.length === 0) break;

        const nextFields = new URLSearchParams();
        nextForm.find('input[type="hidden"]').each((_, inp) => {
          const name = $(inp).attr('name');
          const val = $(inp).attr('value');
          if (name && val !== undefined) nextFields.set(name, val);
        });
        if (!nextFields.has('q')) break;
        nextParams = nextFields;
      }
    } catch (err) {
      warnings.push(`DuckDuckGo search warning: ${err.message}`);
    }
  }

  // 3. Bing HTML fallback if still short
  if (discovered.size < maxCompanies) {
    try {
      for (let pageIdx = 0; pageIdx < maxPaginationPages; pageIdx += 1) {
        const first = pageIdx * 10 + 1;
        const bingUrl = `https://www.bing.com/search?q=${encodeURIComponent(query)}&first=${first}`;
        onLog?.('info', `Searching Bing (page ${pageIdx + 1}) for "${query}"`, bingUrl);
        const page = await fetchStaticPage(bingUrl, {
          rateLimiter,
          timeoutMs,
          retries: 1,
        });
        const $ = cheerio.load(page.html);
        $('li.b_algo h2 a, .b_algo a[href^="http"]').each((_, el) => {
          addCandidate($(el).attr('href'));
        });
        if (discovered.size >= maxCompanies) break;
      }
    } catch (err) {
      warnings.push(`Bing search warning: ${err.message}`);
    }
  }

  return {
    urls: Array.from(discovered.values()).slice(0, maxCompanies),
    warnings,
  };
}

/**
 * Discovers paginated links on a directory/listing page and extracts outbound company links if applicable.
 */
export async function discoverFromSeedUrls(seedUrls, options = {}) {
  const {
    maxCompanies = 20,
    maxPaginationPages = 2,
    rateLimiter,
    timeoutMs = 15000,
    renderMode = 'auto',
    onLog,
  } = options;

  const targets = [];
  const seenDomains = new Set();
  const errors = [];

  for (const rawSeed of seedUrls) {
    const check = normalizeAndValidateUrl(rawSeed);
    if (!check.valid || !check.normalizedUrl) {
      errors.push({
        url: rawSeed,
        stage: 'validation',
        message: check.error || 'Invalid URL',
        timestamp: new Date().toISOString(),
      });
      continue;
    }

    const seedUrl = check.normalizedUrl;
    const seedDomain = extractRootDomain(seedUrl);

    // If user passed an aggregator/directory URL, crawl pagination & extract company links
    if (isLikelyAggregator(seedUrl) && maxPaginationPages > 1) {
      let currentUrl = seedUrl;
      for (let p = 0; p < maxPaginationPages && currentUrl; p += 1) {
        try {
          onLog?.('info', `Crawling directory page ${p + 1}`, currentUrl);
          const page = await fetchPage(currentUrl, {
            rateLimiter,
            timeoutMs,
            renderMode,
          });
          const $ = cheerio.load(page.html);
          $('a[href^="http"]').each((_, el) => {
            const href = $(el).attr('href');
            const parsed = normalizeAndValidateUrl(href);
            if (parsed.valid && parsed.normalizedUrl) {
              const d = extractRootDomain(parsed.normalizedUrl);
              if (!isLikelyAggregator(parsed.normalizedUrl) && !seenDomains.has(d)) {
                seenDomains.add(d);
                targets.push(new URL(parsed.normalizedUrl).origin);
              }
            }
          });

          const nextHref =
            $('a[rel="next"]').attr('href') ||
            $('a')
              .filter((_, el) => /^next\b|^\s*>\s*$/i.test($(el).text().trim()))
              .first()
              .attr('href');

          if (nextHref && targets.length < maxCompanies) {
            currentUrl = new URL(nextHref, currentUrl).toString();
          } else {
            currentUrl = null;
          }
        } catch (err) {
          errors.push({
            url: currentUrl,
            stage: 'discovery',
            message: err.message,
            timestamp: new Date().toISOString(),
          });
          break;
        }
      }
      continue;
    }

    if (!seenDomains.has(seedDomain)) {
      seenDomains.add(seedDomain);
      targets.push(seedUrl);
    }
  }

  return {
    urls: targets.slice(0, maxCompanies),
    errors,
  };
}

/**
 * Discovers relevant internal company pages (About, Contact, Products, Tech, Blog, Sitemap).
 */
export async function discoverInternalPages(baseUrl, homepageHtml, options = {}) {
  const { maxInternalPages = 4, rateLimiter, timeoutMs = 10000 } = options;
  if (maxInternalPages <= 0) return [];

  let baseParsed;
  try {
    baseParsed = new URL(baseUrl);
  } catch {
    return [];
  }

  const baseRoot = extractRootDomain(baseUrl);
  const scoredUrls = new Map();

  const scoreCandidate = (candidateUrl, linkText = '') => {
    try {
      const u = new URL(candidateUrl, baseUrl);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
      if (extractRootDomain(u.toString()) !== baseRoot) return;
      u.hash = '';
      u.search = '';
      const clean = u.toString();
      if (clean === baseUrl || clean === `${baseParsed.origin}/`) return;
      if (/\.(pdf|png|jpg|jpeg|gif|svg|webp|zip|css|js|xml|ico)$/i.test(u.pathname)) {
        return;
      }

      const pathLower = `${u.pathname} ${linkText}`.toLowerCase();
      let score = 0;
      for (const kw of RELEVANT_PAGE_KEYWORDS) {
        if (pathLower.includes(kw)) score += 3;
      }
      if (pathLower.includes('contact')) score += 5;
      if (pathLower.includes('about')) score += 4;
      if (pathLower.includes('product') || pathLower.includes('service')) score += 3;
      if (score > 0) {
        const existing = scoredUrls.get(clean) ?? 0;
        if (score > existing) scoredUrls.set(clean, score);
      }
    } catch {
      // Ignore malformed hrefs
    }
  };

  if (homepageHtml) {
    const $ = cheerio.load(homepageHtml);
    $('a[href]').each((_, el) => {
      scoreCandidate($(el).attr('href'), $(el).text());
    });
  }

  // Optionally probe sitemap.xml when homepage links were sparse
  if (scoredUrls.size < maxInternalPages) {
    try {
      const sitemapUrl = `${baseParsed.origin}/sitemap.xml`;
      const res = await fetchStaticPage(sitemapUrl, {
        rateLimiter,
        timeoutMs: Math.min(5000, timeoutMs),
        retries: 0,
      });
      if (res.statusCode >= 200 && res.statusCode < 300 && res.html.includes('<loc>')) {
        const locMatches = res.html.matchAll(/<loc>(.*?)<\/loc>/gi);
        let checked = 0;
        for (const match of locMatches) {
          scoreCandidate(match[1].trim(), '');
          checked += 1;
          if (checked >= 100) break;
        }
      }
    } catch {
      // Sitemap is optional
    }
  }

  return Array.from(scoredUrls.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxInternalPages)
    .map(([u]) => u);
}
