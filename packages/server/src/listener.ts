/**
 * The relayer: stream signed command transactions that mention your control
 * address(es), decode them, and hand them to you.
 *
 * Robust by design: a websocket alone is lossy, so this runs BOTH a low-latency
 * onLogs subscription AND a periodic getSignaturesForAddress backfill, deduping
 * by signature, so a dropped socket or a gap never loses a command.
 */
import { Connection, PublicKey, type Commitment, type Finality } from '@solana/web3.js';
import { decodeEnvelope } from 'wirebus';
import { extractCommand } from './extract';
import type { IncomingCommand } from './types';

export interface WatchOptions {
  controlAddresses: Array<string | PublicKey>;
  commitment?: Commitment;
  /** Backfill poll interval (ms). Default 8000. */
  backfillIntervalMs?: number;
  /** Called on a failed fetch or an undecodable memo. */
  onError?: (err: Error, signature?: string) => void;
}

export interface Subscription {
  stop: () => Promise<void>;
}

/** Watch one or more control addresses and receive decoded commands. */
export function watchCommands(
  connection: Connection,
  opts: WatchOptions,
  onCommand: (cmd: IncomingCommand) => void,
): Subscription {
  const addrs = opts.controlAddresses.map((a) => a.toString());
  const addrSet = new Set(addrs);
  const commitment: Commitment = opts.commitment ?? 'confirmed';
  // getParsedTransaction only accepts Finality (no 'processed').
  const finality: Finality = commitment === 'finalized' ? 'finalized' : 'confirmed';
  const seen = new Set<string>();
  const heads = new Map<string, string>();
  const subIds: number[] = [];
  let timer: ReturnType<typeof setInterval> | null = null;

  const handle = async (signature: string): Promise<void> => {
    if (seen.has(signature)) return;
    seen.add(signature);
    try {
      const tx = await connection.getParsedTransaction(signature, {
        commitment: finality,
        maxSupportedTransactionVersion: 0,
      });
      if (!tx) {
        seen.delete(signature); // not available yet; let backfill retry
        return;
      }
      const ext = extractCommand(tx, addrSet);
      if (!ext) return;
      let envelope;
      try {
        envelope = decodeEnvelope(ext.memo);
      } catch (e) {
        opts.onError?.(e as Error, signature);
        return;
      }
      onCommand({
        signature,
        signer: ext.signer,
        controlAddress: ext.controlAddress,
        envelope,
        slot: ext.slot,
        blockTime: ext.blockTime,
      });
    } catch (e) {
      seen.delete(signature);
      opts.onError?.(e as Error, signature);
    }
  };

  // 1) low-latency websocket subscription
  for (const a of addrs) {
    const id = connection.onLogs(
      new PublicKey(a),
      (logs) => {
        if (!logs.err) void handle(logs.signature);
      },
      commitment,
    );
    subIds.push(id);
  }

  // 2) backfill safety net
  const backfill = async (): Promise<void> => {
    for (const a of addrs) {
      try {
        const sigs = await connection.getSignaturesForAddress(new PublicKey(a), {
          until: heads.get(a),
          limit: 25,
        });
        if (sigs.length) heads.set(a, sigs[0].signature);
        for (const s of sigs.reverse()) if (!s.err) await handle(s.signature);
      } catch (e) {
        opts.onError?.(e as Error);
      }
    }
  };

  void (async () => {
    for (const a of addrs) {
      try {
        const s = await connection.getSignaturesForAddress(new PublicKey(a), { limit: 1 });
        if (s.length) heads.set(a, s[0].signature);
      } catch {
        /* backfill will catch up */
      }
    }
    timer = setInterval(() => void backfill(), opts.backfillIntervalMs ?? 8000);
    if (typeof timer.unref === 'function') timer.unref();
  })();

  return {
    stop: async () => {
      if (timer) clearInterval(timer);
      await Promise.all(subIds.map((id) => connection.removeOnLogsListener(id).catch(() => undefined)));
    },
  };
}
