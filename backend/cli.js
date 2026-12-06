#!/usr/bin/env node
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startScrapeJob } from './src/controllers/jobController.js';
import { companiesToCsv, companiesToJson } from './src/controllers/exporter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '.env') });

function printHelp() {
  console.log(`
Unicraft Company Discovery & Web Scraping CLI

Usage:
  node cli.js --urls "https://vercel.com,https://supabase.com" [options]
  node cli.js --query "cloud computing startups in Europe" [options]
  node cli.js --config scraper.config.example.json --urls "https://stripe.com"

Options:
  --query <text>           Search query to discover company websites
  --urls <csv-or-list>     Comma-separated seed URLs
  --level <1|2|3>          Extraction level: 1=Basic, 2=Medium, 3=Advanced (default: 3)
  --render <mode>          Render mode: auto | static | dynamic (default: auto)
  --max-companies <n>      Max companies to process (default: 10)
  --max-pages <n>          Max internal pages per company (default: 3)
  --delay <ms>             Per-domain request delay in ms (default: 600)
  --config <path>          JSON config file with customRules / scraper options
  --format <json|csv>      Output format (default: json)
  --output <path>          Write exported data to file
  --help                   Show this help message
`);
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const key = token.slice(2);
    if (key === 'help') {
      args.help = true;
      continue;
    }
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[key] = next;
      i += 1;
    } else {
      args[key] = true;
    }
  }
  return args;
}

async function runCli() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || (!args.query && !args.urls && !args.config)) {
    printHelp();
    process.exit(args.help ? 0 : 1);
  }

  let fileConfig = {};
  if (typeof args.config === 'string') {
    const cfgPath = path.resolve(process.cwd(), args.config);
    fileConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  }

  const inputType = args.query
    ? 'query'
    : args.urls
      ? 'urls'
      : fileConfig.inputType || 'urls';

  const config = {
    ...fileConfig,
    inputType,
    query: typeof args.query === 'string' ? args.query : fileConfig.query,
    seedUrls:
      typeof args.urls === 'string'
        ? args.urls.split(',').map((u) => u.trim()).filter(Boolean)
        : fileConfig.seedUrls,
    level: args.level ? Number(args.level) : fileConfig.level ?? 3,
    renderMode: typeof args.render === 'string' ? args.render : fileConfig.renderMode ?? 'auto',
    maxCompanies: args['max-companies']
      ? Number(args['max-companies'])
      : fileConfig.maxCompanies ?? 10,
    maxInternalPages: args['max-pages']
      ? Number(args['max-pages'])
      : fileConfig.maxInternalPages ?? 3,
    delayMs: args.delay ? Number(args.delay) : fileConfig.delayMs ?? 600,
  };

  const job = await startScrapeJob(config, { wait: true });
  const format = String(args.format || 'json').toLowerCase();
  const formatted =
    format === 'csv' ? companiesToCsv(job.results) : companiesToJson(job.results);

  if (typeof args.output === 'string') {
    const outPath = path.resolve(process.cwd(), args.output);
    fs.writeFileSync(outPath, formatted, 'utf8');
    console.log(`\nSaved ${job.results.length} company record(s) to ${outPath}`);
  } else {
    console.log('\n--- SCRAPED OUTPUT ---');
    console.log(formatted);
  }

  console.log(
    `\nSummary: status=${job.status}, succeeded=${job.stats.succeeded}, failed=${job.stats.failed}`,
  );
  process.exit(0);
}

runCli().catch((err) => {
  console.error('CLI error:', err);
  process.exit(1);
});
