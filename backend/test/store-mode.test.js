const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { isSupabaseMode, supabaseCredentials } = require('../store');

describe('store mode selection', () => {
  it('treats missing SUPABASE_URL as SQLite mode', () => {
    const previous = process.env.SUPABASE_URL;
    delete process.env.SUPABASE_URL;
    assert.equal(isSupabaseMode(), false);
    if (previous !== undefined) process.env.SUPABASE_URL = previous;
  });

  it('reads the service role or secret key', () => {
    const previousUrl = process.env.SUPABASE_URL;
    const previousRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const previousSecret = process.env.SUPABASE_SECRET_KEY;
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    process.env.SUPABASE_SECRET_KEY = 'secret-key';
    assert.deepEqual(supabaseCredentials(), {
      url: 'https://example.supabase.co',
      key: 'secret-key',
    });
    process.env.SUPABASE_URL = previousUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = previousRole;
    process.env.SUPABASE_SECRET_KEY = previousSecret;
  });
});
