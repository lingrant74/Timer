const { randomUUID } = require('crypto');

function clone(value) {
  if (Buffer.isBuffer(value)) return Buffer.from(value);
  if (Array.isArray(value)) return value.map(clone);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, nested] of Object.entries(value)) out[key] = clone(nested);
    return out;
  }
  return value;
}

function matches(row, filters) {
  return filters.every((filter) => {
    const value = row[filter.column];
    switch (filter.op) {
      case 'eq':
        return String(value) === String(filter.value) || value === filter.value;
      case 'neq':
        return !(String(value) === String(filter.value) || value === filter.value);
      case 'lte':
        return Number(value) <= Number(filter.value);
      case 'in':
        return filter.value.map(String).includes(String(value));
      case 'not':
        if (filter.operator === 'is' && filter.value === null) return value != null;
        return true;
      default:
        return true;
    }
  });
}

function createMockSupabase(seed = {}) {
  const tables = {
    subscriptions: clone(seed.subscriptions || []),
    timers: clone(seed.timers || []),
    record_columns: clone(seed.record_columns || []),
    records: clone(seed.records || []),
    images: clone(seed.images || []),
    record_media: clone(seed.record_media || []),
  };
  const sequences = {
    subscriptions: Math.max(0, ...tables.subscriptions.map((row) => Number(row.id) || 0)),
    timers: Math.max(0, ...tables.timers.map((row) => Number(row.id) || 0)),
  };
  const objects = new Map();
  const calls = [];

  function objectKey(bucket, path) {
    return `${bucket}/${path}`;
  }

  class Query {
    constructor(table) {
      this.table = table;
      this.action = 'select';
      this.columns = '*';
      this.filters = [];
      this.payload = null;
      this.orderBy = null;
      this.wantSingle = false;
      this.wantMaybeSingle = false;
      this.countMode = null;
      this.onConflict = null;
    }

    select(columns = '*') {
      this.columns = columns;
      if (this.action === 'select') this.action = 'select';
      this.returning = true;
      return this;
    }

    insert(payload) {
      this.action = 'insert';
      this.payload = payload;
      return this;
    }

    upsert(payload, options = {}) {
      this.action = 'upsert';
      this.payload = payload;
      this.onConflict = options.onConflict;
      return this;
    }

    update(payload, options = {}) {
      this.action = 'update';
      this.payload = payload;
      this.countMode = options.count || null;
      return this;
    }

    delete() {
      this.action = 'delete';
      return this;
    }

    eq(column, value) {
      this.filters.push({ op: 'eq', column, value });
      return this;
    }

    neq(column, value) {
      this.filters.push({ op: 'neq', column, value });
      return this;
    }

    lte(column, value) {
      this.filters.push({ op: 'lte', column, value });
      return this;
    }

    in(column, value) {
      this.filters.push({ op: 'in', column, value });
      return this;
    }

    not(column, operator, value) {
      this.filters.push({ op: 'not', column, operator, value });
      return this;
    }

    order(column, { ascending = true } = {}) {
      this.orderBy = { column, ascending };
      return this;
    }

    single() {
      this.wantSingle = true;
      return this;
    }

    maybeSingle() {
      this.wantMaybeSingle = true;
      return this;
    }

    then(resolve, reject) {
      return Promise.resolve(this.execute()).then(resolve, reject);
    }

    execute() {
      calls.push({ table: this.table, action: this.action, filters: this.filters });
      const rows = tables[this.table];
      if (!rows) return { data: null, error: { message: `unknown table ${this.table}` } };

      if (this.action === 'insert' || this.action === 'upsert') {
        const incoming = Array.isArray(this.payload) ? this.payload : [this.payload];
        const written = incoming.map((item) => this.writeRow(item));
        return this.format(written);
      }

      const matched = rows.filter((row) => matches(row, this.filters));

      if (this.action === 'update') {
        for (const row of matched) Object.assign(row, clone(this.payload));
        const result = this.format(matched.map(clone));
        if (this.countMode) result.count = matched.length;
        return result;
      }

      if (this.action === 'delete') {
        tables[this.table] = rows.filter((row) => !matches(row, this.filters));
        return { data: matched.map(clone), error: null };
      }

      let selected = matched.map(clone);
      if (this.orderBy) {
        const { column, ascending } = this.orderBy;
        selected.sort((a, b) => {
          if (a[column] === b[column]) return 0;
          const cmp = a[column] > b[column] ? 1 : -1;
          return ascending ? cmp : -cmp;
        });
      }
      return this.format(selected);
    }

    writeRow(item) {
      const rows = tables[this.table];
      const row = clone(item);
      const now = Math.floor(Date.now() / 1000);

      if (this.action === 'upsert') {
        const conflict = this.onConflict || 'id';
        const keys = conflict.split(',').map((part) => part.trim());
        const index = rows.findIndex((existing) => keys.every((key) => String(existing[key]) === String(row[key])));
        if (index !== -1) {
          rows[index] = { ...rows[index], ...row };
          return clone(rows[index]);
        }
      }

      if (this.table === 'subscriptions' || this.table === 'timers') {
        if (row.id == null) {
          sequences[this.table] += 1;
          row.id = sequences[this.table];
        }
      }
      if (row.created_at == null) row.created_at = now;
      if (this.table === 'timers') {
        if (row.completed == null) row.completed = false;
        if (row.color == null) row.color = '#3b82f6';
      }
      if (this.table === 'records') {
        if (row.data == null) row.data = {};
        if (row.custom_fields == null) row.custom_fields = [];
        if (row.reminder == null) row.reminder = '';
        if (row.due_date == null) row.due_date = '';
        if (row.notified == null) row.notified = false;
      }
      if (this.table === 'record_media' && row.available == null) row.available = true;
      if (this.table === 'images' && row.storage_bucket == null) row.storage_bucket = 'images';
      if (this.table === 'record_media' && row.storage_bucket == null) row.storage_bucket = 'record-media';

      if (this.table === 'subscriptions') {
        const existing = rows.find((item) => item.endpoint === row.endpoint);
        if (existing && this.action === 'insert') {
          throw new Error('duplicate endpoint');
        }
      }

      rows.push(row);
      return clone(row);
    }

    format(rows) {
      if (this.wantSingle) {
        if (rows.length !== 1) {
          return { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned' } };
        }
        return { data: rows[0], error: null };
      }
      if (this.wantMaybeSingle) {
        if (rows.length > 1) {
          return { data: null, error: { message: 'multiple rows returned' } };
        }
        return { data: rows[0] || null, error: null };
      }
      if (this.returning || this.action === 'select') {
        return { data: rows, error: null };
      }
      return { data: null, error: null };
    }
  }

  const storage = {
    from(bucket) {
      return {
        async upload(path, body, options = {}) {
          const buffer = Buffer.isBuffer(body) ? Buffer.from(body) : Buffer.from(body);
          const key = objectKey(bucket, path);
          if (objects.has(key) && options.upsert === false) {
            return { data: null, error: { message: 'Duplicate' } };
          }
          objects.set(key, { buffer, contentType: options.contentType });
          calls.push({ storage: 'upload', bucket, path, bytes: buffer.length });
          return { data: { path }, error: null };
        },
        async download(path) {
          const stored = objects.get(objectKey(bucket, path));
          calls.push({ storage: 'download', bucket, path, hit: Boolean(stored) });
          if (!stored) return { data: null, error: { message: 'Object not found' } };
          return {
            data: {
              arrayBuffer: async () => stored.buffer.buffer.slice(
                stored.buffer.byteOffset,
                stored.buffer.byteOffset + stored.buffer.byteLength
              ),
            },
            error: null,
          };
        },
        async remove(paths) {
          for (const path of paths) objects.delete(objectKey(bucket, path));
          calls.push({ storage: 'remove', bucket, paths });
          return { data: paths, error: null };
        },
      };
    },
  };

  return {
    from(table) {
      return new Query(table);
    },
    storage,
    _tables: tables,
    _objects: objects,
    _calls: calls,
    _putObject(bucket, path, buffer, contentType) {
      objects.set(objectKey(bucket, path), { buffer: Buffer.from(buffer), contentType });
    },
    _id: randomUUID,
  };
}

module.exports = { createMockSupabase };
