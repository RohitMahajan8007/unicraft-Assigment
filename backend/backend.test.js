import { describe, it, expect, beforeEach } from 'vitest';
import { EventEmitter } from 'node:events';
import app from './src/app.js';
import { storage } from './src/db/storage.js';
import {
  normalizeAndValidateUrl,
  extractRootDomain,
} from './src/controllers/urlUtils.js';
import {
  extractLevel1,
  extractLevel2,
  extractLevel3,
  evaluateCustomRules,
  extractCompanyProfile,
} from './src/controllers/extractors.js';
import { companiesToCsv, companiesToJson } from './src/controllers/exporter.js';
import { RateLimiter } from './src/controllers/rateLimiter.js';

/**
 * Invokes the Express 5 app in-process without opening a TCP port.
 */
function invokeExpress(method, url, body) {
  return new Promise((resolve, reject) => {
    const req = new EventEmitter();
    req.method = method.toUpperCase();
    req.url = url;
    req.originalUrl = url;
    req.headers = { 'content-type': 'application/json' };
    req.body = body;
    req.socket = { remoteAddress: '127.0.0.1' };
    req.connection = req.socket;

    const headers = {};
    let statusCode = 200;
    let settled = false;

    const res = new EventEmitter();
    res.locals = {};
    res.statusCode = 200;
    res.setHeader = (k, v) => {
      headers[k.toLowerCase()] = v;
    };
    res.getHeader = (k) => headers[k.toLowerCase()];
    res.removeHeader = (k) => {
      delete headers[k.toLowerCase()];
    };
    res.status = (code) => {
      statusCode = code;
      res.statusCode = code;
      return res;
    };
    res.json = (payload) => {
      if (settled) return res;
      settled = true;
      resolve({ status: statusCode, body: payload, headers });
      return res;
    };
    res.send = (payload) => {
      if (settled) return res;
      settled = true;
      let parsed = payload;
      if (typeof payload === 'string') {
        try {
          parsed = JSON.parse(payload);
        } catch {
          // Keep raw string
        }
      }
      resolve({ status: statusCode, body: parsed, headers });
      return res;
    };
    res.end = (payload) => {
      if (!settled) {
        settled = true;
        resolve({ status: statusCode, body: payload, headers });
      }
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
      else if (!settled) {
        settled = true;
        resolve({ status: 404, body: { error: 'Not Found' }, headers });
      }
    });
  });
}

const SAMPLE_HTML = `
<!DOCTYPE html>
<html lang="en">
<head>
  <title>NovaCloud Tech | Cloud Infrastructure & AI</title>
  <meta name="description" content="NovaCloud Tech builds scalable Kubernetes and AI automation platforms for European startups." />
  <meta name="keywords" content="cloud, kubernetes, devops, ai" />
  <script src="/_next/static/chunks/main.js"></script>
  <script src="https://js.stripe.com/v3/"></script>
  <script src="https://www.googletagmanager.com/gtag/js"></script>
  <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "name": "NovaCloud Tech",
      "foundingDate": "2021-04-01",
      "email": "hello@novacloud.io",
      "telephone": "+49 30 12345678",
      "address": {
        "@type": "PostalAddress",
        "streetAddress": "Friedrichstrasse 110",
        "addressLocality": "Berlin",
        "addressCountry": "Germany"
      },
      "sameAs": [
        "https://www.linkedin.com/company/novacloud-tech",
        "https://twitter.com/novacloud"
      ]
    }
  </script>
</head>
<body>
  <header>
    <h1>Future-Ready Cloud Platforms</h1>
    <nav>
      <a href="/products">Cloud Engine</a>
      <a href="/contact">Contact Us</a>
    </nav>
  </header>
  <main>
    <p>Headquartered in Berlin, Germany. Founded in 2021, NovaCloud is an enterprise SOC 2 developer-first platform.</p>
    <p>Why NovaCloud is a strong alternative to Heroku and vs Render for high-scale Kubernetes workloads.</p>
    <section class="products">
      <h2>Managed Kubernetes</h2>
      <h2>AI Pipeline Runner</h2>
    </section>
    <article>
      <h2>Announcing NovaMesh 2.0 Edge Orchestrator</h2>
    </article>
    <footer>
      <a href="mailto:sales@novacloud.io">sales@novacloud.io</a>
      <img src="logo@2x.png" alt="logo" />
      <span>© 2026 NovaCloud Tech</span>
    </footer>
  </main>
</body>
</html>
`;

