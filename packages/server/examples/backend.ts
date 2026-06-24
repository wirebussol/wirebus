/**
 * A minimal Wirebus backend. Run it, then send commands with the `wirebus`
 * client. Every command is a signed transaction, no wallet connection.
 */
import { Connection } from '@solana/web3.js';
import { serve } from '@wirebus/server';

const connection = new Connection('https://api.devnet.solana.com', 'confirmed');

const messages: { signer: string; text: string }[] = [];

const sub = serve(connection, {
  openMode: true,
  apps: [
    {
      namespace: 'board',
      controlAddress: 'YOUR_APP_INBOX_ADDRESS',
      commands: {
        post: {
          // Any object with a throwing `parse` works (zod, valibot, your own).
          schema: { parse: (a: any) => { if (typeof a?.text !== 'string') throw new Error('text required'); return a; } },
          handler: (ctx) => {
            messages.unshift({ signer: ctx.signer, text: (ctx.args as any).text });
            return { count: messages.length };
          },
        },
      },
    },
  ],
  onOutcome: (o) => console.log(`[${o.status}] ${o.namespace}.${o.cmd} by ${o.signer.slice(0, 4)}…`),
});

process.on('SIGINT', async () => {
  await sub.stop();
  process.exit(0);
});

console.log('Wirebus backend listening. Send a board.post command to see it here.');
