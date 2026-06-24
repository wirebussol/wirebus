/**
 * The frozen Wirebus v1 command envelope.
 *
 * A command is a small JSON object carried in a transaction memo. This is the
 * stable contract every client and interpreter speaks. Do not change v1; add a
 * v2 envelope if the shape ever needs to evolve.
 */
export const ENVELOPE_VERSION = 1 as const;

/** A transaction caps near 1232 bytes, so the envelope is bounded well under it. */
export const MAX_MEMO_BYTES = 900;

export interface EnvelopeV1 {
  /** Protocol version. Always 1. */
  v: 1;
  /** Command name, routed to a handler by the app that owns the control address. */
  cmd: string;
  /** Optional typed arguments, validated per command by the interpreter. */
  args?: Record<string, unknown>;
  /** Optional caller nonce (the tx signature is already the unique key). */
  nonce?: string;
  /** Optional expiry, unix seconds. The interpreter rejects expired commands. */
  exp?: number;
}

export interface EnvelopeInput {
  cmd: string;
  args?: Record<string, unknown>;
  nonce?: string;
  exp?: number;
}

function byteLength(s: string): number {
  return new TextEncoder().encode(s).length;
}

/** Builds and serializes a v1 envelope. Throws if it exceeds the memo limit. */
export function encodeEnvelope(input: EnvelopeInput): string {
  if (!input.cmd || input.cmd.length < 1 || input.cmd.length > 64) {
    throw new Error('cmd is required and must be 1..64 characters.');
  }
  const env: EnvelopeV1 = { v: ENVELOPE_VERSION, cmd: input.cmd };
  if (input.args !== undefined) env.args = input.args;
  if (input.nonce !== undefined) env.nonce = input.nonce;
  if (input.exp !== undefined) env.exp = input.exp;

  const json = JSON.stringify(env);
  if (byteLength(json) > MAX_MEMO_BYTES) {
    throw new Error(`Command envelope is too large (> ${MAX_MEMO_BYTES} bytes). Use a smaller payload or an off-chain blob reference.`);
  }
  return json;
}

/** Parses and validates a memo string into a v1 envelope. Throws if invalid. */
export function decodeEnvelope(memo: string): EnvelopeV1 {
  let json: unknown;
  try {
    json = JSON.parse(memo);
  } catch {
    throw new Error('Memo is not valid JSON.');
  }
  if (!isEnvelopeV1(json)) throw new Error('Memo is not a valid v1 command envelope.');
  if (json.exp !== undefined && json.exp * 1000 < Date.now()) {
    throw new Error('Command expired (exp is in the past).');
  }
  return json;
}

/** Type guard for a v1 envelope (shape only; does not check expiry). */
export function isEnvelopeV1(x: unknown): x is EnvelopeV1 {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  if (o.v !== ENVELOPE_VERSION) return false;
  if (typeof o.cmd !== 'string' || o.cmd.length < 1 || o.cmd.length > 64) return false;
  if (o.args !== undefined && (typeof o.args !== 'object' || o.args === null)) return false;
  if (o.nonce !== undefined && typeof o.nonce !== 'string') return false;
  if (o.exp !== undefined && typeof o.exp !== 'number') return false;
  return true;
}