const SAMPLE_PAGES = [
  {
    url: 'https://novacloud.io/',
    statusCode: 200,
    headers: { server: 'cloudflare', 'x-powered-by': 'Express' },
    html: SAMPLE_HTML,
    renderMethod: 'static',
    responseTimeMs: 120,
  },
];

describe('URL Validator & Domain Utils', () => {
  it('normalizes valid domains and rejects invalid or local URLs', () => {
    expect(normalizeAndValidateUrl('novacloud.io')).toEqual({
      valid: true,
      normalizedUrl: 'https://novacloud.io/',
    });
    expect(normalizeAndValidateUrl('http://localhost:3000').valid).toBe(false);
    expect(normalizeAndValidateUrl('http://192.168.1.10').valid).toBe(false);
    expect(normalizeAndValidateUrl('not a valid url').valid).toBe(false);
    expect(extractRootDomain('https://www.novacloud.io/about')).toBe('novacloud.io');
  });
});

describe('Multi-Level Extraction Engine', () => {
  it('extracts Level 1 Basic fields accurately and filters fake asset emails', () => {
    const l1 = extractLevel1(SAMPLE_PAGES);
    expect(l1.companyName).toBe('NovaCloud Tech');
    expect(l1.domain).toBe('novacloud.io');
    expect(l1.contactInfo.emails).toContain('hello@novacloud.io');
    expect(l1.contactInfo.emails).toContain('sales@novacloud.io');
    expect(l1.contactInfo.emails.some((e) => e.endsWith('.png'))).toBe(false);
    expect(l1.contactInfo.phones).toContain('+49 30 12345678');
    expect(l1.contactInfo.contactPageUrl).toBe('https://novacloud.io/contact');
  });

  it('extracts Level 2 Medium fields (socials, address, overview, industry)', () => {
    const l2 = extractLevel2(SAMPLE_PAGES);
    expect(l2.extendedContact.socialLinks.linkedin).toContain('linkedin.com/company/novacloud-tech');
    expect(l2.extendedContact.socialLinks.twitter).toContain('twitter.com/novacloud');
    expect(l2.extendedContact.addresses[0]).toContain('Friedrichstrasse 110');
    expect(l2.overview.foundedYear).toBe(2021);
    expect(l2.overview.operationalStatus).toBe('active');
    expect(l2.leadGen.productsOrServices).toContain('Cloud Engine');
    expect(l2.leadGen.industries).toContain('Cloud Computing & Infrastructure');
  });

  it('extracts Level 3 Advanced fields (tech stack, projects, competitors, positioning)', async () => {
    const l2 = extractLevel2(SAMPLE_PAGES);
    const l3 = await extractLevel3(SAMPLE_PAGES, l2, false);
    const techNames = l3.techStack ? l3.techStack : l3.technical.techStack.map((t) => t.name);
    expect(techNames).toEqual(
      expect.arrayContaining(['Next.js', 'Stripe', 'Google Analytics', 'Cloudflare', 'Node.js / Express']),
    );
    expect(l3.technical.currentProjects).toContain('Announcing NovaMesh 2.0 Edge Orchestrator');
    expect(l3.competitive.competitors).toEqual(expect.arrayContaining(['Heroku', 'Render']));
    expect(l3.competitive.marketPositioning.signals.length).toBeGreaterThan(0);
  });

  it('evaluates custom CSS, XPath, and Regex rules', () => {
    const custom = evaluateCustomRules(SAMPLE_HTML, [
      { name: 'headline', type: 'css', pattern: 'h1', attribute: 'text' },
      { name: 'keywords', type: 'xpath', pattern: "//meta[@name='keywords']/@content" },
      { name: 'copyright', type: 'regex', pattern: '©\\s*(20\\d{2})' },
    ]);
    expect(custom).toEqual({
      headline: 'Future-Ready Cloud Platforms',
      keywords: 'cloud, kubernetes, devops, ai',
      copyright: '2026',
    });
  });

  it('assembles full profile and exports clean CSV and JSON', async () => {
    const profile = await extractCompanyProfile(SAMPLE_PAGES, {
      level: 3,
      enableEnrichment: false,
      customRules: [{ name: 'headline', type: 'css', pattern: 'h1' }],
    });
    const csv = companiesToCsv([profile]);
    expect(csv).toContain('Company Name,Website URL,Domain');
    expect(csv).toContain('NovaCloud Tech,https://novacloud.io/,novacloud.io');
    expect(csv).toContain('Custom: headline');

    const json = JSON.parse(companiesToJson([profile]));
    expect(json).toHaveLength(1);
    expect(json[0].companyName).toBe('NovaCloud Tech');
  });
});

