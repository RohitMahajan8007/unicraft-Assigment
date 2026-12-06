# Unicraft Scout — Company Discovery & Multi-Level Web Scraping Tool

A full-stack **React + Node.js (Express)** company discovery and multi-level web scraping application built for the **Unicraft Tech – Full Stack Engineer** assignment.

Given either a **natural-language search query** (e.g., `"cloud computing startups in Europe"`) or a **set of seed URLs**, the tool validates reachability, crawls company websites (including internal pages and paginated listings), extracts structured **Level 1 (Basic)**, **Level 2 (Medium)**, and **Level 3 (Advanced)** intelligence, supports **custom CSS/XPath/Regex rules**, streams real-time progress via **Server-Sent Events (SSE)**, and exports results to **JSON** and **CSV**.

---

## Implemented Features & Extraction Levels

### Core (Minimal) Requirements
- **Input Handling & Validation:**
  - Accepts either a **search query** or a list of **seed URLs** (via Web UI, REST API, or CLI).
  - Validates URL formatting, blocks local/private SSRF targets, and checks live HTTP reachability (`HEAD` with `GET` fallback).
- **Level 1 — Basic Data Extraction:**
  - Company Name (JSON-LD `Organization.name`, `og:site_name`, `<title>`, `<h1>`, domain fallback)
  - Website URL & canonical domain
  - Basic Contact Information: Email addresses (`mailto:` + regex with asset/placeholder filtering), Phone numbers (`tel:` + formatted phone regex), and Contact Page URL
- **Structured Output & Error Handling:**
  - Exportable **JSON** and **CSV** (RFC-4180 compliant) outputs.
  - Graceful error handling for timeouts, HTTP 4xx/5xx, DNS failures, and malformed HTML without interrupting batch jobs.

### Optional Enhancements Implemented
1. **Level 2 — Medium Data Extraction (Enhanced Details):**
   - Social media profiles (LinkedIn, Twitter/X, GitHub, Facebook, Instagram, YouTube)
   - Physical addresses (`<address>`, JSON-LD `PostalAddress`) and locations
   - Company overview: tagline, meta/OG description, founded year, operational status & HTTP status
   - Lead-generation specifics: primary products/services and industry/market sector classification
2. **Level 3 — Advanced Data Extraction (Comprehensive Insights):**
   - **Tech Stack Fingerprinting:** Detects 35+ frontend, backend, CMS, analytics, payment, and infrastructure technologies from HTML, scripts, and HTTP response headers.
   - **Current Projects & Focus Areas:** Extracted from project/blog/case-study sections and domain keywords.
   - **Competitive Landscape:** Extracts mentioned competitors (`vs`, `alternative to`, `compare with`) and classifies market positioning signals.
   - **Data Enrichment:** Optional GitHub Organization public API enrichment (public repos, followers, org bio) when a company's GitHub profile is discovered.
3. **Dynamic Content Handling:**
   - Supports `static`, `dynamic` (headless browser via `playwright-core` using system Chrome/Edge or Chromium), and `auto` (fast static fetch with automatic headless browser fallback for unhydrated SPAs/soft-blocks).
4. **Pagination & Internal URL Discovery:**
   - Crawls relevant internal company pages (`/about`, `/contact`, `/products`, `/services`, `/blog`, `/sitemap.xml`) up to configurable limits.
   - Follows `rel="next"` / `"Next"` pagination on directory/search pages.
5. **Customization & Flexibility:**
   - Custom **CSS Selector**, **XPath**, and **Regex** extraction rules configurable via the Web UI, JSON config file (`backend/scraper.config.example.json`), or REST API.
   - Full-featured **CLI** (`backend/cli.js`) in addition to the React Web Dashboard.
6. **Rate Limiting & Proxy Handling:**
   - Per-domain jittered request pacing (`delayMs`), User-Agent rotation, bounded concurrency, exponential-backoff retries, and optional HTTP/HTTPS proxy rotation (`undici` `ProxyAgent`).
7. **Web Dashboard, Real-Time Monitoring & Scheduler:**
   - React + Tailwind CSS dashboard (`frontend/`) with live SSE progress bar, summary stats, color-coded live logs, error inspector, searchable Company Directory, Company Intel Modal, and a `node-cron` recurring job scheduler.
8. **Testing & Logging:**
   - Structured JSON file logging (`backend/scraper.log`) + live UI stream.
   - Automated Vitest suites for both backend and frontend runnable via a single command.

---

## Project Structure

