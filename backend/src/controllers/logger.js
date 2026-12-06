import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOG_FILE = path.resolve(__dirname, '../../scraper.log');

class ScraperLogger extends EventEmitter {
  log(jobId, level, message, url) {
    const entry = {
      id: crypto.randomUUID(),
      jobId,
      level,
      message,
      url,
      timestamp: new Date().toISOString(),
    };

    try {
      fs.appendFileSync(LOG_FILE, `${JSON.stringify(entry)}\n`, 'utf8');
    } catch {
      // Do not fail job execution if disk logging is restricted
    }

    const prefix = `[${entry.timestamp}] [${level.toUpperCase()}] [job:${String(jobId).slice(0, 8)}]`;
    if (level === 'error') {
      console.error(`${prefix} ${message}${url ? ` (${url})` : ''}`);
    } else if (level === 'warn') {
      console.warn(`${prefix} ${message}${url ? ` (${url})` : ''}`);
    } else {
      console.log(`${prefix} ${message}${url ? ` (${url})` : ''}`);
    }

    this.emit('log', entry);
    this.emit(`job:${jobId}:log`, entry);
    return entry;
  }

  info(jobId, message, url) {
    return this.log(jobId, 'info', message, url);
  }

  warn(jobId, message, url) {
    return this.log(jobId, 'warn', message, url);
  }

  error(jobId, message, url) {
    return this.log(jobId, 'error', message, url);
  }

  success(jobId, message, url) {
    return this.log(jobId, 'success', message, url);
  }

  readRecentLogs(limit = 100) {
    try {
      if (!fs.existsSync(LOG_FILE)) return [];
      const lines = fs
        .readFileSync(LOG_FILE, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean);
      return lines
        .slice(-limit)
        .reverse()
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return null;
          }
        })
        .filter(Boolean);
    } catch {
      return [];
    }
  }
}

export const logger = new ScraperLogger();
