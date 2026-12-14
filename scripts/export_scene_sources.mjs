import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const OUT_DIR = path.resolve('d:/Gemini/work/personal/assets_inbox/scene_upgrades/_source');
fs.mkdirSync(OUT_DIR, { recursive: true });

const PORT = 3099;
let savedCount = 0;

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  if (url.pathname === '/save' && req.method === 'POST') {
    const id = (url.searchParams.get('id') || 'unknown').replace(/[^a-z0-9_]/gi, '');
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const dataUrl = Buffer.concat(chunks).toString('utf8');
      const b64 = dataUrl.replace(/^data:image\/png;base64,/, '');
      const outPath = path.join(OUT_DIR, `${id}.png`);
      fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
      savedCount += 1;
      console.log(`  [${savedCount}] Saved ${id}.png (${fs.statSync(outPath).size} bytes)`);
      res.writeHead(200);
      res.end('ok');
    });
    return;
  }

  if (url.pathname === '/done' && req.method === 'POST') {
    res.writeHead(200);
    res.end('bye');
    console.log(`EXPORT COMPLETE: ${savedCount} scenes saved to ${OUT_DIR}`);
    setTimeout(() => {
      server.close();
      process.exit(0);
    }, 300);
    return;
  }

  res.writeHead(404);
  res.end('not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Receiver listening on http://127.0.0.1:${PORT}, launching headless Edge...`);
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const child = spawn(
    edgePath,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-web-security',
      '--window-size=1280,720',
      `http://localhost:3001/?export_scenes_port=${PORT}`,
    ],
    { stdio: 'ignore' }
  );
  setTimeout(() => {
    try { child.kill(); } catch {}
    console.error('Timed out waiting for scene export.');
    process.exit(1);
  }, 45000);
});