describe('RateLimiter', () => {
  it('rotates user agents and proxies deterministically', () => {
    const limiter = new RateLimiter(0, ['http://proxy1:8080', 'http://proxy2:8080']);
    expect(limiter.nextProxy()).toBe('http://proxy1:8080');
    expect(limiter.nextProxy()).toBe('http://proxy2:8080');
    expect(limiter.nextProxy()).toBe('http://proxy1:8080');
    expect(limiter.nextUserAgent()).toContain('Mozilla/5.0');
  });
});

describe('Express REST API', () => {
  beforeEach(() => {
    storage.clearMemoryForTests();
  });

  it('returns health status', async () => {
    const res = await invokeExpress('GET', '/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('unicraft-company-scraper-api');
  });

  it('validates invalid job creation payloads', async () => {
    const res = await invokeExpress('POST', '/api/jobs', { inputType: 'query', query: '' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/query/i);

    const res2 = await invokeExpress('POST', '/api/jobs', { inputType: 'urls', seedUrls: [] });
    expect(res2.status).toBe(400);
    expect(res2.body.error).toMatch(/seed URL/i);
  });

  it('validates URL formatting without network reachability check', async () => {
    const res = await invokeExpress('POST', '/api/validate-urls', {
      urls: ['https://example.com', 'http://localhost:9000', 'bad url'],
      checkReachability: false,
    });
    expect(res.status).toBe(200);
    expect(res.body.results).toHaveLength(3);
    expect(res.body.results[0].validFormat).toBe(true);
    expect(res.body.results[1].validFormat).toBe(false);
    expect(res.body.results[2].validFormat).toBe(false);
  });

  it('creates, lists, toggles, and deletes scheduled jobs', async () => {
    const bad = await invokeExpress('POST', '/api/schedules', {
      name: 'Invalid',
      cronExpression: 'bad-cron',
      config: { inputType: 'urls', seedUrls: ['https://example.com'] },
    });
    expect(bad.status).toBe(400);

    const created = await invokeExpress('POST', '/api/schedules', {
      name: 'Hourly Tech Scrape',
      cronExpression: '0 * * * *',
      config: { inputType: 'urls', seedUrls: ['https://example.com'], level: 2 },
    });
    expect(created.status).toBe(201);
    const id = created.body.schedule.id;

    const list = await invokeExpress('GET', '/api/schedules');
    expect(list.status).toBe(200);
    expect(list.body.schedules).toHaveLength(1);

    const toggled = await invokeExpress('PATCH', `/api/schedules/${id}/toggle`);
    expect(toggled.status).toBe(200);
    expect(toggled.body.schedule.enabled).toBe(false);

    const del = await invokeExpress('DELETE', `/api/schedules/${id}`);
    expect(del.status).toBe(200);
    expect(del.body.deleted).toBe(true);
  });
});
