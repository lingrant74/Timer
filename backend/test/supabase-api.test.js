const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

process.env.VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || 'test-public';
process.env.VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || 'test-private';

const { createApp, startWorkers } = require('../server');
const { createSupabaseStore } = require('../store/supabaseStore');
const { createMockSupabase } = require('./mockSupabase');
const { listen, request } = require('./helpers');
const { sha1Hex } = require('../store/helpers');

function seedClient() {
  const staged = Buffer.from('staged-attachment-bytes');
  return createMockSupabase({
    timers: [
      {
        id: 2,
        name: 'later',
        end_time: 200,
        completed: false,
        subscription_id: null,
        created_at: 20,
        color: '#3b82f6',
      },
      {
        id: 1,
        name: 'earlier',
        end_time: 100,
        completed: false,
        subscription_id: 99,
        created_at: 10,
        color: '#abcdef',
      },
    ],
    record_columns: [
      { id: 'address', name_en: 'Address', name_zh: '地址', type: 'text', sort_order: 1 },
      { id: 'paid', name_en: 'Paid', name_zh: '已付款', type: 'checkbox', sort_order: 0 },
    ],
    records: [
      {
        id: 'older',
        data: { address: 'old' },
        custom_fields: [],
        reminder: '',
        due_date: '',
        notified: false,
        subscription_id: 1,
        created_at: 10,
      },
      {
        id: 'newer',
        data: { address: 'new', paid: false },
        custom_fields: [{ id: 'x' }],
        reminder: '1d',
        due_date: '2020-01-01',
        notified: false,
        subscription_id: 1,
        created_at: 20,
      },
    ],
    record_media: [
      {
        id: 'staged-media',
        name: 'scan.pdf',
        mime_type: 'application/pdf',
        storage_bucket: 'record-media',
        storage_path: 'staged-media',
        byte_size: staged.length,
        sha1: sha1Hex(staged),
        available: true,
        created_at: 1,
        data_staging: staged,
      },
      {
        id: 'missing-pdf',
        name: '3334.pdf',
        mime_type: 'application/pdf',
        storage_bucket: 'record-media',
        storage_path: null,
        byte_size: null,
        sha1: null,
        available: false,
        created_at: 2,
        data_staging: null,
      },
    ],
  });
}

