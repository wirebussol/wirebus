import type { EnvelopeV1 } from 'wirebus';
import type { PublicKey } from '@solana/web3.js';

/** A command decoded from a confirmed transaction. */
export interface IncomingCommand {
  /** Transaction signature, the unique idempotency key. */
  signature: string;
  /** The signer (caller), proven by the transaction. */
  signer: string;
  /** The control address (app inbox) the command was sent to. */
  controlAddress: string;
  /** The decoded, validated v1 envelope. */
  envelope: EnvelopeV1;
  slot?: number;
  blockTime?: number | null;
}

/** Context passed to a command handler. */
export interface CommandContext {
  signer: string;
  signature: string;
  controlAddress: string;
  args: Record<string, unknown>;
  raw: IncomingCommand;
}

export type Handler = (ctx: CommandContext) => Promise<unknown> | unknown;

/** A schema with a zod-compatible `parse` (throws on invalid). Optional. */
export interface ArgSchema {
  parse: (input: unknown) => unknown;
}

/** One command: its (optional) schema, allowed roles, and handler. */
export interface CommandDef {
  schema?: ArgSchema;
  roles?: string[];
  description?: string;
  handler: Handler;
}

/** An app: a namespace, its inbox, and its command language. */
export interface AppDef {
  namespace: string;
  controlAddress: string | PublicKey;
  description?: string;
  /** signer -> roles. Used when openMode is false. */
  allowlist?: Record<string, string[]>;
  commands: Record<string, CommandDef>;
}

export type CommandStatus = 'done' | 'error' | 'rejected';

/** The result of interpreting a command. */
export interface CommandOutcome {
  signature: string;
  signer: string;
  controlAddress: string;
  namespace?: string;
  cmd?: string;
  args?: Record<string, unknown>;
  status: CommandStatus;
  result?: unknown;
  error?: string;
  slot?: number;
}
