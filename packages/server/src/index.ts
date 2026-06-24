/**
 * @wirebus/server — build your own backend on Solana.
 *
 * Listen for signed command transactions over a websocket (with backfill so
 * nothing is missed), then validate, authorize and run them. Pairs with the
 * `wirebus` client SDK that sends the commands.
 */
export const VERSION = '0.1.0';

export { watchCommands, type WatchOptions, type Subscription } from './listener';
export { createInterpreter, serve, type Interpreter, type InterpreterOptions, type ServeOptions } from './interpreter';
export { extractCommand, type Extracted } from './extract';

export type {
  IncomingCommand,
  CommandContext,
  Handler,
  ArgSchema,
  CommandDef,
  AppDef,
  CommandStatus,
  CommandOutcome,
} from './types';

// Re-export the frozen envelope helpers from the client for convenience.
export { decodeEnvelope, encodeEnvelope, isEnvelopeV1, type EnvelopeV1 } from 'wirebus';
