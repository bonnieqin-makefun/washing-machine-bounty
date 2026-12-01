const fs = require('fs');
const crypto = require('crypto');
const sdk = require('@makedotfun/sdk');
const bs58 = require('bs58').default;
const nacl = require('tweetnacl');
const ORIGIN = 'https://make.fun';
async function main() {
  const cfg = JSON.parse(fs.readFileSync('submit-config.json', 'utf8'));
  const slug = 'u-rainaaprilia-the-funniest-thing-your-washing-f35fe2c3';
  const repoUrl = 'https://github.com/bonnieqin-makefun/washing-machine-bounty';
  const commitSha = cfg.commit_sha;
  const walletAddress = cfg.wallet;
  const seed = Buffer.from(process.env.WALLET_SEED, 'hex');
  const kp = nacl.sign.keyPair.fromSeed(new Uint8Array(seed));
  const signBase58 = (text) => bs58.encode(Buffer.from(nacl.sign.detached(new TextEncoder().encode(text), kp.secretKey)));
  const derived = bs58.encode(Buffer.from(kp.publicKey));
  console.log('derived wallet:', derived);
  if (derived !== walletAddress) { console.log('WALLET MISMATCH'); return; }
  const apiKey = process.env.MAKEFUN_API_KEY;
  const meRes = await fetch(ORIGIN + '/api/me', { headers: { 'x-api-key': apiKey } });
  console.log('ME status:', meRes.status);
  const me = await meRes.json().catch(() => ({}));
  console.log('ME user:', me.user && me.user.username, 'id:', me.user && me.user.id);
  const walRes = await fetch(ORIGIN + '/api/me/wallets', { headers: { 'x-api-key': apiKey } });
  console.log('WALLETS status:', walRes.status);
  const wal = await walRes.json().catch(() => ({}));
  const wallets = (wal.wallets || []);
  console.log('wallets:', JSON.stringify(wallets.map(w => w.address || w.wallet)));
  const registered = wallets.some(w => (w.address || w.wallet) === walletAddress);
  if (!registered) {
    const wmsg = sdk.formatWalletMessage({ accountId: me.user.id, wallet: walletAddress, issuedAt: new Date().toISOString() });
    console.log('WALLET MESSAGE:', JSON.stringify(wmsg));
    const wsig = signBase58(wmsg);
    const regRes = await fetch(ORIGIN + '/api/me/wallets', { method: 'POST', headers: { 'x-api-key': apiKey, 'content-type': 'application/json' }, body: JSON.stringify({ message: wmsg, signature: wsig }) });
    console.log('REGISTER status:', regRes.status);
    const regBody = await regRes.text();
    console.log('REGISTER body:', regBody.slice(0, 600));
  } else { console.log('wallet already registered'); }
  const sessionBytes = fs.readFileSync('session-2026-12-01-washing-machine.json');
  const runBytes = fs.readFileSync('makefun-run.json');
  const sessionSha = crypto.createHash('sha256').update(sessionBytes).digest('hex');
  const runSha = crypto.createHash('sha256').update(runBytes).digest('hex');
  console.log('SESSION sha256:', sessionSha, 'bytes:', sessionBytes.length);
  console.log('RUN sha256:', runSha, 'bytes:', runBytes.length);
  const hashA = await sdk.looseTranscriptsSha256([sessionSha]);
  const hashB = await sdk.looseTranscriptsSha256([sessionSha, runSha]);
  console.log('TRANSCRIPTS hash A (session only):', hashA);
  console.log('TRANSCRIPTS hash B (session+run):', hashB);
  const candidates = [hashA, hashB];
  let subId = null;
  for (let i = 0; i < candidates.length; i++) {
    const th = candidates[i];
    const entryMessage = ['make.fun entry v1', 'Domain: make.fun', 'Competition: ' + slug, 'Repo: ' + repoUrl, 'Commit: ' + commitSha, 'Transcripts: ' + th, 'Wallet: ' + walletAddress, 'Nonce: ' + sdk.newEntryNonce(), 'Issued At: ' + new Date().toISOString()].join(String.fromCharCode(10));
    console.log('ENTRY MESSAGE [' + i + ']:', JSON.stringify(entryMessage));
    const entrySig = signBase58(entryMessage);
    console.log('ENTRY SIG [' + i + ']:', entrySig.slice(0, 20) + '...');
    try { const v = await sdk.entryMessageVerify(entryMessage, entrySig, walletAddress); console.log('ENTRY VERIFY [' + i + ']:', v); } catch (e) { console.log('ENTRY VERIFY [' + i + '] error:', String(e).slice(0, 200)); }
    const form = new FormData();
    form.append('repo_url', repoUrl);
    form.append('commit_sha', commitSha);
    form.append('title', 'I ate one sock. Just one. Every single time.');
    form.append('entry_message', entryMessage);
    form.append('entry_signature', entrySig);
    form.append('transcripts', new Blob([sessionBytes], { type: 'application/json' }), 'session-2026-12-01-washing-machine.json');
    form.append('makefun-run.json', new Blob([runBytes], { type: 'application/json' }), 'makefun-run.json');
    const subRes = await fetch(ORIGIN + '/api/competitions/' + slug + '/submissions', { method: 'POST', headers: { 'x-api-key': apiKey }, body: form });
    const subBody = await subRes.text();
    console.log('SUBMIT status [' + i + ']:', subRes.status);
    console.log('SUBMIT body [' + i + ']:', subBody);
    let subJson = null;
    try { subJson = JSON.parse(subBody); } catch (e) {}
    if (subJson && subJson.detail) { console.log('SUBMIT detail [' + i + ']:', subJson.detail); }
    if (subRes.status >= 200 && subRes.status < 300 && subJson && subJson.id) { subId = subJson.id; break; }
    if (subRes.status >= 200 && subRes.status < 300) { console.log('submit ok but no id'); break; }
    console.log('candidate [' + i + '] rejected, trying next');
  }
  console.log('SUBMISSION ID:', subId);
  if (subId) {
    const stRes = await fetch(ORIGIN + '/api/submissions/' + subId + '/status', { headers: { 'x-api-key': apiKey } });
    const stBody = await stRes.text();
    console.log('STATUS check:', stRes.status, stBody.slice(0, 800));
  }
  console.log('SUBMIT_DONE');
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
