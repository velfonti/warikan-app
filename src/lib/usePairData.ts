import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Member, Pair, Payment, Settlement, Slot } from './types';

const CACHE_KEY = 'warikan_cache_v2';

export interface PairData {
  pair: Pair;
  members: Member[];
  payments: Payment[];
  settlements: Settlement[];
}

export type LoadState =
  | { status: 'loading' }
  | { status: 'no-pair' }
  | { status: 'ready'; data: PairData; offline: boolean }
  | { status: 'error'; message: string };

async function fetchAll(userId: string): Promise<PairData | null> {
  const me = await supabase.from('members').select('pair_id').eq('user_id', userId).maybeSingle();
  if (me.error) throw me.error;
  if (!me.data) return null;
  const pairId = me.data.pair_id as string;

  const [pair, members, settlements] = await Promise.all([
    supabase.from('pairs').select('*').eq('id', pairId).single(),
    supabase.from('members').select('*').eq('pair_id', pairId).order('slot'),
    supabase.from('settlements').select('*').eq('pair_id', pairId).order('settled_at', { ascending: false }),
  ]);
  if (pair.error) throw pair.error;
  if (members.error) throw members.error;
  if (settlements.error) throw settlements.error;

  // 支払いは 1000 件ずつ全件取得
  const payments: Payment[] = [];
  for (let from = 0; ; from += 1000) {
    const res = await supabase
      .from('payments')
      .select('*')
      .eq('pair_id', pairId)
      .order('paid_on', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, from + 999);
    if (res.error) throw res.error;
    payments.push(...(res.data as Payment[]));
    if (res.data.length < 1000) break;
  }

  return {
    pair: pair.data as Pair,
    members: members.data as Member[],
    payments,
    settlements: settlements.data as Settlement[],
  };
}

export function usePairData(session: Session) {
  const userId = session.user.id;
  const [state, setState] = useState<LoadState>(() => {
    // オフライン閲覧用: 前回のデータを先に表示する
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as { userId: string; data: PairData };
        if (cached.userId === userId) return { status: 'ready', data: cached.data, offline: true };
      }
    } catch {
      /* ignore */
    }
    return { status: 'loading' };
  });

  const reload = useCallback(async () => {
    try {
      const data = await fetchAll(userId);
      if (!data) {
        localStorage.removeItem(CACHE_KEY);
        setState({ status: 'no-pair' });
        return;
      }
      localStorage.setItem(CACHE_KEY, JSON.stringify({ userId, data }));
      setState({ status: 'ready', data, offline: false });
    } catch (e) {
      setState((prev) =>
        prev.status === 'ready'
          ? { ...prev, offline: true }
          : { status: 'error', message: e instanceof Error ? e.message : String((e as { message?: string }).message ?? e) },
      );
    }
  }, [userId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const pairId = state.status === 'ready' ? state.data.pair.id : null;

  // リアルタイム同期: 相手の変更が来たら読み直す
  useEffect(() => {
    if (!pairId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void reload(), 300);
    };
    const channel = supabase
      .channel(`pair-${pairId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'payments', filter: `pair_id=eq.${pairId}` }, schedule)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'settlements', filter: `pair_id=eq.${pairId}` }, schedule)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'members', filter: `pair_id=eq.${pairId}` }, schedule)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pairs', filter: `id=eq.${pairId}` }, schedule)
      .subscribe();

    // アプリに戻ってきたとき・オンラインに戻ったときも読み直す
    const onVisible = () => document.visibilityState === 'visible' && schedule();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', schedule);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', schedule);
      void supabase.removeChannel(channel);
    };
  }, [pairId, reload]);

  return { state, reload };
}

/** 画面で使う「自分 / 相手」の情報 */
export function usePeople(data: PairData | null, userId: string) {
  return useMemo(() => {
    const mine = data?.members.find((m) => m.user_id === userId);
    const mySlot: Slot = mine?.slot ?? 1;
    const otherSlot: Slot = mySlot === 1 ? 2 : 1;
    const other = data?.members.find((m) => m.slot === otherSlot);
    const nameOf = (slot: Slot) => {
      if (slot === mySlot) return mine?.display_name || '自分';
      return other?.display_name || '相手';
    };
    return { mySlot, otherSlot, hasPartner: !!other, nameOf, mine, other };
  }, [data, userId]);
}

export type People = ReturnType<typeof usePeople>;
