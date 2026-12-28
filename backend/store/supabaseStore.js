const crypto = require('crypto');
const {
  sha1Hex,
  decodeBytea,
  timerToView,
  recordToView,
  columnToView,
  imageToView,
  decodeImagePayload,
  encodeImagePayload,
  blobToBuffer,
  throwIfError,
  toNumber,
} = require('./helpers');

const RECORD_MEDIA_BUCKET = 'record-media';
const IMAGES_BUCKET = 'images';

function createSupabaseStore(supabase) {
  async function selectAll(table, columns = '*') {
    const { data, error } = await supabase.from(table).select(columns);
    throwIfError(error, `select ${table}`);
    return data || [];
  }

  async function getSubscriptionMap(ids) {
    const unique = [...new Set(ids.filter((id) => id != null))];
    if (!unique.length) return new Map();
    const { data, error } = await supabase
      .from('subscriptions')
      .select('id, endpoint, p256dh, auth')
      .in('id', unique);
    throwIfError(error, 'select subscriptions');
    return new Map((data || []).map((row) => [String(row.id), row]));
  }

  async function downloadObject(bucket, path) {
    if (!path) return null;
    const { data, error } = await supabase.storage.from(bucket).download(path);
    if (error) return null;
    return blobToBuffer(data);
  }

  async function uploadObject(bucket, path, buffer, contentType) {
    const { error } = await supabase.storage.from(bucket).upload(path, buffer, {
      contentType: contentType || 'application/octet-stream',
      upsert: true,
    });
    throwIfError(error, `upload ${bucket}/${path}`);
  }

  async function removeObject(bucket, path) {
    if (!path) return;
    const { error } = await supabase.storage.from(bucket).remove([path]);
    if (error) {
      console.error(`[storage] Failed to delete ${bucket}/${path}:`, error.message);
    }
  }

  async function migrateMediaRow(row) {
    const staging = decodeBytea(row.data_staging);
    if (!staging || !staging.length) {
      return { migrated: false, reason: 'empty-staging' };
    }

    const bucket = row.storage_bucket || RECORD_MEDIA_BUCKET;
    const path = row.storage_path || row.id;

    await uploadObject(bucket, path, staging, row.mime_type);

    const uploaded = await downloadObject(bucket, path);
    if (!uploaded) {
      throw new Error(`Storage verification failed for ${row.id}: object missing after upload`);
    }
    if (row.byte_size != null && uploaded.length !== Number(row.byte_size)) {
      throw new Error(`Storage verification failed for ${row.id}: size mismatch`);
    }
    if (row.sha1 && sha1Hex(uploaded) !== row.sha1) {
      throw new Error(`Storage verification failed for ${row.id}: sha1 mismatch`);
    }
    if (uploaded.length !== staging.length || sha1Hex(uploaded) !== sha1Hex(staging)) {
      throw new Error(`Storage verification failed for ${row.id}: uploaded bytes differ from staging`);
    }

    const { error } = await supabase
      .from('record_media')
      .update({
        data_staging: null,
        storage_bucket: bucket,
        storage_path: path,
        byte_size: uploaded.length,
        sha1: row.sha1 || sha1Hex(uploaded),
        available: true,
      })
      .eq('id', row.id);
    throwIfError(error, `clear staging ${row.id}`);
    return { migrated: true };
  }

  async function migrateStagedMedia() {
    const { data, error } = await supabase
      .from('record_media')
      .select('id, mime_type, storage_bucket, storage_path, byte_size, sha1, available, data_staging')
      .eq('available', true)
      .not('data_staging', 'is', null);
    throwIfError(error, 'list staged record_media');

    let migrated = 0;
    let skipped = 0;
    for (const row of data || []) {
      try {
        const result = await migrateMediaRow(row);
        if (result.migrated) migrated += 1;
        else skipped += 1;
      } catch (err) {
        skipped += 1;
        console.error(`[migrate] Failed to upload staged media ${row.id}:`, err.message);
      }
    }
    if (migrated || skipped) {
      console.log(`[migrate] record_media staging: migrated=${migrated} skipped=${skipped}`);
    }
    return { migrated, skipped };
  }

  async function imageDataFromRow(row) {
    if (row.data_text) return row.data_text;
    const buffer = await downloadObject(row.storage_bucket || IMAGES_BUCKET, row.storage_path || row.id);
    if (!buffer) return '';
    return encodeImagePayload(buffer);
  }

  return {
    mode: 'supabase',
    migrateStagedMedia,

    async upsertSubscription({ endpoint, p256dh, auth }) {
      const { data, error } = await supabase
        .from('subscriptions')
        .upsert({ endpoint, p256dh, auth }, { onConflict: 'endpoint' })
        .select('id')
        .single();
      throwIfError(error, 'upsert subscription');
      return { id: toNumber(data.id) ?? data.id };
    },

    async getSubscriptionById(id) {
      const { data, error } = await supabase
        .from('subscriptions')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      throwIfError(error, 'get subscription');
      return data || null;
    },

    async deleteSubscriptionByEndpoint(endpoint) {
      const { data: existing, error: lookupError } = await supabase
        .from('subscriptions')
        .select('id')
        .eq('endpoint', endpoint)
        .maybeSingle();
      throwIfError(lookupError, 'lookup subscription');
      if (existing?.id != null) {
        const { error: unlinkError } = await supabase
          .from('records')
          .update({ subscription_id: null })
          .eq('subscription_id', existing.id);
        throwIfError(unlinkError, 'unlink records from expired subscription');
      }
      const { error } = await supabase.from('subscriptions').delete().eq('endpoint', endpoint);
      throwIfError(error, 'delete subscription');
    },

    async listTimers() {
      const { data, error } = await supabase
        .from('timers')
        .select('*')
        .order('created_at', { ascending: false });
      throwIfError(error, 'list timers');
      return (data || []).map(timerToView);
    },

    async createTimer({ name, endTime, subscriptionId, color }) {
      let resolvedSubscriptionId = subscriptionId ?? null;
      if (resolvedSubscriptionId != null) {
        const existing = await this.getSubscriptionById(resolvedSubscriptionId);
        if (!existing) resolvedSubscriptionId = null;
      }

      const { data, error } = await supabase
        .from('timers')
        .insert({
          name,
          end_time: endTime,
          subscription_id: resolvedSubscriptionId,
          color,
        })
        .select('*')
        .single();
      throwIfError(error, 'create timer');
      return timerToView(data);
    },

    async getTimer(id) {
      const { data, error } = await supabase
        .from('timers')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      throwIfError(error, 'get timer');
      return data ? timerToView(data) : null;
    },

    async updateTimerEnd(id, endTime) {
      const { data, error } = await supabase
        .from('timers')
        .update({ end_time: endTime })
        .eq('id', id)
        .select('*')
        .maybeSingle();
      throwIfError(error, 'update timer');
      return data ? timerToView(data) : null;
    },

    async deleteTimer(id) {
      const { error } = await supabase.from('timers').delete().eq('id', id);
      throwIfError(error, 'delete timer');
    },

    async listExpiredTimers(now) {
      const { data, error } = await supabase
        .from('timers')
        .select('*')
        .lte('end_time', now)
        .eq('completed', false);
      throwIfError(error, 'list expired timers');

      const timers = data || [];
      const subscriptions = await getSubscriptionMap(timers.map((t) => t.subscription_id));
      const expired = [];
      for (const timer of timers) {
        if (timer.subscription_id == null) continue;
        const subscription = subscriptions.get(String(timer.subscription_id));
        if (!subscription) continue;
        expired.push({
          ...timer,
          endpoint: subscription.endpoint,
          p256dh: subscription.p256dh,
          auth: subscription.auth,
        });
      }
      return expired;
    },

    async markTimerCompleted(id) {
      const { error } = await supabase.from('timers').update({ completed: true }).eq('id', id);
      throwIfError(error, 'complete timer');
    },

    async listRecordColumns() {
      const { data, error } = await supabase
        .from('record_columns')
        .select('*')
        .order('sort_order', { ascending: true });
      throwIfError(error, 'list record columns');
      return (data || []).map(columnToView);
    },

    async replaceRecordColumns(columns) {
      const existing = await selectAll('record_columns', 'id');
      const incomingIds = new Set(columns.map((col) => col.id));
      const rows = columns.map((col, i) => ({
        id: col.id,
        name_en: col.name?.en || '',
        name_zh: col.name?.zh || '',
        type: col.type || 'text',
        sort_order: i,
      }));

      if (rows.length) {
        const { error } = await supabase.from('record_columns').upsert(rows, { onConflict: 'id' });
        throwIfError(error, 'upsert record columns');
      }

      const toDelete = existing.map((row) => row.id).filter((id) => !incomingIds.has(id));
      if (toDelete.length) {
        const { error } = await supabase.from('record_columns').delete().in('id', toDelete);
        throwIfError(error, 'delete removed record columns');
      }

      if (!rows.length && existing.length) {
        const { error } = await supabase.from('record_columns').delete().in('id', existing.map((row) => row.id));
        throwIfError(error, 'clear record columns');
      }
    },

    async listRecords() {
      const { data, error } = await supabase
        .from('records')
        .select('*')
        .order('created_at', { ascending: false });
      throwIfError(error, 'list records');
      return (data || []).map(recordToView);
    },

    async createRecord({ data, customFields, reminder, dueDate, subscriptionId }) {
      const id = crypto.randomUUID();
      const requestedSubscriptionId = Number(subscriptionId);
      let validSubscriptionId = null;
      if (Number.isInteger(requestedSubscriptionId)) {
        const existing = await this.getSubscriptionById(requestedSubscriptionId);
        validSubscriptionId = existing ? existing.id : null;
      }

      const { data: row, error } = await supabase
        .from('records')
        .insert({
          id,
          data: data || {},
          custom_fields: customFields || [],
          reminder: reminder || '',
          due_date: dueDate || '',
          subscription_id: validSubscriptionId,
        })
        .select('*')
        .single();
      throwIfError(error, 'create record');
      return recordToView(row);
    },

    async getRecord(id) {
      const { data, error } = await supabase
        .from('records')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      throwIfError(error, 'get record');
      return data || null;
    },

    async updateRecord(id, { data, customFields, reminder, dueDate }) {
      const record = await this.getRecord(id);
      if (!record) return null;

      const patch = {
        data: data !== undefined ? data : record.data,
        custom_fields: customFields !== undefined ? customFields : record.custom_fields,
        reminder: reminder !== undefined ? reminder : record.reminder,
        due_date: dueDate !== undefined ? dueDate : record.due_date,
        notified: reminder !== undefined || dueDate !== undefined ? false : record.notified,
      };

      const { data: updated, error } = await supabase
        .from('records')
        .update(patch)
        .eq('id', id)
        .select('*')
        .maybeSingle();
      throwIfError(error, 'update record');
      return updated ? recordToView(updated) : null;
    },

    async deleteRecord(id) {
      const { error } = await supabase.from('records').delete().eq('id', id);
      throwIfError(error, 'delete record');
    },

    async clearRecords() {
      const existing = await selectAll('records', 'id');
      if (!existing.length) return;
      const { error } = await supabase.from('records').delete().in('id', existing.map((row) => row.id));
      throwIfError(error, 'clear records');
    },

    async linkRecordsSubscription(subscriptionId) {
      const subscription = await this.getSubscriptionById(subscriptionId);
      if (!subscription) return null;
      const existing = await selectAll('records', 'id');
      if (!existing.length) return 0;
      const { error, count } = await supabase
        .from('records')
        .update({ subscription_id: subscriptionId }, { count: 'exact' })
        .in('id', existing.map((row) => row.id));
      throwIfError(error, 'link records subscription');
      return count ?? existing.length;
    },

    async listDueRecords() {
      const { data, error } = await supabase
        .from('records')
        .select('*')
        .neq('due_date', '')
        .neq('reminder', '')
        .eq('notified', false);
      throwIfError(error, 'list due records');

      const records = data || [];
      const subscriptions = await getSubscriptionMap(records.map((r) => r.subscription_id));
      const due = [];
      for (const record of records) {
        if (record.subscription_id == null) continue;
        const subscription = subscriptions.get(String(record.subscription_id));
        if (!subscription) continue;
        due.push({
          ...record,
          endpoint: subscription.endpoint,
          p256dh: subscription.p256dh,
          auth: subscription.auth,
        });
      }
      return due;
    },

    async markRecordNotified(id) {
      const { error } = await supabase.from('records').update({ notified: true }).eq('id', id);
      throwIfError(error, 'mark record notified');
    },

    async listImages() {
      const { data, error } = await supabase
        .from('images')
        .select('*')
        .order('created_at', { ascending: false });
      throwIfError(error, 'list images');
      const views = [];
      for (const image of data || []) {
        views.push(imageToView(image, await imageDataFromRow(image)));
      }
      return views;
    },

    async createImage({ name, mimeType, data }) {
      const id = crypto.randomUUID();
      const buffer = decodeImagePayload(data);
      await uploadObject(IMAGES_BUCKET, id, buffer, mimeType);
      const { data: row, error } = await supabase
        .from('images')
        .insert({
          id,
          name: String(name || '').slice(0, 200),
          mime_type: mimeType,
          storage_bucket: IMAGES_BUCKET,
          storage_path: id,
          data_text: null,
        })
        .select('*')
        .single();
      if (error) {
        await removeObject(IMAGES_BUCKET, id);
        throwIfError(error, 'create image');
      }
      return imageToView(row, data.startsWith('data:') ? encodeImagePayload(buffer) : data);
    },

    async getImage(id) {
      const { data, error } = await supabase
        .from('images')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      throwIfError(error, 'get image');
      if (!data) return null;
      return imageToView(data, await imageDataFromRow(data));
    },

    async deleteImage(id) {
      const { data, error } = await supabase
        .from('images')
        .select('storage_bucket, storage_path')
        .eq('id', id)
        .maybeSingle();
      throwIfError(error, 'lookup image');
      const { error: deleteError } = await supabase.from('images').delete().eq('id', id);
      throwIfError(deleteError, 'delete image');
      if (data) {
        await removeObject(data.storage_bucket || IMAGES_BUCKET, data.storage_path || id);
      }
    },

    async createRecordMedia({ name, mimeType, buffer }) {
      const id = crypto.randomUUID();
      const safeName = String(name || '').slice(0, 200);
      await uploadObject(RECORD_MEDIA_BUCKET, id, buffer, mimeType);
      const { error } = await supabase.from('record_media').insert({
        id,
        name: safeName,
        mime_type: mimeType,
        storage_bucket: RECORD_MEDIA_BUCKET,
        storage_path: id,
        byte_size: buffer.length,
        sha1: sha1Hex(buffer),
        available: true,
        data_staging: null,
      });
      if (error) {
        await removeObject(RECORD_MEDIA_BUCKET, id);
        throwIfError(error, 'create record media');
      }
      return { id, name: safeName, mimeType };
    },

    async getRecordMedia(id) {
      const { data: media, error } = await supabase
        .from('record_media')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      throwIfError(error, 'get record media');
      if (!media) return null;
      if (media.available === false) return { unavailable: true };

      if (media.data_staging) {
        try {
          await migrateMediaRow(media);
        } catch (err) {
          console.error(`[migrate] Lazy upload failed for ${id}:`, err.message);
          const staging = decodeBytea(media.data_staging);
          if (staging) {
            return { name: media.name, mimeType: media.mime_type, data: staging };
          }
        }
      }

      const buffer = await downloadObject(
        media.storage_bucket || RECORD_MEDIA_BUCKET,
        media.storage_path || media.id
      );
      if (!buffer) {
        const staging = decodeBytea(media.data_staging);
        if (staging) return { name: media.name, mimeType: media.mime_type, data: staging };
        return { unavailable: true };
      }
      return { name: media.name, mimeType: media.mime_type, data: buffer };
    },

    async deleteRecordMedia(id) {
      const { data, error } = await supabase
        .from('record_media')
        .select('storage_bucket, storage_path')
        .eq('id', id)
        .maybeSingle();
      throwIfError(error, 'lookup record media');
      const { error: deleteError } = await supabase.from('record_media').delete().eq('id', id);
      throwIfError(deleteError, 'delete record media');
      if (data) {
        await removeObject(data.storage_bucket || RECORD_MEDIA_BUCKET, data.storage_path || id);
      }
    },
  };
}

module.exports = { createSupabaseStore };
