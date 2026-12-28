require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const webpush = require('web-push');
const { createStore } = require('./store');
const { parseJson } = require('./store/helpers');

function wrap(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function createApp(store) {
  const app = express();

  app.use(cors({ origin: process.env.FRONTEND_URL || '*' }));
  app.use(express.json({ limit: '24mb' }));

  // ══════════════════════════════════════════════════════════════════════════
  // SUBSCRIPTIONS
  // ══════════════════════════════════════════════════════════════════════════

  app.get('/api/subscriptions/public-key', (req, res) => {
    res.json({ publicKey: process.env.VAPID_PUBLIC_KEY });
  });

  app.post('/api/subscribe', wrap(async (req, res) => {
    const { endpoint, keys } = req.body;
    if (!endpoint || !keys?.p256dh || !keys?.auth) {
      return res.status(400).json({ error: 'Invalid subscription object.' });
    }

    const row = await store.upsertSubscription({
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
    });
    res.json({ subscriptionId: row.id });
  }));

  // ══════════════════════════════════════════════════════════════════════════
  // TIMERS
  // ══════════════════════════════════════════════════════════════════════════

  app.get('/api/timers', wrap(async (req, res) => {
    res.json(await store.listTimers());
  }));

  app.post('/api/timers', wrap(async (req, res) => {
    const { name, durationSeconds, subscriptionId, color } = req.body;
    if (!name || !durationSeconds || Number(durationSeconds) <= 0) {
      return res.status(400).json({ error: 'name and durationSeconds are required.' });
    }

    const endTime = Math.floor(Date.now() / 1000) + Number(durationSeconds);
    const timer = await store.createTimer({
      name,
      endTime,
      subscriptionId: subscriptionId ?? null,
      color: /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#3b82f6',
    });
    res.status(201).json(timer);
  }));

  app.patch('/api/timers/:id', wrap(async (req, res) => {
    const { adjustSeconds } = req.body;
    if (typeof adjustSeconds !== 'number') {
      return res.status(400).json({ error: 'adjustSeconds (number) is required.' });
    }

    const timer = await store.getTimer(req.params.id);
    if (!timer) return res.status(404).json({ error: 'Timer not found.' });
    if (timer.completed) return res.status(400).json({ error: 'Cannot modify a completed timer.' });

    const now = Math.floor(Date.now() / 1000);
    const newEnd = Math.max(now + 1, timer.endTime + adjustSeconds);
    const updated = await store.updateTimerEnd(timer.id, newEnd);
    res.json(updated);
  }));

  app.delete('/api/timers/:id', wrap(async (req, res) => {
    await store.deleteTimer(req.params.id);
    res.json({ success: true });
  }));

  // ══════════════════════════════════════════════════════════════════════════
  // RECORD COLUMNS
  // ══════════════════════════════════════════════════════════════════════════

  app.get('/api/record-columns', wrap(async (req, res) => {
    res.json(await store.listRecordColumns());
  }));

  app.put('/api/record-columns', wrap(async (req, res) => {
    const columns = req.body;
    if (!Array.isArray(columns)) {
      return res.status(400).json({ error: 'Body must be an array of columns.' });
    }

    await store.replaceRecordColumns(columns);
    res.json({ success: true });
  }));

  // ══════════════════════════════════════════════════════════════════════════
  // RECORDS (rows)
  // ══════════════════════════════════════════════════════════════════════════

  app.get('/api/records', wrap(async (req, res) => {
    res.json(await store.listRecords());
  }));

  app.post('/api/records', wrap(async (req, res) => {
    const { data, customFields, reminder, dueDate, subscriptionId } = req.body;
    const record = await store.createRecord({ data, customFields, reminder, dueDate, subscriptionId });
    res.status(201).json(record);
  }));

  app.patch('/api/records/:id', wrap(async (req, res) => {
    const { data, customFields, reminder, dueDate } = req.body;
    const updated = await store.updateRecord(req.params.id, { data, customFields, reminder, dueDate });
    if (!updated) return res.status(404).json({ error: 'Record not found.' });
    res.json(updated);
  }));

  app.delete('/api/records/:id', wrap(async (req, res) => {
    await store.deleteRecord(req.params.id);
    res.json({ success: true });
  }));

  app.delete('/api/records', wrap(async (req, res) => {
    await store.clearRecords();
    res.json({ success: true });
  }));

  app.post('/api/records/link-subscription', wrap(async (req, res) => {
    const subscriptionId = Number(req.body.subscriptionId);
    const linkedRecords = await store.linkRecordsSubscription(subscriptionId);
    if (linkedRecords == null) return res.status(404).json({ error: 'Subscription not found.' });
    res.json({ success: true, linkedRecords });
  }));

  // ══════════════════════════════════════════════════════════════════════════
  // IMAGE LIBRARY
  // ══════════════════════════════════════════════════════════════════════════

  app.get('/api/images', wrap(async (req, res) => {
    res.json(await store.listImages());
  }));

  app.get('/api/images/:id', wrap(async (req, res) => {
    const image = await store.getImage(req.params.id);
    if (!image) return res.status(404).json({ error: 'Image not found.' });
    res.json(image);
  }));

  app.post('/api/images', wrap(async (req, res) => {
    const { name, mimeType, data } = req.body;
    if (!mimeType?.startsWith('image/') || typeof data !== 'string' || !data) {
      return res.status(400).json({ error: 'A valid image is required.' });
    }
    if (Buffer.byteLength(data, 'utf8') > 7 * 1024 * 1024) {
      return res.status(413).json({ error: 'Image is too large.' });
    }

    const image = await store.createImage({ name, mimeType, data });
    res.status(201).json(image);
  }));

  app.delete('/api/images/:id', wrap(async (req, res) => {
    await store.deleteImage(req.params.id);
    res.json({ success: true });
  }));

  // Media attached to individual record cells. The record stores only the media
  // id, keeping the records response fast even when it contains phone videos.
  app.post('/api/record-media', wrap(async (req, res) => {
    const { name, mimeType, data } = req.body;
    if (typeof mimeType !== 'string' || !mimeType || typeof data !== 'string' || !data) {
      return res.status(400).json({ error: 'A valid file is required.' });
    }
    const buffer = Buffer.from(data, 'base64');
    if (buffer.length > 15 * 1024 * 1024) {
      return res.status(413).json({ error: 'Media must be 15 MB or smaller.' });
    }
    const media = await store.createRecordMedia({ name, mimeType, buffer });
    res.status(201).json(media);
  }));

  app.get('/api/record-media/:id', wrap(async (req, res) => {
    const media = await store.getRecordMedia(req.params.id);
    if (!media || media.unavailable) return res.status(404).end();
    const safeName = String(media.name || 'file').replace(/["\r\n]/g, '_');
    res.set('Content-Disposition', `inline; filename="${safeName}"`);
    res.type(media.mimeType).send(media.data);
  }));

  app.delete('/api/record-media/:id', wrap(async (req, res) => {
    await store.deleteRecordMedia(req.params.id);
    res.json({ success: true });
  }));

  app.use((err, req, res, next) => {
    console.error('[api]', err);
    if (res.headersSent) return next(err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}

// ══════════════════════════════════════════════════════════════════════════
// BACKGROUND WORKERS
// ══════════════════════════════════════════════════════════════════════════

const REMINDER_MINUTES = {
  '0m': 0,
  '15m': 15,
  '1h': 60,
  '1d': 1440,
  '3d': 4320,
  '1w': 10080,
  '1mo': 43200,
};

function dueDateToMs(dueDate) {
  if (!dueDate) return NaN;
  // Date-only values were saved by older clients and remain due at the end of
  // that day. New clients save the user's selected date/time as an ISO value.
  const value = dueDate.includes('T') ? dueDate : `${dueDate}T23:59:59`;
  return new Date(value).getTime();
}

function startWorkers(store) {
  async function checkExpiredTimers() {
    try {
      const now = Math.floor(Date.now() / 1000);
      const expired = await store.listExpiredTimers(now);

      for (const timer of expired) {
        await store.markTimerCompleted(timer.id);
        await sendPush(store, timer, {
          title: 'Timer done!',
          body: `"${timer.name}" has finished.`,
          tag: `timer-${timer.id}-done`,
        });
      }
    } catch (err) {
      console.error('[timers] expiry check failed:', err.message);
    }
  }

  async function checkRecordReminders() {
    try {
      const now = Date.now();
      const records = await store.listDueRecords();

      for (const record of records) {
        const data = parseJson(record.data, {});
        if (data.paid === true || data.paid === 'true') continue;
        const dueMs = dueDateToMs(record.due_date);
        if (Number.isNaN(dueMs)) continue;
        const minutes = REMINDER_MINUTES[record.reminder];
        if (minutes === undefined) continue;

        const alertAt = dueMs - minutes * 60 * 1000;
        if (now >= alertAt) {
          await store.markRecordNotified(record.id);
          const label = data.name || data.address || 'Record';
          await sendPush(store, record, {
            title: 'Reminder',
            body: `"${label}" is due soon.`,
            tag: `record-${record.id}-reminder`,
          });
        }
      }
    } catch (err) {
      console.error('[records] reminder check failed:', err.message);
    }
  }

  const timerHandle = setInterval(checkExpiredTimers, 5000);
  const reminderHandle = setInterval(checkRecordReminders, 60000);
  return {
    checkExpiredTimers,
    checkRecordReminders,
    stop() {
      clearInterval(timerHandle);
      clearInterval(reminderHandle);
    },
  };
}

async function sendPush(store, row, { title, body, tag }) {
  if (!row?.endpoint || !row?.p256dh || !row?.auth) {
    console.log('[push] Skipped notification because the subscription is missing.');
    return;
  }

  const subscription = {
    endpoint: row.endpoint,
    keys: { p256dh: row.p256dh, auth: row.auth },
  };
  const payload = JSON.stringify({ title, body, tag });

  try {
    await webpush.sendNotification(subscription, payload);
    console.log(`[push] Sent: "${title}" — ${body}`);
  } catch (err) {
    if (err.statusCode === 410) {
      await store.deleteSubscriptionByEndpoint(row.endpoint);
      console.log(`[push] Subscription expired, removed.`);
    } else {
      console.error(`[push] Error:`, err.message);
    }
  }
}

async function startServer({ store, port } = {}) {
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) {
    console.error('ERROR: VAPID keys are missing. Copy .env.example to .env and add your keys.');
    process.exit(1);
  }

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:admin@example.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );

  const resolvedStore = store || createStore();
  if (typeof resolvedStore.migrateStagedMedia === 'function') {
    await resolvedStore.migrateStagedMedia();
  }

  const app = createApp(resolvedStore);
  const workers = startWorkers(resolvedStore);
  const listenPort = port || process.env.PORT || 3001;

  const server = await new Promise((resolve) => {
    const httpServer = app.listen(listenPort, '0.0.0.0', () => {
      const mode = resolvedStore.mode === 'supabase' ? 'Supabase' : 'SQLite';
      console.log(`Backend listening on http://0.0.0.0:${listenPort} (${mode})`);
      resolve(httpServer);
    });
  });

  return { app, store: resolvedStore, server, workers };
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start backend:', err);
    process.exit(1);
  });
}

module.exports = {
  createApp,
  startServer,
  startWorkers,
  dueDateToMs,
};
