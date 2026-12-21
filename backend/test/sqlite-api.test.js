const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'timers-sqlite-'));
process.env.DATABASE_PATH = path.join(tmpDir, 'timers.db');
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;
delete process.env.SUPABASE_SECRET_KEY;
process.env.VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || 'test-public';
process.env.VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || 'test-private';

const { createApp } = require('../server');
const { createStore } = require('../store');
const { listen, request } = require('./helpers');

describe('SQLite API', () => {
  let ctx;
  let store;

  before(async () => {
    store = createStore();
    ctx = await listen(createApp(store));
  });

  after(async () => {
    await ctx.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('uses SQLite when SUPABASE_URL is unset', () => {
    assert.equal(store.mode, 'sqlite');
  });

  it('covers timers, columns, records, images, and media', async () => {
    const created = await request(ctx.url, '/api/timers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Tea', durationSeconds: 30, color: '#112233' }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.name, 'Tea');
    assert.equal(typeof created.body.id, 'number');
    assert.equal(created.body.completed, false);
    assert.ok(created.body.endTime);
    assert.ok(created.body.createdAt);
    assert.equal(created.body.color, '#112233');

    const listed = await request(ctx.url, '/api/timers');
    assert.equal(listed.status, 200);
    assert.equal(listed.body[0].id, created.body.id);

    const patched = await request(ctx.url, `/api/timers/${created.body.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adjustSeconds: 15 }),
    });
    assert.equal(patched.status, 200);
    assert.ok(patched.body.endTime >= created.body.endTime);

    const columns = await request(ctx.url, '/api/record-columns');
    assert.equal(columns.status, 200);
    assert.ok(columns.body.length > 0);
    assert.ok(columns.body[0].name.en);
    assert.ok(columns.body[0].name.zh);

    const replaced = await request(ctx.url, '/api/record-columns', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([
        { id: 'paid', name: { en: 'Paid', zh: '已付款' }, type: 'checkbox' },
        { id: 'address', name: { en: 'Address', zh: '地址' }, type: 'text' },
      ]),
    });
    assert.equal(replaced.status, 200);
    const afterColumns = await request(ctx.url, '/api/record-columns');
    assert.deepEqual(afterColumns.body.map((col) => col.id), ['paid', 'address']);

    const record = await request(ctx.url, '/api/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: { address: '35' }, customFields: [], reminder: '1d', dueDate: '2026-12-31' }),
    });
    assert.equal(record.status, 201);
    assert.equal(record.body.data.address, '35');
    assert.equal(record.body.notified, false);

    const records = await request(ctx.url, '/api/records');
    assert.equal(records.body[0].id, record.body.id);

    const updated = await request(ctx.url, `/api/records/${record.body.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reminder: '1h' }),
    });
    assert.equal(updated.body.reminder, '1h');
    assert.equal(updated.body.notified, false);

    const image = await request(ctx.url, '/api/images', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'pic.jpg', mimeType: 'image/jpeg', data: Buffer.from('hello').toString('base64') }),
    });
    assert.equal(image.status, 201);
    assert.equal(image.body.data, Buffer.from('hello').toString('base64'));

    const images = await request(ctx.url, '/api/images');
    assert.equal(images.body[0].id, image.body.id);
    const imageById = await request(ctx.url, `/api/images/${image.body.id}`);
    assert.equal(imageById.body.id, image.body.id);

    const mediaPayload = Buffer.from('pdf-bytes');
    const media = await request(ctx.url, '/api/record-media', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'file.pdf', mimeType: 'application/pdf', data: mediaPayload.toString('base64') }),
    });
    assert.equal(media.status, 201);
    const downloaded = await request(ctx.url, `/api/record-media/${media.body.id}`);
    assert.equal(downloaded.status, 200);
    assert.equal(downloaded.buffer.toString(), 'pdf-bytes');

    const missing = await request(ctx.url, '/api/record-media/does-not-exist');
    assert.equal(missing.status, 404);

    await request(ctx.url, `/api/timers/${created.body.id}`, { method: 'DELETE' });
    await request(ctx.url, `/api/records/${record.body.id}`, { method: 'DELETE' });
    await request(ctx.url, `/api/images/${image.body.id}`, { method: 'DELETE' });
    await request(ctx.url, `/api/record-media/${media.body.id}`, { method: 'DELETE' });
  });
});
