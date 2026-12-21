const { createClient } = require('@supabase/supabase-js');
const { createSqliteStore } = require('./sqliteStore');
const { createSupabaseStore } = require('./supabaseStore');

function supabaseCredentials() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  return { url, key };
}

function isSupabaseMode() {
  return Boolean(process.env.SUPABASE_URL);
}

function createSupabaseClient() {
  const { url, key } = supabaseCredentials();
  if (!url) {
    throw new Error('SUPABASE_URL is required for Supabase mode.');
  }
  if (!key) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY is required when SUPABASE_URL is set.');
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function createStore({ supabaseClient } = {}) {
  if (supabaseClient || isSupabaseMode()) {
    const client = supabaseClient || createSupabaseClient();
    return createSupabaseStore(client);
  }

  const db = require('../db');
  return createSqliteStore(db);
}

module.exports = {
  createStore,
  createSupabaseClient,
  isSupabaseMode,
  supabaseCredentials,
};
