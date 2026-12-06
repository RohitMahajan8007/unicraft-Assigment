import fs from 'node:fs';
import { ProxyAgent } from 'undici';
import * as cheerio from 'cheerio';
import { sleep } from './rateLimiter.js';

const BROWSER_CANDIDATES = [
  process.env.BROWSER_EXECUTABLE_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

function findBrowserExecutable() {
  for (const candidate of BROWSER_CANDIDATES) {
    try {
      if (candidate && fs.existsSync(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore permission errors checking candidate paths
    }
  }
  return undefined;
}

function isSpaOrBlockedShell(html, statusCode) {
  if (!html || html.trim().length < 200) return true;
  if (statusCode === 403 || statusCode === 429) return true;
  const $ = cheerio.load(html);
  const textLen = $('body').text().replace(/\s+/g, ' ').trim().length;
  const hasRootMount =
    $('#root').length > 0 || $('#app').length > 0 || $('#__next').length > 0;
  // Typical unhydrated React/Vue/Next shell with almost no visible text
  if (hasRootMount && textLen < 120) return true;
  if (textLen < 80 && $('script').length > 2) return true;
  return false;
}

export async function fetchStaticPage(url, options = {}) {
  const {
    timeoutMs = 15000,
    retries = 2,
    rateLimiter,
    userAgent,
    proxyUrl,
  } = options;

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (rateLimiter) {
      await rateLimiter.waitForDomain(url);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const startedAt = Date.now();

    try {
      const ua = userAgent || rateLimiter?.nextUserAgent() || 'Mozilla/5.0';
      const activeProxy =
        proxyUrl || rateLimiter?.nextProxy() || process.env.DEFAULT_PROXY_URL;
      const fetchOptions = {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': ua,
          Accept:
            'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'Cache-Control': 'no-cache',
        },
      };

      if (activeProxy) {
        fetchOptions.dispatcher = new ProxyAgent(activeProxy);
      }

      const response = await fetch(url, fetchOptions);
      const contentType = response.headers.get('content-type') || '';
      const html = await response.text();
      const headersObj = {};
      response.headers.forEach((value, key) => {
        headersObj[key.toLowerCase()] = value;
      });

      return {
        url: response.url || url,
        statusCode: response.status,
        contentType,
        headers: headersObj,
        html,
        renderMethod: 'static',
        responseTimeMs: Date.now() - startedAt,
      };
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await sleep(400 * (attempt + 1));
      }
    } finally {
      clearTimeout(timer);
    }
  }

  const msg =
    lastError instanceof Error
      ? lastError.name === 'AbortError'
        ? `Request timed out after ${timeoutMs}ms`
        : lastError.message
      : 'Static fetch failed';
  throw new Error(msg);
}

export async function fetchDynamicPage(url, options = {}) {
  const {
    timeoutMs = 20000,
    rateLimiter,
    userAgent,
    proxyUrl,
    waitSelector,
  } = options;

  if (rateLimiter) {
    await rateLimiter.waitForDomain(url);
  }

  const { chromium } = await import('playwright-core');
  const executablePath = findBrowserExecutable();
  const activeProxy =
    proxyUrl || rateLimiter?.nextProxy() || process.env.DEFAULT_PROXY_URL;
  const startedAt = Date.now();

  let browser;
  try {
    const launchOpts = {
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    };
    if (executablePath) {
      launchOpts.executablePath = executablePath;
    }
    if (activeProxy) {
      launchOpts.proxy = { server: activeProxy };
    }

    browser = await chromium.launch(launchOpts);
    const context = await browser.newContext({
      userAgent:
        userAgent ||
        rateLimiter?.nextUserAgent() ||
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      viewport: { width: 1366, height: 768 },
    });

    const page = await context.newPage();
    page.setDefaultTimeout(timeoutMs);

    const response = await page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: timeoutMs,
    });

    // Wait briefly for JS hydration and optional selector
    await page
      .waitForLoadState('networkidle', { timeout: Math.min(6000, timeoutMs) })
      .catch(() => {});

    if (waitSelector) {
      await page
        .waitForSelector(waitSelector, { timeout: Math.min(4000, timeoutMs) })
        .catch(() => {});
    }

    const html = await page.content();
    const finalUrl = page.url() || url;
    const statusCode = response ? response.status() : 200;
    const headers = response ? response.headers() : {};

    await context.close();
    return {
      url: finalUrl,
      statusCode,
      contentType: headers['content-type'] || 'text/html',
      headers,
      html,
      renderMethod: 'dynamic',
      responseTimeMs: Date.now() - startedAt,
    };
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }
}

/**
 * Fetches a page using static, dynamic, or auto (static with Playwright fallback for SPAs).
 */
export async function fetchPage(url, options = {}) {
  const mode = options.renderMode || 'auto';

  if (mode === 'dynamic') {
    return fetchDynamicPage(url, options);
  }

  const staticRes = await fetchStaticPage(url, options);
  if (mode === 'static') {
    return staticRes;
  }

  // Auto mode: upgrade to headless browser when page is SPA shell or soft-blocked
  if (isSpaOrBlockedShell(staticRes.html, staticRes.statusCode)) {
    try {
      const dynamicRes = await fetchDynamicPage(url, options);
      if (dynamicRes.html && dynamicRes.html.length > staticRes.html.length) {
        return dynamicRes;
      }
    } catch {
      // Keep static result if headless browser is unavailable in this environment
    }
  }

  return staticRes;
}
