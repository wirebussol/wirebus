/** Extract the memo command + signer + control address from a parsed transaction. */
import type { ParsedTransactionWithMeta } from '@solana/web3.js';

const MEMO_PROGRAM_ID = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';

export interface Extracted {
  memo: string;
  signer: string;
  controlAddress: string;
  slot: number;
  blockTime?: number | null;
}

/** Returns the command if `tx` carries a memo and touches one of `controlAddrs`. */
export function extractCommand(
  tx: ParsedTransactionWithMeta,
  controlAddrs: Set<string>,
): Extracted | null {
  if (!tx.transaction || tx.meta?.err) return null;

  const keys = tx.transaction.message.accountKeys;
  const accountStrings = keys.map((k) => (typeof k === 'string' ? k : k.pubkey.toString()));

  const controlAddress = accountStrings.find((k) => controlAddrs.has(k));
  if (!controlAddress) return null;

  const signerKey = keys.find((k) => typeof k !== 'string' && k.signer);
  const signer =
    signerKey && typeof signerKey !== 'string' ? signerKey.pubkey.toString() : accountStrings[0];

  const allIxs: any[] = [
    ...tx.transaction.message.instructions,
    ...(tx.meta?.innerInstructions?.flatMap((i) => i.instructions) ?? []),
  ];

  let memo: string | null = null;
  for (const ix of allIxs) {
    const programId = (ix.programId && ix.programId.toString()) || '';
    const isMemo = programId === MEMO_PROGRAM_ID || ix.program === 'spl-memo';
    if (!isMemo) continue;
    if (typeof ix.parsed === 'string') memo = ix.parsed;
    else if (typeof ix.parsed?.info === 'string') memo = ix.parsed.info;
    if (memo) break;
  }
  if (!memo) return null;

  return { memo, signer, controlAddress, slot: tx.slot, blockTime: tx.blockTime };
}
