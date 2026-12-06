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
    if (!fs.existsSync(STORE_FILE)) return;
    const parsed = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
    memoryStore.jobs = Array.isArray(parsed.jobs) ? parsed.jobs : [];
    memoryStore.schedules = Array.isArray(parsed.schedules) ? parsed.schedules : [];
    memoryStore.companies = Array.isArray(parsed.companies) ? parsed.companies : [];
  } catch {
    memoryStore.jobs = [];
    memoryStore.schedules = [];
    memoryStore.companies = [];
  }
}

function persistLocalStore() {
  try {
    const tmpFile = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(memoryStore, null, 2), 'utf8');
    fs.renameSync(tmpFile, STORE_FILE);
  } catch {
  }
}

function upsertLocalItem(collectionName, item) {
  loadLocalStore();
  const list = memoryStore[collectionName];
  const idx = list.findIndex((entry) => entry.id === item.id);
  const copy = structuredClone(item);
  if (idx >= 0) {
    list[idx] = copy;
  } else {
    list.unshift(copy);
  }
  persistLocalStore();
  return item;
}

function deleteLocalItem(collectionName, id) {
  loadLocalStore();
  const before = memoryStore[collectionName].length;
  memoryStore[collectionName] = memoryStore[collectionName].filter((entry) => entry.id !== id);
  persistLocalStore();
  return memoryStore[collectionName].length < before;
}

function sortByCreatedDesc(items) {
  return [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const storage = {
  async listJobs() {
    if (isMongoConnected()) {
      return ScrapeJobModel.find({}, { logs: { $slice: -50 } }).sort({ createdAt: -1 }).lean();
    }
    loadLocalStore();
    return sortByCreatedDesc(memoryStore.jobs);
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
      await ScrapeJobModel.findOneAndUpdate({ id: job.id }, job, { upsert: true, new: true });
      return job;
    }
    return upsertLocalItem('jobs', job);
  },

  async deleteJob(id) {
    if (isMongoConnected()) {
      const res = await ScrapeJobModel.deleteOne({ id });
      await CompanyProfileModel.deleteMany({ jobId: id });
      return res.deletedCount > 0;
    }
    const deleted = deleteLocalItem('jobs', id);
    if (deleted) {
      memoryStore.companies = memoryStore.companies.filter((c) => c.jobId !== id);
      persistLocalStore();
    }
    return deleted;
  },

  async saveCompanies(jobId, companies) {
    if (!companies || companies.length === 0) return;
    const docs = companies.map((c) => ({ ...c, jobId }));
    if (isMongoConnected()) {
      for (const doc of docs) {
        await CompanyProfileModel.findOneAndUpdate({ id: doc.id }, doc, { upsert: true });
      }
      return;
    }
    for (const doc of docs) {
      upsertLocalItem('companies', doc);
    }
  },

  async listCompanies(filters = {}) {
    const items = isMongoConnected()
      ? await CompanyProfileModel.find({}).lean()
      : (loadLocalStore(), [...memoryStore.companies]);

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
      if (industry && !(c.leadGen?.industry || '').toLowerCase().includes(industry)) return false;
      if (tech) {
        const stack = (c.technical?.techStack || []).map((t) => t.name.toLowerCase()).join(' ');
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
    return sortByCreatedDesc(memoryStore.schedules);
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
    return upsertLocalItem('schedules', schedule);
  },

  async deleteSchedule(id) {
    if (isMongoConnected()) {
      const res = await ScheduleModel.deleteOne({ id });
      return res.deletedCount > 0;
    }
    return deleteLocalItem('schedules', id);
  },

  clearMemoryForTests() {
    memoryStore.jobs = [];
    memoryStore.schedules = [];
    memoryStore.companies = [];
    storeLoaded = true;
  },
};
