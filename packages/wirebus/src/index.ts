/**
 * wirebus — drive any backend on Solana with signed JSON commands.
 *
 * No wallet connection: build a command, sign it as a transaction (your wallet,
 * a Keypair, a CLI or an agent), and send it. A Wirebus backend interprets it.
 */
export const VERSION = '0.1.1';

export {
  ENVELOPE_VERSION,
  MAX_MEMO_BYTES,
  encodeEnvelope,
  decodeEnvelope,
  isEnvelopeV1,
  type EnvelopeV1,
  type EnvelopeInput,
} from './envelope';

export { MEMO_PROGRAM_ID, buildMemoInstruction } from './memo';

export {
  buildCommandTransaction,
  sendCommand,
  DEFAULT_REFERENCE_LAMPORTS,
  type CommandInput,
} from './command';
