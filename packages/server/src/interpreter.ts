/**
 * The interpreter: route a decoded command to the right app, validate its args,
 * authorize the signer, dedupe by signature, and run the handler serially per
 * app. `serve()` wires this to the websocket listener so a few lines is a whole
 * backend.
 */
import type { Connection, Commitment } from '@solana/web3.js';
import { runSerial } from './queue';
import { watchCommands, type Subscription } from './listener';
import type { AppDef, CommandContext, CommandDef, CommandOutcome, IncomingCommand } from './types';

export interface InterpreterOptions {
  apps: AppDef[];
  /** Accept any signer (demo). Default false: require an app allowlist. */
  openMode?: boolean;
  /** Observability hook called for every outcome (done/error/rejected). */
  onOutcome?: (outcome: CommandOutcome) => void;
}

export interface Interpreter {
  process: (incoming: IncomingCommand) => Promise<CommandOutcome>;
}

/** Builds an interpreter over a set of apps. Use it directly, or via serve(). */
export function createInterpreter(opts: InterpreterOptions): Interpreter {
  const byControl = new Map<string, AppDef>();
  for (const a of opts.apps) byControl.set(a.controlAddress.toString(), a);
  const seen = new Set<string>();

  async function process(incoming: IncomingCommand): Promise<CommandOutcome> {
    const base: CommandOutcome = {
      signature: incoming.signature,
      signer: incoming.signer,
      controlAddress: incoming.controlAddress,
      slot: incoming.slot,
      status: 'rejected',
    };
    const finish = (o: CommandOutcome): CommandOutcome => {
      opts.onOutcome?.(o);
      return o;
    };

    if (seen.has(incoming.signature)) return { ...base, error: 'duplicate signature' };

    const app = byControl.get(incoming.controlAddress);
    if (!app) return finish({ ...base, error: 'No app registered for this control address.' });
    base.namespace = app.namespace;

    const cmdName = incoming.envelope.cmd;
    const args = incoming.envelope.args ?? {};
    base.cmd = cmdName;
    base.args = args;

    const def = app.commands[cmdName];
    if (!def) return finish({ ...base, error: `Unknown command "${cmdName}".` });

    let validated: Record<string, unknown> = args;
    if (def.schema) {
      try {
        validated = (def.schema.parse(args) as Record<string, unknown>) ?? args;
      } catch (e) {
        return finish({ ...base, error: `Invalid args: ${(e as Error).message}` });
      }
    }
    base.args = validated;

    const authError = authorize(app, def, incoming.signer, !!opts.openMode);
    if (authError) return finish({ ...base, error: authError });

    seen.add(incoming.signature);
    return runSerial(incoming.controlAddress, async () => {
      const ctx: CommandContext = {
        signer: incoming.signer,
        signature: incoming.signature,
        controlAddress: incoming.controlAddress,
        args: validated,
        raw: incoming,
      };
      try {
        const result = await def.handler(ctx);
        return finish({ ...base, status: 'done', result });
      } catch (e) {
        return finish({ ...base, status: 'error', error: (e as Error).message });
      }
    });
  }

  return { process };
}

function authorize(app: AppDef, def: CommandDef, signer: string, openMode: boolean): string | null {
  if (openMode) return null;
  const roles = app.allowlist?.[signer];
  if (!roles) return 'Signer is not authorized for this app.';
  if (def.roles && def.roles.length > 0 && !def.roles.some((r) => roles.includes(r))) {
    return `Signer lacks a required role (${def.roles.join(', ')}).`;
  }
  return null;
}

export interface ServeOptions extends InterpreterOptions {
  commitment?: Commitment;
  backfillIntervalMs?: number;
  onError?: (err: Error, signature?: string) => void;
}

/**
 * The one-liner backend: listen for commands on every app's control address and
 * run them through the interpreter. Returns a subscription with stop().
 */
export function serve(connection: Connection, opts: ServeOptions): Subscription {
  const interp = createInterpreter(opts);
  return watchCommands(
    connection,
    {
      controlAddresses: opts.apps.map((a) => a.controlAddress),
      commitment: opts.commitment,
      backfillIntervalMs: opts.backfillIntervalMs,
      onError: opts.onError,
    },
    (cmd) => {
      void interp.process(cmd);
    },
  );
}
