const crypto = require('crypto');

function sha1Hex(buffer) {
  return crypto.createHash('sha1').update(buffer).digest('hex');
}

function decodeBytea(value) {
  if (value == null) return null;
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (typeof value === 'string') {
    if (value.startsWith('\\x')) return Buffer.from(value.slice(2), 'hex');
    if (/^[0-9a-fA-F]+$/.test(value) && value.length % 2 === 0) {
      return Buffer.from(value, 'hex');
    }
    return Buffer.from(value, 'base64');
  }
  if (Array.isArray(value)) return Buffer.from(value);
  return Buffer.from(value);
}

function parseJson(value, fallback) {
  if (value == null || value === '') return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function toNumber(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function timerToView(t) {
  return {
    id: toNumber(t.id) ?? t.id,
    name: t.name,
    endTime: toNumber(t.end_time) ?? t.end_time,
    completed: !!t.completed,
    subscriptionId: t.subscription_id == null ? null : (toNumber(t.subscription_id) ?? t.subscription_id),
    createdAt: toNumber(t.created_at) ?? t.created_at,
    color: t.color || '#3b82f6',
  };
}

function recordToView(r) {
  return {
    id: r.id,
    data: parseJson(r.data, {}),
    customFields: parseJson(r.custom_fields, []),
    reminder: r.reminder || '',
    dueDate: r.due_date || '',
    notified: !!r.notified,
    subscriptionId: r.subscription_id == null ? null : (toNumber(r.subscription_id) ?? r.subscription_id),
    createdAt: toNumber(r.created_at) ?? r.created_at,
  };
}

function columnToView(r) {
  return {
    id: r.id,
    name: { en: r.name_en, zh: r.name_zh },
    type: r.type,
  };
}

function imageToView(image, data) {
  return {
    id: image.id,
    name: image.name,
    mimeType: image.mime_type,
    data,
    createdAt: toNumber(image.created_at) ?? image.created_at,
  };
}

function decodeImagePayload(data) {
  if (typeof data !== 'string' || !data) return Buffer.alloc(0);
  const comma = data.indexOf(',');
  const payload = data.startsWith('data:') && comma !== -1 ? data.slice(comma + 1) : data;
  return Buffer.from(payload, 'base64');
}

function encodeImagePayload(buffer) {
  return Buffer.from(buffer).toString('base64');
}

async function blobToBuffer(blob) {
  if (!blob) return null;
  if (Buffer.isBuffer(blob)) return blob;
  if (blob instanceof Uint8Array) return Buffer.from(blob);
  if (typeof blob.arrayBuffer === 'function') {
    return Buffer.from(await blob.arrayBuffer());
  }
  return Buffer.from(blob);
}

function throwIfError(error, context) {
  if (!error) return;
  const err = new Error(context ? `${context}: ${error.message}` : error.message);
  err.cause = error;
  err.status = error.status || error.statusCode;
  throw err;
}

module.exports = {
  sha1Hex,
  decodeBytea,
  parseJson,
  toNumber,
  timerToView,
  recordToView,
  columnToView,
  imageToView,
  decodeImagePayload,
  encodeImagePayload,
  blobToBuffer,
  throwIfError,
};
