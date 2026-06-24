/** SPL Memo helpers. */
import { PublicKey, TransactionInstruction } from '@solana/web3.js';

/** The SPL Memo program (v2). */
export const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');

/** Builds a Memo instruction carrying the given UTF-8 string (the envelope JSON). */
export function buildMemoInstruction(memo: string): TransactionInstruction {
  return new TransactionInstruction({
    keys: [],
    programId: MEMO_PROGRAM_ID,
    data: Buffer.from(memo, 'utf8'),
  });
}
