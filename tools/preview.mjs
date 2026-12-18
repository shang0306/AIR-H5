#!/usr/bin/env node
/* ============================================================
   AIR-H5 本地预览服务器（模拟 GitHub Pages 子路径）
   访问地址：http://127.0.0.1:<PORT>/AIR-H5/
   默认端口 4173，可通过环境变量 PORT 覆盖。
   ============================================================ */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PREFIX = '/AIR-H5';
const PORT = Number(process.env.PORT || 4173);
const HOST = '127.0.0.1';

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.ico': 'image/x-icon',
    '.svg': 'image/svg+xml',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.txt': 'text/plain; charset=utf-8',
    '.exe': 'application/octet-stream'
};

const server = createServer((req, res) => {
    try {
        const url = new URL(req.url || '/', `http://${req.headers.host || HOST}`);
        let pathname;
        try {
            pathname = decodeURIComponent(url.pathname);
        } catch {
            res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Bad Request');
            return;
        }

        if (pathname === '/' || pathname === PREFIX) {
            res.writeHead(302, { Location: `${PREFIX}/` });
            res.end();
            return;
        }
        if (!pathname.startsWith(`${PREFIX}/`)) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end(`仅模拟 GitHub Pages 项目路径，请访问 http://${HOST}:${PORT}${PREFIX}/`);
            return;
        }

        const rel = pathname.slice(PREFIX.length + 1) || 'index.html';
        const filePath = path.resolve(ROOT, rel);
        const relative = path.relative(ROOT, filePath);
        if (relative.startsWith('..') || path.isAbsolute(relative)) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Forbidden');
            return;
        }
        if (!existsSync(filePath)) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end(`404 Not Found: ${pathname}`);
            return;
        }
        let finalPath = filePath;
        if (statSync(finalPath).isDirectory()) {
            finalPath = path.join(finalPath, 'index.html');
            if (!existsSync(finalPath)) {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end(`404 Not Found: ${pathname}`);
                return;
            }
        }
        const stat = statSync(finalPath);
        const ext = path.extname(finalPath).toLowerCase();
        res.writeHead(200, {
            'Content-Type': MIME[ext] || 'application/octet-stream',
            'Content-Length': stat.size,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff'
        });
        if (req.method === 'HEAD') {
            res.end();
            return;
        }
        createReadStream(finalPath).pipe(res);
    } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(`500 Internal Server Error: ${err.message}`);
    }
});

server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`端口 ${PORT} 已被占用，请使用 PORT=其他端口 npm run preview`);
    } else {
        console.error(err);
    }
    process.exit(1);
});

server.listen(PORT, HOST, () => {
    console.log(`AIR-H5 预览服务已启动（模拟 GitHub Pages 子路径）：`);
    console.log(`  http://${HOST}:${PORT}${PREFIX}/`);
    console.log('按 Ctrl+C 停止服务');
});
