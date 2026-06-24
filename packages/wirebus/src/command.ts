/**
 * Build, sign and send Wirebus commands as Solana transactions.
 *
 * A command transaction has two instructions: a Memo carrying the v1 envelope,
 * and a small transfer to the app's control address so the relayer's
 * subscription catches it. There is no wallet connection: you either sign the
 * transaction with your own Keypair (scripts, agents, CLIs) or hand the built
 * transaction to a wallet to sign and send.
 */
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
  type Commitment,
} from '@solana/web3.js';
import { encodeEnvelope, type EnvelopeInput } from './envelope';
import { buildMemoInstruction } from './memo';

export interface CommandInput extends EnvelopeInput {
  /** The app's control address (its on-chain inbox). */
  controlAddress: string | PublicKey;
}

/** Lamports transferred to the inbox so the tx "mentions" it. Safely rent-exempt
 *  for a fresh (zero-data) account; override when the inbox already exists. */
export const DEFAULT_REFERENCE_LAMPORTS = 1_000_000;

/**
 * Builds an UNSIGNED command transaction. Set the recentBlockhash and sign it
 * with your wallet or Keypair, then send it. The fee payer is `payer`.
 */
export function buildCommandTransaction(
  input: CommandInput & { payer: PublicKey; referenceLamports?: number },
): Transaction {
  const memo = encodeEnvelope(input);
  const control = new PublicKey(input.controlAddress);
  const lamports = input.referenceLamports ?? DEFAULT_REFERENCE_LAMPORTS;

  const tx = new Transaction().add(
    SystemProgram.transfer({ fromPubkey: input.payer, toPubkey: control, lamports }),
    buildMemoInstruction(memo),
  );
  tx.feePayer = input.payer;
  return tx;
}

/**
 * Builds, signs (with `signer`) and sends a command, returning the transaction
 * signature. Uses the chain's rent-exempt minimum for the inbox reference unless
 * `referenceLamports` is given. Ideal for scripts, bots and agents.
 */
export async function sendCommand(
  connection: Connection,
  signer: Keypair,
  input: CommandInput & { referenceLamports?: number; commitment?: Commitment },
): Promise<string> {
  const memo = encodeEnvelope(input);
  const control = new PublicKey(input.controlAddress);
  const lamports = input.referenceLamports ?? (await connection.getMinimumBalanceForRentExemption(0));

  const tx = new Transaction().add(
    SystemProgram.transfer({ fromPubkey: signer.publicKey, toPubkey: control, lamports }),
    buildMemoInstruction(memo),
  );
  return sendAndConfirmTransaction(connection, tx, [signer], {
    commitment: input.commitment ?? 'confirmed',
  });
}
