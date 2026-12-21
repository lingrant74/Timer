const crypto = require('crypto');
const {
  timerToView,
  recordToView,
  columnToView,
  imageToView,
} = require('./helpers');

function createSqliteStore(db) {
  return {
    mode: 'sqlite',

    async migrateStagedMedia() {
      return { migrated: 0, skipped: 0 };
    },

    async upsertSubscription({ endpoint, p256dh, auth }) {
      db.prepare(`
        INSERT INTO subscriptions (endpoint, p256dh, auth)
        VALUES (?, ?, ?)
        ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth
      `).run(endpoint, p256dh, auth);
      const row = db.prepare('SELECT id FROM subscriptions WHERE endpoint = ?').get(endpoint);
      return { id: row.id };
    },

    async getSubscriptionById(id) {
      return db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id) || null;
    },

    async deleteSubscriptionByEndpoint(endpoint) {
      db.prepare('DELETE FROM subscriptions WHERE endpoint = ?').run(endpoint);
    },

    async listTimers() {
      const rows = db.prepare('SELECT * FROM timers ORDER BY created_at DESC').all();
      return rows.map(timerToView);
    },

    async createTimer({ name, endTime, subscriptionId, color }) {
      const result = db.prepare(`
        INSERT INTO timers (name, end_time, subscription_id, color) VALUES (?, ?, ?, ?)
      `).run(name, endTime, subscriptionId ?? null, color);
      const timer = db.prepare('SELECT * FROM timers WHERE id = ?').get(result.lastInsertRowid);
      return timerToView(timer);
    },

    async getTimer(id) {
      const timer = db.prepare('SELECT * FROM timers WHERE id = ?').get(id);
      return timer ? timerToView(timer) : null;
    },

    async updateTimerEnd(id, endTime) {
      db.prepare('UPDATE timers SET end_time = ? WHERE id = ?').run(endTime, id);
      const updated = db.prepare('SELECT * FROM timers WHERE id = ?').get(id);
      return updated ? timerToView(updated) : null;
    },

    async deleteTimer(id) {
      db.prepare('DELETE FROM timers WHERE id = ?').run(id);
    },

    async listExpiredTimers(now) {
      return db.prepare(`
        SELECT t.*, s.endpoint, s.p256dh, s.auth
        FROM timers t
        JOIN subscriptions s ON s.id = t.subscription_id
        WHERE t.end_time <= ? AND t.completed = 0
      `).all(now);
    },

    async markTimerCompleted(id) {
      db.prepare('UPDATE timers SET completed = 1 WHERE id = ?').run(id);
    },

    async listRecordColumns() {
      const rows = db.prepare('SELECT * FROM record_columns ORDER BY sort_order ASC').all();
      return rows.map(columnToView);
    },

    async replaceRecordColumns(columns) {
      const replaceAll = db.transaction((cols) => {
        db.prepare('DELETE FROM record_columns').run();
        const insert = db.prepare('INSERT INTO record_columns (id, name_en, name_zh, type, sort_order) VALUES (?, ?, ?, ?, ?)');
        cols.forEach((col, i) => {
          insert.run(col.id, col.name?.en || '', col.name?.zh || '', col.type || 'text', i);
        });
      });
      replaceAll(columns);
    },

    async listRecords() {
      const rows = db.prepare('SELECT * FROM records ORDER BY created_at DESC').all();
      return rows.map(recordToView);
    },

    async createRecord({ data, customFields, reminder, dueDate, subscriptionId }) {
      const id = crypto.randomUUID();
      const requestedSubscriptionId = Number(subscriptionId);
      const validSubscription = Number.isInteger(requestedSubscriptionId)
        ? db.prepare('SELECT id FROM subscriptions WHERE id = ?').get(requestedSubscriptionId)
        : null;

      db.prepare(`
        INSERT INTO records (id, data, custom_fields, reminder, due_date, subscription_id)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        id,
        JSON.stringify(data || {}),
        JSON.stringify(customFields || []),
        reminder || '',
        dueDate || '',
        validSubscription?.id ?? null
      );

      const record = db.prepare('SELECT * FROM records WHERE id = ?').get(id);
      return recordToView(record);
    },

    async getRecord(id) {
      const record = db.prepare('SELECT * FROM records WHERE id = ?').get(id);
      return record || null;
    },

    async updateRecord(id, { data, customFields, reminder, dueDate }) {
      const record = db.prepare('SELECT * FROM records WHERE id = ?').get(id);
      if (!record) return null;

      const newData = data !== undefined ? JSON.stringify(data) : record.data;
      const newCustom = customFields !== undefined ? JSON.stringify(customFields) : record.custom_fields;
      const newReminder = reminder !== undefined ? reminder : record.reminder;
      const newDueDate = dueDate !== undefined ? dueDate : record.due_date;

      let notified = record.notified;
      if (reminder !== undefined || dueDate !== undefined) {
        notified = 0;
      }

      db.prepare(`
        UPDATE records SET data = ?, custom_fields = ?, reminder = ?, due_date = ?, notified = ?
        WHERE id = ?
      `).run(newData, newCustom, newReminder, newDueDate, notified, id);

      const updated = db.prepare('SELECT * FROM records WHERE id = ?').get(id);
      return recordToView(updated);
    },

    async deleteRecord(id) {
      db.prepare('DELETE FROM records WHERE id = ?').run(id);
    },

    async clearRecords() {
      db.prepare('DELETE FROM records').run();
    },

    async linkRecordsSubscription(subscriptionId) {
      const subscription = db.prepare('SELECT id FROM subscriptions WHERE id = ?').get(subscriptionId);
      if (!subscription) return null;
      const result = db.prepare('UPDATE records SET subscription_id = ?').run(subscriptionId);
      return result.changes;
    },

    async listDueRecords() {
      return db.prepare(`
        SELECT r.*, s.endpoint, s.p256dh, s.auth
        FROM records r
        JOIN subscriptions s ON s.id = r.subscription_id
        WHERE r.due_date != '' AND r.reminder != '' AND r.notified = 0
      `).all();
    },

    async markRecordNotified(id) {
      db.prepare('UPDATE records SET notified = 1 WHERE id = ?').run(id);
    },

    async listImages() {
      const rows = db.prepare('SELECT * FROM images ORDER BY created_at DESC').all();
      return rows.map((image) => imageToView(image, image.data));
    },

    async createImage({ name, mimeType, data }) {
      const id = crypto.randomUUID();
      db.prepare('INSERT INTO images (id, name, mime_type, data) VALUES (?, ?, ?, ?)')
        .run(id, String(name || '').slice(0, 200), mimeType, data);
      const image = db.prepare('SELECT * FROM images WHERE id = ?').get(id);
      return imageToView(image, image.data);
    },

    async getImage(id) {
      const image = db.prepare('SELECT * FROM images WHERE id = ?').get(id);
      return image ? imageToView(image, image.data) : null;
    },

    async deleteImage(id) {
      db.prepare('DELETE FROM images WHERE id = ?').run(id);
    },

    async createRecordMedia({ name, mimeType, buffer }) {
      const id = crypto.randomUUID();
      const safeName = String(name || '').slice(0, 200);
      db.prepare('INSERT INTO record_media (id, name, mime_type, data) VALUES (?, ?, ?, ?)')
        .run(id, safeName, mimeType, buffer);
      return { id, name: safeName, mimeType };
    },

    async getRecordMedia(id) {
      const media = db.prepare('SELECT name, mime_type, data FROM record_media WHERE id = ?').get(id);
      if (!media) return null;
      return { name: media.name, mimeType: media.mime_type, data: media.data };
    },

    async deleteRecordMedia(id) {
      db.prepare('DELETE FROM record_media WHERE id = ?').run(id);
    },
  };
}

module.exports = { createSqliteStore };
