import { createClient } from '@supabase/supabase-js';

// 公開して問題ない値（アクセス制限はデータベースの RLS で行う）
export const SUPABASE_URL = 'https://yrwhduuslkipmlnfoplf.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_fyJOYPO6mUdtOuQpIZJYgg_mwVhv-eh';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true },
});

export const SHORTCUT_ENDPOINT = `${SUPABASE_URL}/rest/v1/rpc/add_payment_by_token`;

/** ショートカットに貼る URL。apikey を URL に入れておけば、ヘッダの設定がいらない */
export const SHORTCUT_URL = `${SHORTCUT_ENDPOINT}?apikey=${SUPABASE_PUBLISHABLE_KEY}`;