describe('Supabase API', () => {
  let client;
  let store;
  let ctx;
  let workers;

  before(async () => {
    client = seedClient();
    store = createSupabaseStore(client);
    await store.migrateStagedMedia();
    ctx = await listen(createApp(store));
    workers = startWorkers(store);
    workers.stop();
  });

  after(async () => {
    workers.stop();
    await ctx.close();
  });

  it('migrates staged record_media into Storage and clears data_staging', async () => {
    const row = client._tables.record_media.find((item) => item.id === 'staged-media');
    assert.equal(row.data_staging, null);
    assert.equal(row.available, true);
    const stored = client._objects.get('record-media/staged-media');
    assert.ok(stored);
    assert.equal(stored.buffer.toString(), 'staged-attachment-bytes');

    const downloaded = await request(ctx.url, '/api/record-media/staged-media');
    assert.equal(downloaded.status, 200);
    assert.equal(downloaded.buffer.toString(), 'staged-attachment-bytes');
    assert.match(downloaded.headers.get('content-type'), /application\/pdf/);
  });

  it('returns 404 for unavailable media such as the missing 3334 PDF', async () => {
    const missing = await request(ctx.url, '/api/record-media/missing-pdf');
    assert.equal(missing.status, 404);
  });

  it('lists timers with integer IDs and API field names', async () => {
    const listed = await request(ctx.url, '/api/timers');
    assert.equal(listed.status, 200);
    assert.deepEqual(listed.body.map((timer) => timer.id), [2, 1]);
    assert.equal(listed.body[1].endTime, 100);
    assert.equal(listed.body[1].completed, false);
    assert.equal(listed.body[1].subscriptionId, 99);
    assert.equal(listed.body[1].createdAt, 10);
    assert.equal(listed.body[1].color, '#abcdef');
  });

  it('creates, patches, and deletes timers', async () => {
    const created = await request(ctx.url, '/api/timers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Focus', durationSeconds: 45, subscriptionId: 1, color: '#112233' }),
    });
    assert.equal(created.status, 201);
    assert.equal(typeof created.body.id, 'number');
    assert.equal(created.body.subscriptionId, null);
    assert.equal(created.body.color, '#112233');

    const patched = await request(ctx.url, `/api/timers/${created.body.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adjustSeconds: 10 }),
    });
    assert.equal(patched.status, 200);

    const deleted = await request(ctx.url, `/api/timers/${created.body.id}`, { method: 'DELETE' });
    assert.deepEqual(deleted.body, { success: true });
  });

  it('returns record columns ordered by sort_order and replaces the full list', async () => {
    const listed = await request(ctx.url, '/api/record-columns');
    assert.deepEqual(listed.body.map((col) => col.id), ['paid', 'address']);
    assert.deepEqual(listed.body[0].name, { en: 'Paid', zh: '已付款' });

    const replaced = await request(ctx.url, '/api/record-columns', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([
        { id: 'name', name: { en: 'Name', zh: '姓名' }, type: 'text' },
        { id: 'paid', name: { en: 'Paid', zh: '已付款' }, type: 'checkbox' },
      ]),
    });
    assert.equal(replaced.status, 200);
    const after = await request(ctx.url, '/api/record-columns');
    assert.deepEqual(after.body.map((col) => col.id), ['name', 'paid']);
    assert.equal(client._tables.record_columns.find((col) => col.id === 'address'), undefined);
  });

  it('lists records newest-first and keeps legacy subscription IDs', async () => {
    const listed = await request(ctx.url, '/api/records');
    assert.equal(listed.body[0].id, 'newer');
    assert.equal(listed.body[1].id, 'older');
    assert.equal(listed.body[0].subscriptionId, 1);
    assert.equal(listed.body[0].customFields[0].id, 'x');
    assert.equal(listed.body[0].dueDate, '2020-01-01');
    assert.equal(listed.body[0].createdAt, 20);
  });

  it('creates, updates, and deletes records', async () => {
    const created = await request(ctx.url, '/api/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: { address: '9565' },
        customFields: [],
        reminder: '1h',
        dueDate: '2026-12-31',
        subscriptionId: 1,
      }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.subscriptionId, null);
    assert.equal(created.body.data.address, '9565');

    const patched = await request(ctx.url, `/api/records/${created.body.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: { address: '9565', paid: true }, reminder: '1d' }),
    });
    assert.equal(patched.body.data.paid, true);
    assert.equal(patched.body.reminder, '1d');
    assert.equal(patched.body.notified, false);

    const missing = await request(ctx.url, '/api/records/nope', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reminder: '1h' }),
    });
    assert.equal(missing.status, 404);

    await request(ctx.url, `/api/records/${created.body.id}`, { method: 'DELETE' });
  });

  it('stores images in the private images bucket and returns base64 data', async () => {
    const payload = Buffer.from('jpeg-bytes').toString('base64');
    const created = await request(ctx.url, '/api/images', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'photo.jpg', mimeType: 'image/jpeg', data: payload }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.data, payload);
    assert.ok(client._objects.get(`images/${created.body.id}`));

    const listed = await request(ctx.url, '/api/images');
    assert.equal(listed.body[0].id, created.body.id);
    assert.equal(listed.body[0].mimeType, 'image/jpeg');
    assert.equal(listed.body[0].data, payload);

    const byId = await request(ctx.url, `/api/images/${created.body.id}`);
    assert.equal(byId.body.data, payload);

    await request(ctx.url, `/api/images/${created.body.id}`, { method: 'DELETE' });
    assert.equal(client._objects.get(`images/${created.body.id}`), undefined);
  });

  it('stores uploaded media in the record-media bucket', async () => {
    const bytes = Buffer.from('hello-media');
    const created = await request(ctx.url, '/api/record-media', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'note.txt',
        mimeType: 'text/plain',
        data: bytes.toString('base64'),
      }),
    });
    assert.equal(created.status, 201);
    const row = client._tables.record_media.find((item) => item.id === created.body.id);
    assert.equal(row.storage_path, created.body.id);
    assert.equal(row.sha1, crypto.createHash('sha1').update(bytes).digest('hex'));
    assert.equal(row.data_staging, null);

    const downloaded = await request(ctx.url, `/api/record-media/${created.body.id}`);
    assert.equal(downloaded.buffer.toString(), 'hello-media');

    await request(ctx.url, `/api/record-media/${created.body.id}`, { method: 'DELETE' });
  });

  it('upserts push subscriptions and links records only when the subscription exists', async () => {
    const invalid = await request(ctx.url, '/api/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: 'https://example.test' }),
    });
    assert.equal(invalid.status, 400);

    const saved = await request(ctx.url, '/api/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: 'https://example.test/push',
        keys: { p256dh: 'p256', auth: 'auth' },
      }),
    });
    assert.equal(saved.status, 200);
    assert.equal(typeof saved.body.subscriptionId, 'number');

    const missingLink = await request(ctx.url, '/api/records/link-subscription', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscriptionId: 999 }),
    });
    assert.equal(missingLink.status, 404);

    const linked = await request(ctx.url, '/api/records/link-subscription', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subscriptionId: saved.body.subscriptionId }),
    });
    assert.equal(linked.status, 200);
    assert.equal(linked.body.success, true);
    assert.ok(linked.body.linkedRecords >= 1);
  });

  it('skips reminder and expiry work when subscription rows are missing', async () => {
    client._tables.records.push({
      id: 'legacy-missing-sub',
      data: { address: '3334' },
      custom_fields: [],
      reminder: '1d',
      due_date: '2020-01-01',
      notified: false,
      subscription_id: 42,
      created_at: 5,
    });

    const due = await store.listDueRecords();
    assert.equal(due.some((row) => row.id === 'legacy-missing-sub'), false);

    const expired = await store.listExpiredTimers(Math.floor(Date.now() / 1000) + 1000);
    assert.equal(expired.some((row) => row.id === 1), false);

    await workers.checkExpiredTimers();
    const stillOpen = client._tables.records.find((row) => row.id === 'legacy-missing-sub');
    assert.equal(stillOpen.notified, false);
    const stillExpired = client._tables.timers.find((row) => row.id === 1);
    assert.equal(stillExpired.completed, false);
  });

  it('lazily migrates staging bytes on GET when startup migration has not run', async () => {
    const bytes = Buffer.from('lazy-bytes');
    client._tables.record_media.push({
      id: 'lazy-media',
      name: 'lazy.bin',
      mime_type: 'application/octet-stream',
      storage_bucket: 'record-media',
      storage_path: 'lazy-media',
      byte_size: bytes.length,
      sha1: sha1Hex(bytes),
      available: true,
      created_at: 3,
      data_staging: bytes,
    });

    const downloaded = await request(ctx.url, '/api/record-media/lazy-media');
    assert.equal(downloaded.status, 200);
    assert.equal(downloaded.buffer.toString(), 'lazy-bytes');
    const row = client._tables.record_media.find((item) => item.id === 'lazy-media');
    assert.equal(row.data_staging, null);
    assert.ok(client._objects.get('record-media/lazy-media'));
  });
});
