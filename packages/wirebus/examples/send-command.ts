/**
 * Send a Wirebus command from a script, bot or agent.
 * Run: ts-node examples/send-command.ts
 */
import { Connection, Keypair } from '@solana/web3.js';
import { sendCommand } from 'wirebus';

async function main() {
  const connection = new Connection('https://api.devnet.solana.com', 'confirmed');

  // Your own key. Never connect a wallet to anything; you sign locally.
  const signer = Keypair.generate(); // replace with Keypair.fromSecretKey(...)

  const signature = await sendCommand(connection, signer, {
    controlAddress: 'CONTROL_ADDRESS_OF_THE_APP',
    cmd: 'post',
    args: { text: 'gm, on-chain' },
  });

  console.log('command sent:', signature);
}

main().catch(console.error);
