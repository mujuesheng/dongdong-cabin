import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const OUT_DIR = path.resolve(
  process.env.EXPORT_OUT_DIR || path.join(process.cwd(), 'assets_inbox', 'scene_upgrades', '_source')
);
fs.mkdirSync(OUT_DIR, { recursive: true });

const EDGE_BIN =
  process.env.EDGE_BIN ||
  (process.platform === 'win32'
    ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
    : 'microsoft-edge');

const ALLOWED_ORIGIN = 'http://localhost:3001';
const MAX_BODY_BYTES = 16 * 1024 * 1024;
const PORT = 3099;
let savedCount = 0;
let edgeChild = null;
let timeoutHandle = null;

function killEdgeChild() {
  if (!edgeChild) return;
  const child = edgeChild;
  edgeChild = null;
  try {
    child.kill();
  } catch {
    // Ignore if already exited
  }
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  if (url.pathname === '/save' && req.method === 'POST') {
    const id = (url.searchParams.get('id') || '').replace(/[^a-z0-9_]/gi, '') || 'unknown';
    const chunks = [];
    let totalBytes = 0;
    let payloadTooLarge = false;
    req.on('data', (c) => {
      if (payloadTooLarge) return;
      totalBytes += c.length;
      if (totalBytes > MAX_BODY_BYTES) {
        payloadTooLarge = true;
        chunks.length = 0;
        res.writeHead(413, { Connection: 'close' });
        res.end('payload too large', () => {
          req.destroy();
        });
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (payloadTooLarge) return;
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
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
      timeoutHandle = null;
    }
    killEdgeChild();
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
  edgeChild = spawn(
    EDGE_BIN,
    [
      '--headless=new',
      '--disable-gpu',
      '--window-size=1280,720',
      `http://localhost:3001/?export_scenes_port=${PORT}`,
    ],
    { stdio: 'ignore' }
  );
  edgeChild.on('error', (err) => {
    console.error(`[export_scene_sources] Failed to launch Edge (${EDGE_BIN}):`, err);
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
      timeoutHandle = null;
    }
    edgeChild = null;
    server.close();
    process.exit(1);
  });
  timeoutHandle = setTimeout(() => {
    killEdgeChild();
    console.error('Timed out waiting for scene export.');
    process.exit(1);
  }, 45000);
});
