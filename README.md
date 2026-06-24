# Wirebus

**The command bus for Solana.** Drive any backend with signed JSON commands. Your
users act by signing a transaction, never by connecting a wallet.

You put a small JSON command in a transaction memo and sign it. A Wirebus backend
streams those transactions, validates them, proves the signer from the signature,
and runs the matching handler. Every command is signed, ordered, permanent and
verifiable onchain. There is no wallet connection, so there is no session to phish.

## Packages

| Package | npm | What it does |
|---|---|---|
| [`wirebus`](packages/wirebus) | `npm i wirebus` | Client SDK. Build, sign and send commands as transactions. |
| [`@wirebus/server`](packages/server) | `npm i @wirebus/server` | Listen for command transactions (websocket + backfill) and run them. |

## Live demos

Both run on Solana mainnet, gasless (fees sponsored), and with no wallet connect.

- **Chess** , every move is a signed transaction: https://wirebus.io/chess (source: [`examples/chess`](examples/chess))
- **Pixel canvas** , every pixel is a signed transaction: https://wirebus.io/canvas (source: [`examples/canvas`](examples/canvas))

## Quickstart

```bash
npm install wirebus @wirebus/server @solana/web3.js
```

Send a command (client):

```ts
import { Connection, Keypair } from '@solana/web3.js';
import { sendCommand } from 'wirebus';

const connection = new Connection('https://api.devnet.solana.com', 'confirmed');
const signer = Keypair.fromSecretKey(/* your key */);

await sendCommand(connection, signer, {
  controlAddress: INBOX,
  cmd: 'post',
  args: { text: 'gm, onchain' },
});
```

Build the backend (server):

```ts
import { Connection } from '@solana/web3.js';
import { serve } from '@wirebus/server';

serve(connection, {
  openMode: true,
  apps: [{
    namespace: 'board',
    controlAddress: INBOX,
    commands: {
      post: { handler: (ctx) => board.add(ctx.signer, ctx.args.text) },
    },
  }],
});
```

## The command envelope (v1, frozen)

```jsonc
{
  "v": 1,                    // protocol version, always 1
  "cmd": "post",             // command name
  "args": { "text": "gm" },  // optional, validated per command
  "nonce": "8f3ad9c1",       // optional
  "exp": 1719250000          // optional unix seconds, rejected if in the past
}
```

## Who it is for

Anyone building on Solana: game studios, dApp teams, bot and agent builders, and
any app that wants users to act without ever connecting a wallet.

## Notes

- About 400ms to confirm plus a tiny fee per command. Great for state and turn
  based actions, not for 60fps real time.
- The interpreter runs a fixed, schema validated command set, never arbitrary
  code. Authorization fails closed. Commands are idempotent by signature and run
  serially per app.

## License

MIT. See [LICENSE](LICENSE). Learn more at [wirebus.io](https://wirebus.io).
