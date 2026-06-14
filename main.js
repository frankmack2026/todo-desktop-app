/* ============================================
   待办事项桌面应用 — 启动入口
   本地 HTTP 服务器 + 自动打开浏览器
   ============================================ */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const PORT = 3000;
const HOST = '127.0.0.1';

// MIME 类型映射
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function serveFile(res, filePath) {
  const ext = path.extname(filePath);
  const mime = MIME[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    res.writeHead(200, { 'Content-Type': mime });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  // 安全：只允许 GET 请求，防止路径穿越
  if (req.method !== 'GET') {
    res.writeHead(405);
    res.end('Method Not Allowed');
    return;
  }

  // 解析 URL，去除 query string
  let urlPath = req.url.split('?')[0];

  // 默认首页
  if (urlPath === '/' || urlPath === '') {
    urlPath = '/index.html';
  }

  // 安全的路径拼接（防止 ../ 穿越）
  const safePath = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const filePath = path.join(__dirname, 'src', safePath);

  serveFile(res, filePath);
});

server.listen(PORT, HOST, () => {
  const url = `http://${HOST}:${PORT}`;
  console.log('');
  console.log('  ╔══════════════════════════════════╗');
  console.log('  ║    📋  待办事项应用已启动        ║');
  console.log(`  ║    地址: ${url}            ║`);
  console.log('  ║    按 Ctrl+C 停止               ║');
  console.log('  ╚══════════════════════════════════╝');
  console.log('');

  // 自动打开浏览器
  const platform = process.platform;
  let openCmd;
  if (platform === 'win32') {
    openCmd = `start "" "${url}"`;
  } else if (platform === 'darwin') {
    openCmd = `open "${url}"`;
  } else {
    openCmd = `xdg-open "${url}"`;
  }

  exec(openCmd, (err) => {
    if (err) {
      console.log(`  ⚠️  无法自动打开浏览器，请手动访问: ${url}`);
    }
  });
});
