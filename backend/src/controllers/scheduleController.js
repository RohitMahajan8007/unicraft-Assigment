import crypto from 'node:crypto';
import cron from 'node-cron';
import { storage } from '../db/storage.js';
import {
  normalizeScraperConfig,
  startScrapeJob,
  validateScraperConfig,
} from './jobController.js';

const activeTasks = new Map();

function stopTask(id) {
  const existing = activeTasks.get(id);
  if (existing) {
    existing.stop();
    activeTasks.delete(id);
  }
}

async function runAndRecordSchedule(schedule, prefix) {
  const job = await startScrapeJob(schedule.config, {
    name: `[${prefix}] ${schedule.name}`,
    scheduleId: schedule.id,
  });
  schedule.lastRunAt = new Date().toISOString();
  schedule.lastJobId = job.id;
  await storage.saveSchedule(schedule);
  return job;
}

function armSchedule(schedule) {
  stopTask(schedule.id);
  if (!schedule.enabled || !cron.validate(schedule.cronExpression)) return;

  const task = cron.schedule(schedule.cronExpression, async () => {
    try {
      const latest = await storage.getSchedule(schedule.id);
      if (!latest || !latest.enabled) return;
      await runAndRecordSchedule(latest, 'Scheduled');
    } catch (err) {
      console.error(`[Scheduler] Failed running schedule ${schedule.id}:`, err);
    }
  });

  activeTasks.set(schedule.id, task);
}

export async function restoreSchedules() {
  const schedules = await storage.listSchedules();
  for (const s of schedules) {
    if (s.enabled) armSchedule(s);
  }
  return schedules.length;
}

export async function listSchedulesHandler(_req, res) {
  const schedules = await storage.listSchedules();
  return res.json({ schedules });
}

export async function createScheduleHandler(req, res) {
  const { name, cronExpression, config, enabled = true } = req.body || {};
  const expr = String(cronExpression || '').trim();

  if (!expr || !cron.validate(expr)) {
    return res.status(400).json({
      error:
        'Invalid cron expression. Example: "0 * * * *" (hourly) or "*/15 * * * *" (every 15 mins).',
    });
  }

  const normalizedConfig = normalizeScraperConfig(config || {});
  const validationError = validateScraperConfig(normalizedConfig);
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  const schedule = {
    id: crypto.randomUUID(),
    name: String(name || '').trim() || `Scheduled Scrape (${expr})`,
    cronExpression: expr,
    enabled: Boolean(enabled),
    config: normalizedConfig,
    createdAt: new Date().toISOString(),
  };

  await storage.saveSchedule(schedule);
  armSchedule(schedule);
  return res.status(201).json({ schedule });
}

export async function toggleScheduleHandler(req, res) {
  const schedule = await storage.getSchedule(req.params.id);
  if (!schedule) return res.status(404).json({ error: 'Schedule not found' });

  schedule.enabled = !schedule.enabled;
  await storage.saveSchedule(schedule);
  armSchedule(schedule);
  return res.json({ schedule });
}

export async function triggerScheduleHandler(req, res) {
  const schedule = await storage.getSchedule(req.params.id);
  if (!schedule) return res.status(404).json({ error: 'Schedule not found' });

  const job = await runAndRecordSchedule(schedule, 'Manual Trigger');
  return res.status(201).json({ job, schedule });
}

export async function deleteScheduleHandler(req, res) {
  stopTask(req.params.id);
  const deleted = await storage.deleteSchedule(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Schedule not found' });
  return res.json({ deleted: true });
}