```text
unicraft/
├── package.json                      # Root scripts (test, build, cli, dev)
├── README.md
├── backend/
│   ├── package.json
│   ├── server.js                     # Express server + DB + scheduler bootstrap
│   ├── cli.js                        # Standalone CLI tool
│   ├── backend.test.js               # Backend unit & API tests (Vitest)
│   ├── scraper.config.example.json   # Sample custom rules & crawler config
│   ├── sample-output.json            # Real generated Level 3 JSON output
│   ├── sample-output.csv             # Real generated Level 3 CSV output
│   ├── .env.example
│   └── src/
│       ├── app.js                    # Express 5 app & middleware
│       ├── db/
│       │   ├── connectDb.js          # MongoDB connector with JSON fallback
│       │   └── storage.js            # Unified persistence repository
│       ├── models/
│       │   ├── scrapeJobModel.js
│       │   ├── scheduleModel.js
│       │   └── companyProfileModel.js
│       ├── controllers/
│       │   ├── jobController.js      # Job runner, SSE stream, export & API handlers
│       │   ├── scheduleController.js # node-cron recurring scheduler
│       │   ├── discovery.js          # Search query, pagination & internal crawler
│       │   ├── fetcher.js            # Static HTTP + Playwright headless fetcher
│       │   ├── extractors.js         # Level 1-3 extractors + CSS/XPath/Regex engine
│       │   ├── urlUtils.js           # URL validation & reachability checker
│       │   ├── rateLimiter.js        # Domain rate limiting, UA & proxy rotation
│       │   ├── exporter.js           # JSON & RFC-4180 CSV serializer
│       │   └── logger.js             # Structured file & event logger
│       └── routers/
│           ├── scrapeRouter.js
│           └── scheduleRouter.js
└── frontend/
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── App.test.tsx              # Frontend Vitest + RTL tests
        ├── api/client.ts
        ├── types/scraper.ts
        └── components/
            ├── Header.tsx
            ├── JobForm.tsx
            ├── JobMonitor.tsx
            ├── ResultsTable.tsx
            ├── CompanyModal.tsx
            ├── SchedulerPanel.tsx
            └── JobsHistory.tsx
```

---

## Setup & Execution Instructions

### Prerequisites
- **Node.js** `>= 20` (verified on `v24.12.0`)
- **npm** `>= 10`
- *(Optional)* MongoDB (`MONGO_URI` in `backend/.env`) — if MongoDB is not running, the backend automatically persists data to `backend/scraper-store.json`.
- *(Optional)* Google Chrome or Microsoft Edge installed for `dynamic` / `auto` Playwright headless rendering.

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Configure Environment (Optional)
```bash
cp backend/.env.example backend/.env
```
Available environment variables:
- `PORT` (default `5000`)
- `MONGO_URI` (optional; falls back to `local-json` if unreachable)
- `SERPAPI_KEY` (optional; falls back to built-in DuckDuckGo/Bing HTML discovery)
- `GITHUB_TOKEN` (optional; increases GitHub API rate limits for Level 3 org enrichment)
- `DEFAULT_PROXY_URL` / `BROWSER_EXECUTABLE_PATH` (optional)

### 3. Run the Full-Stack Application
Start the backend API server (port `5000`) and React frontend dev server (port `5173`) in two terminals:

**Terminal 1 (Backend):**
```bash
npm run dev:backend
```

**Terminal 2 (Frontend):**
```bash
npm run dev:frontend
```
Then open `http://localhost:5173` in your browser.

### 4. Run via CLI
```bash
# Scrape seed URLs using Level 3 extraction + custom rules config
node backend/cli.js --urls "https://vercel.com,https://supabase.com" --config backend/scraper.config.example.json --format json --output backend/sample-output.json

# Export CSV directly
node backend/cli.js --urls "https://vercel.com,https://supabase.com" --level 3 --format csv --output backend/sample-output.csv

# Discover companies from a search query
node backend/cli.js --query "cloud computing startups in Europe" --max-companies 5 --level 2
```

---

## Running Tests

Run both backend and frontend automated test suites with a single command from the root directory:

```bash
npm test
```

---

## Sample Output

Real outputs generated by running the tool against live company websites (`vercel.com` and `supabase.com`) are included in the repository:
- [`backend/sample-output.json`](backend/sample-output.json)
- [`backend/sample-output.csv`](backend/sample-output.csv)

---

## Design Decisions & Assumptions
1. **Zero-Friction Persistence:** Mongoose schemas are defined for MongoDB, while `connectDb.js` + `storage.js` automatically fall back to an atomic local JSON store (`scraper-store.json`) if MongoDB is unavailable so reviewers can run the entire stack immediately without database setup.
2. **Hybrid Static + Dynamic Rendering (`auto` mode):** Most marketing pages can be parsed rapidly with static HTTP + `cheerio`. When an unhydrated SPA shell (`#root` / `#__next` with minimal text) or soft-block is detected, `fetcher.js` automatically retries via `playwright-core`.
3. **Keyless Search Discovery:** Search queries work out of the box via DuckDuckGo HTML + Bing fallback (filtering out social/aggregator noise domains), with optional `SERPAPI_KEY` support for higher-volume production discovery.
4. **Express 5 + In-Process Testability:** Backend API tests invoke Express 5 directly alongside extractor/validator unit tests so `npm test` runs fast and deterministically in restricted environments.
5. **Respectful Crawling:** Domain-level rate limiting with human-like delay jitter, bounded concurrency, and internal crawl caps (`maxInternalPages`) prevent overwhelming target sites.
