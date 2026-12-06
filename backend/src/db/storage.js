import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMongoConnected } from './connectDb.js';
import { ScrapeJobModel } from '../models/scrapeJobModel.js';
import { ScheduleModel } from '../models/scheduleModel.js';
import { CompanyProfileModel } from '../models/companyProfileModel.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORE_FILE = path.resolve(__dirname, '../../scraper-store.json');

const memoryStore = {
  jobs: [],
  schedules: [],
  companies: [],
};

let storeLoaded = false;

function loadLocalStore() {
  if (storeLoaded) return;
  storeLoaded = true;
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      memoryStore.jobs = Array.isArray(parsed.jobs) ? parsed.jobs : [];
      memoryStore.schedules = Array.isArray(parsed.schedules) ? parsed.schedules : [];
      memoryStore.companies = Array.isArray(parsed.companies) ? parsed.companies : [];
    }
  } catch {
    // Start with clean store if JSON is corrupted
  }
}

function persistLocalStore() {
  try {
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(memoryStore, null, 2), 'utf8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch {
    // Ignore write failures in read-only test environments
  }
}

export const storage = {
  async listJobs() {
    if (isMongoConnected()) {
      return ScrapeJobModel.find({}, { logs: { $slice: -50 } })
        .sort({ createdAt: -1 })
        .lean();
    }
    loadLocalStore();
    return [...memoryStore.jobs].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  },

  async getJob(id) {
    if (isMongoConnected()) {
      return ScrapeJobModel.findOne({ id }).lean();
    }
    loadLocalStore();
    return memoryStore.jobs.find((j) => j.id === id) ?? null;
  },

  async saveJob(job) {
    if (isMongoConnected()) {
      await ScrapeJobModel.findOneAndUpdate({ id: job.id }, job, {
        upsert: true,
        new: true,
      });
      return job;
    }
    loadLocalStore();
    const idx = memoryStore.jobs.findIndex((j) => j.id === job.id);
    if (idx >= 0) {
      memoryStore.jobs[idx] = structuredClone(job);
    } else {
      memoryStore.jobs.unshift(structuredClone(job));
    }
    persistLocalStore();
    return job;
  },

  async deleteJob(id) {
    if (isMongoConnected()) {
      const res = await ScrapeJobModel.deleteOne({ id });
      await CompanyProfileModel.deleteMany({ jobId: id });
      return res.deletedCount > 0;
    }
    loadLocalStore();
    const before = memoryStore.jobs.length;
    memoryStore.jobs = memoryStore.jobs.filter((j) => j.id !== id);
    memoryStore.companies = memoryStore.companies.filter((c) => c.jobId !== id);
    persistLocalStore();
    return memoryStore.jobs.length < before;
  },

  async saveCompanies(jobId, companies) {
    if (!companies || companies.length === 0) return;
    const docs = companies.map((c) => ({ ...c, jobId }));
    if (isMongoConnected()) {
      for (const doc of docs) {
        await CompanyProfileModel.findOneAndUpdate({ id: doc.id }, doc, {
          upsert: true,
        });
      }
      return;
    }
    loadLocalStore();
    for (const doc of docs) {
      const idx = memoryStore.companies.findIndex((c) => c.id === doc.id);
      if (idx >= 0) {
        memoryStore.companies[idx] = structuredClone(doc);
      } else {
        memoryStore.companies.unshift(structuredClone(doc));
      }
    }
    persistLocalStore();
  },

  async listCompanies(filters = {}) {
    let items;
    if (isMongoConnected()) {
      items = await CompanyProfileModel.find({}).lean();
    } else {
      loadLocalStore();
      items = [...memoryStore.companies];
    }

    const q = (filters.search || '').trim().toLowerCase();
    const industry = (filters.industry || '').trim().toLowerCase();
    const tech = (filters.tech || '').trim().toLowerCase();
    const jobId = (filters.jobId || '').trim();

    return items.filter((c) => {
      if (jobId && c.jobId !== jobId) return false;
      if (q) {
        const hay = [
          c.companyName,
          c.domain,
          c.websiteUrl,
          c.overview?.description,
          c.leadGen?.industry,
          ...(c.contactInfo?.emails || []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (industry) {
        const ind = (c.leadGen?.industry || '').toLowerCase();
        if (!ind.includes(industry)) return false;
      }
      if (tech) {
        const stack = (c.technical?.techStack || [])
          .map((t) => t.name.toLowerCase())
          .join(' ');
        if (!stack.includes(tech)) return false;
      }
      return true;
    });
  },

  async listSchedules() {
    if (isMongoConnected()) {
      return ScheduleModel.find({}).sort({ createdAt: -1 }).lean();
    }
    loadLocalStore();
    return [...memoryStore.schedules].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  },

  async getSchedule(id) {
    if (isMongoConnected()) {
      return ScheduleModel.findOne({ id }).lean();
    }
    loadLocalStore();
    return memoryStore.schedules.find((s) => s.id === id) ?? null;
  },

  async saveSchedule(schedule) {
    if (isMongoConnected()) {
      await ScheduleModel.findOneAndUpdate({ id: schedule.id }, schedule, {
        upsert: true,
        new: true,
      });
      return schedule;
    }
    loadLocalStore();
    const idx = memoryStore.schedules.findIndex((s) => s.id === schedule.id);
    if (idx >= 0) {
      memoryStore.schedules[idx] = structuredClone(schedule);
    } else {
      memoryStore.schedules.unshift(structuredClone(schedule));
    }
    persistLocalStore();
    return schedule;
  },

  async deleteSchedule(id) {
    if (isMongoConnected()) {
      const res = await ScheduleModel.deleteOne({ id });
      return res.deletedCount > 0;
    }
    loadLocalStore();
    const before = memoryStore.schedules.length;
    memoryStore.schedules = memoryStore.schedules.filter((s) => s.id !== id);
    persistLocalStore();
    return memoryStore.schedules.length < before;
  },

  clearMemoryForTests() {
    memoryStore.jobs = [];
    memoryStore.schedules = [];
    memoryStore.companies = [];
    storeLoaded = true;
  },
};
