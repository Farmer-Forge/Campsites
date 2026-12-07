// SERVE-SPA — a small static server for the app's production build that
// answers the way Vercel does. Used by console-check.mjs (the gate's app
// check), the other ralphloop/*-check.mjs scripts and review.sh (the review
// app on 4200). No packages: Node's own http module.
//
//   node ralphloop/serve-spa.mjs <build dir> [port] [host]
//
// 1. Files first (Vercel's "filesystem" step): a path that names a file serves
//    it; a path without a file extension whose <path>/index.html exists serves
//    that (a prerendered page, e.g. /about → about/index.html).
// 2. Then vercel.json's "routes" (read from the current directory, the repo
//    root), in order, after { "handle": "filesystem" }: the first whose "src"
//    matches the whole path serves its "dest" file with its "status" (200 if
//    none). This is how client-only pages get index.csr.html and unknown paths
//    a 404.
// 3. With no "routes" in vercel.json (a build from before prerendering), any
//    path without a file extension serves index.html, as the old rewrite did.
// Anything else (a missing file with an extension) is a plain 404.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.map': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

async function isFile(p) {
  try {
    return (await stat(p)).isFile();
  } catch {
    return false;
  }
}

// vercel.json's routes after { "handle": "filesystem" }, as [{ re, dest, status }];
// null when there's no vercel.json or it has no routes. It's read from the current directory (the
// checkout or worktree under test), not next to this file: the gate runs the loop's own copy of
// this script. A vercel.json that doesn't parse is an error, never a silent fallback.
function loadRoutes() {
  let text;
  try {
    text = readFileSync('vercel.json', 'utf8');
  } catch {
    return null;
  }
  const config = JSON.parse(text);
  if (!Array.isArray(config.routes)) return null;
  const at = config.routes.findIndex((r) => r.handle === 'filesystem');
  return config.routes
    .slice(at + 1)
    .filter((r) => typeof r.src === 'string' && typeof r.dest === 'string')
    .map((r) => ({ re: new RegExp(`^${r.src}$`, 'i'), dest: r.dest, status: r.status ?? 200 }));
}

// serveSpa(root, port, host) → { server, url }. port 0 picks a free one.
export async function serveSpa(rootDir, port = 0, host = '127.0.0.1') {
  const root = resolve(rootDir);
  const index = join(root, 'index.html');
  if (!(await isFile(index))) throw new Error(`serve-spa: no index.html in ${root} (is this a build?)`);
  const routes = loadRoutes();

  const server = createServer(async (req, res) => {
    try {
      let path;
      try {
        path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      } catch {
        res.writeHead(400, { 'Content-Type': 'text/plain' }).end('Bad request');
        return;
      }
      let file = normalize(join(root, path));
      if (file !== root && !file.startsWith(root + sep)) {
        res.writeHead(403).end();
        return;
      }
      let status = 200;
      if (!(await isFile(file))) {
        const page = join(file, 'index.html');
        if (!extname(path) && (await isFile(page))) {
          file = page;
        } else if (routes) {
          const route = routes.find((r) => r.re.test(path));
          if (!route) {
            res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
            return;
          }
          file = join(root, route.dest);
          status = route.status;
        } else if (!extname(path)) {
          file = index;
        } else {
          res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
          return;
        }
      }
      const body = await readFile(file);
      res.writeHead(status, { 'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream' });
      res.end(body);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain' }).end(String(err));
    }
  });
  await new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, host, ok);
  });
  return { server, url: `http://${host}:${server.address().port}` };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [dir, port = '4200', host = '0.0.0.0'] = process.argv.slice(2);
  if (!dir) {
    console.error('usage: node serve-spa.mjs <build dir> [port] [host]');
    process.exit(2);
  }
  const { url } = await serveSpa(dir, Number(port), host);
  console.log(`serve-spa: ${resolve(dir)} at ${url}`);
}
