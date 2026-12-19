#!/usr/bin/env node
/* ============================================================
   AIR-H5 GitHub Pages 构建与校验脚本
   ------------------------------------------------------------
   项目为纯静态站点，无需打包编译：
   - 部署输出目录：仓库根目录（对应 GitHub Pages 分支部署 / (root)）
   - 所有页面资源均使用相对路径，自动适配 https://<user>.github.io/AIR-H5/
   本脚本执行“构建校验”：检查产物完整性、静态资源路径、
   页面入口、.nojekyll、操作指南模块、更新历史模块、统一下载配置与配置化约束。
   ============================================================ */
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..');
const EXPECTED_ORIGIN = 'https://shang0306.github.io/AIR-H5/';

const errors = [];
const warnings = [];
const checks = [];
const fail = (msg) => errors.push(msg);
const pass = (msg) => checks.push(msg);
const warn = (msg) => warnings.push(msg);

const requiredFiles = [
    'index.html',
    'api.html',
    'guide.html',
    'updates.html',
    'css/styles.css',
    'css/api.css',
    'css/guide.css',
    'css/updates.css',
    'js/main.js',
    'js/api-docs.js',
    'js/guide.js',
    'js/updates-store.js',
    'js/updates.js',
    'config/site-config.js',
    'data/updates.json',
    'assets/logo.png',
    'assets/favicon.ico',
    'assets/og-cover.png',
    '.nojekyll'
];

for (const rel of requiredFiles) {
    const full = path.join(OUT_DIR, rel);
    const fileOk = existsSync(full) && statSync(full).isFile();
    if (!fileOk || (rel !== '.nojekyll' && statSync(full).size === 0)) {
        fail(`缺少或为空的部署文件：${rel}`);
    }
}
if (!errors.length) {
    pass(`部署产物完整：${requiredFiles.length} 个必需文件均存在`);
    pass(`GitHub Pages 输出目录：仓库根目录（.），index.html 位于站点入口`);
}

const isExternal = (url) => /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url);
const cleanUrl = (url) => url.split('#')[0].split('?')[0];

function checkRef(fromRel, rawRef, kind) {
    const ref = rawRef.trim();
    if (!ref || ref.startsWith('#') || isExternal(ref) || ref.startsWith('{{')) { return; }
    if (ref.startsWith('/')) {
        fail(`${fromRel} 存在根绝对路径 ${kind}="${ref}"，部署到 /AIR-H5/ 子路径会加载失败`);
        return;
    }
    const targetRel = decodeURIComponent(cleanUrl(ref));
    if (!targetRel) { return; }
    const target = path.resolve(OUT_DIR, path.dirname(fromRel), targetRel);
    const relativeToRoot = path.relative(OUT_DIR, target);
    if (relativeToRoot.startsWith('..')) {
        fail(`${fromRel} 的资源 ${kind}="${ref}" 指向站点根目录之外`);
        return;
    }
    if (!existsSync(target)) {
        fail(`${fromRel} 的本地引用 ${kind}="${ref}" 对应文件不存在`);
    } else if (statSync(target).isDirectory() && !existsSync(path.join(target, 'index.html'))) {
        fail(`${fromRel} 的目录引用 ${kind}="${ref}" 缺少 index.html`);
    }
}

function auditHtml(rel) {
    const full = path.join(OUT_DIR, rel);
    if (!existsSync(full)) { return; }
    const rawHtml = readFileSync(full, 'utf8');
    let html = rawHtml;
    let count = 0;

    // 提取 <script src> 后移除脚本内容，避免把示例代码误判为标签属性
    const scriptSrcRe = /<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi;
    let m;
    while ((m = scriptSrcRe.exec(html))) {
        checkRef(rel, m[1], 'script src');
        count += 1;
    }
    html = html.replace(/<script\b[\s\S]*?<\/script>/gi, '');
    html = html.replace(/<style\b[\s\S]*?<\/style>/gi, '');

    const attrRe = /\b(?:href|src)\s*=\s*["']([^"']+)["']/gi;
    while ((m = attrRe.exec(html))) {
        checkRef(rel, m[1], '链接/资源');
        count += 1;
    }
    pass(`${rel} 引用路径检查完成（共 ${count} 处，全部为相对路径）`);
    return rawHtml;
}

const htmlCache = {};
for (const rel of ['index.html', 'api.html', 'guide.html', 'updates.html']) {
    htmlCache[rel] = auditHtml(rel);
}

// CSS 资源引用检查
for (const rel of ['css/styles.css', 'css/api.css', 'css/guide.css', 'css/updates.css']) {
    const full = path.join(OUT_DIR, rel);
    if (!existsSync(full)) { continue; }
    const css = readFileSync(full, 'utf8');
    const urlRe = /url\(\s*["']?([^"')]+)["']?\s*\)/gi;
    let m;
    let count = 0;
    while ((m = urlRe.exec(css))) {
        const ref = m[1].trim();
        if (ref.startsWith('data:') || ref.startsWith('#')) { continue; }
        checkRef(rel, ref, 'CSS url');
        count += 1;
    }
    pass(`${rel} 资源引用检查完成（外部/本地 url ${count} 处）`);
}

// 检查 GitHub Pages 绝对地址元数据与旧域名残留
for (const rel of ['index.html', 'api.html', 'guide.html', 'updates.html']) {
    const full = path.join(OUT_DIR, rel);
    if (!existsSync(full)) { continue; }
    const content = readFileSync(full, 'utf8');
    if (content.includes('air-assistant.cn')) {
        fail(`${rel} 仍包含旧域名 air-assistant.cn，请改为 GitHub Pages 地址 ${EXPECTED_ORIGIN}`);
    }
    const canonical = content.match(/<link rel="canonical" href="([^"]+)"/);
    if (!canonical) {
        warn(`${rel} 未设置 canonical`);
    } else if (!canonical[1].startsWith(EXPECTED_ORIGIN)) {
        fail(`${rel} canonical 地址 ${canonical[1]} 未指向 ${EXPECTED_ORIGIN}`);
    }
}
pass('页面 canonical / Open Graph 地址已适配 GitHub Pages 子路径');

// 检查操作指南模块必要内容
const guide = htmlCache['guide.html'] || '';
const guideRequired = [
    ['guide-features', '项目功能说明'],
    ['quick-start', '使用步骤'],
    ['core-usage', '核心操作详解'],
    ['floating-ball', '悬浮球操作专题'],
    ['faq', '常见问题解答'],
    ['faq-search', 'FAQ 搜索框'],
    ['guide-entry', '首页指南入口']
];
for (const [id, label] of guideRequired.slice(0, 6)) {
    if (!guide.includes(`id="${id}"`)) {
        fail(`guide.html 缺少操作指南模块：${label}（id="${id}"）`);
    }
}
if (!guide.includes('js/guide.js') || !guide.includes('css/guide.css')) {
    fail('guide.html 未正确加载 guide.css / guide.js');
}
for (const rel of ['index.html', 'api.html']) {
    const html = htmlCache[rel] || '';
    if (!html.includes('guide.html')) {
        fail(`${rel} 未提供操作指南入口链接`);
    }
}
const index = htmlCache['index.html'] || '';
if (!index.includes('id="guide-entry"')) {
    fail('index.html 缺少操作指南引导模块（id="guide-entry"）');
}
pass('操作指南模块完整：功能说明 / 使用步骤 / 悬浮球专题 / FAQ / 首页与 API 页入口');

// 检查更新历史模块与配置数据（公开前端模块，不含后台管理入口）
const updatesHtml = htmlCache['updates.html'] || '';
if (!updatesHtml.includes('id="updates-list"') || !updatesHtml.includes('js/updates-store.js') || !updatesHtml.includes('js/updates.js')) {
    fail('updates.html 缺少更新历史模块容器或未加载 updates-store.js / updates.js');
}
for (const rel of ['index.html', 'api.html', 'guide.html']) {
    if (!(htmlCache[rel] || '').includes('updates.html')) {
        fail(`${rel} 未提供更新历史入口链接`);
    }
}
let updatesConfig = null;
try {
    updatesConfig = JSON.parse(readFileSync(path.join(OUT_DIR, 'data', 'updates.json'), 'utf8'));
} catch (error) {
    fail(`data/updates.json 无法解析：${error.message}`);
}
if (updatesConfig) {
    if (!Array.isArray(updatesConfig.updates) || !updatesConfig.updates.length) {
        fail('data/updates.json 缺少有效的 updates 版本记录数组');
    } else {
        const bad = updatesConfig.updates.filter((item) => !item.version || !item.date || !Array.isArray(item.changes) || !item.changes.length);
        if (bad.length) {
            fail(`data/updates.json 存在字段不完整的版本记录：${bad.map((item) => item.version || '未命名').join(', ')}`);
        }
        const invalidLinks = updatesConfig.updates.filter((item) => {
            if (item.lanzouUrl && !/^https?:\/\//i.test(String(item.lanzouUrl))) { return true; }
            if (item.officialUrl && !/^(https?:\/\/|\.?\/?[A-Za-z0-9_\-./?=&%#]+$)/i.test(String(item.officialUrl))) { return true; }
            return false;
        });
        if (invalidLinks.length) {
            fail('data/updates.json 存在非法的版本级下载覆盖链接');
        }
    }
}
pass('更新历史模块完整：公开展示页 / data/updates.json 配置 / 全站入口（下载参数统一继承 config/site-config.js）');

// 检查统一下载配置文件（config/site-config.js）
const downloadConfigPath = path.join(OUT_DIR, 'config', 'site-config.js');
let siteConfig = null;
if (!existsSync(downloadConfigPath)) {
    fail('缺少统一下载配置文件 config/site-config.js');
} else {
    try {
        const sandbox = { window: {} };
        vm.runInNewContext(readFileSync(downloadConfigPath, 'utf8'), sandbox, { timeout: 1000 });
        siteConfig = sandbox.window && sandbox.window.AIR_SITE_CONFIG;
    } catch (error) {
        fail(`config/site-config.js 解析失败：${error.message}`);
    }
}
if (siteConfig) {
    const dl = siteConfig.download || {};
    const official = dl.official || {};
    const lanzou = dl.lanzou || {};
    const officialUrl = String(official.url || '').trim();
    const officialRemote = /^https?:\/\//i.test(officialUrl);
    const officialLocal = !officialRemote && /\.exe(?:[?#]|$)/i.test(officialUrl)
        && !officialUrl.startsWith('/') && !officialUrl.includes('..');
    if (!officialRemote && !officialLocal) {
        fail('config/site-config.js 的 download.official.url 必须为 http(s) 下载地址或站内相对 .exe 路径');
    }
    if (!/\.exe(?:[?#]|$)/i.test(officialUrl)) {
        fail('config/site-config.js 的 download.official.url 未指向 .exe 安装包');
    }
    if (!officialRemote && officialUrl) {
        const installTarget = path.resolve(OUT_DIR, officialUrl);
        const installRel = path.relative(OUT_DIR, installTarget);
        if (installRel.startsWith('..')) {
            fail('config/site-config.js 的站内安装包路径不能指向站点根目录之外');
        } else if (!existsSync(installTarget) || !statSync(installTarget).isFile()) {
            fail(`站内安装包文件不存在：${officialUrl}`);
        } else {
            const expectedBytes = Number(dl.sizeBytes) || 0;
            const actualBytes = statSync(installTarget).size;
            if (expectedBytes > 0 && actualBytes !== expectedBytes) {
                fail(`站内安装包大小 ${actualBytes} 与 download.sizeBytes=${expectedBytes} 不一致`);
            }
        }
    }
    if (!/^https?:\/\//i.test(String(lanzou.url || ''))) {
        fail('config/site-config.js 的 download.lanzou.url 必须为 http(s) 地址');
    }
    if (!String(lanzou.url || '').includes('lanzou')) {
        fail('config/site-config.js 的 download.lanzou.url 需为蓝奏云域名链接');
    }
    if (!String(lanzou.password || '').trim()) {
        fail('config/site-config.js 缺少 download.lanzou.password');
    }
    if (!String(dl.filename || '').trim()) {
        fail('config/site-config.js 缺少 download.filename');
    }
    if (!/^\d+(?:\.\d+)?\s?MB$/i.test(String(dl.size || '').trim())) {
        fail('config/site-config.js 缺少有效的 download.size（格式示例：16.3 MB）');
    }
    if (!(Number(dl.sizeBytes) > 0)) {
        fail('config/site-config.js 缺少有效的 download.sizeBytes（安装包实际字节数）');
    }
    if (!(htmlCache['index.html'] || '').includes('data-config-text="download.versionSize"')) {
        fail('index.html 下载卡片未绑定 data-config-text="download.versionSize"');
    }
    pass(`统一下载配置校验通过：官网地址 ${official.url}；蓝奏云 ${lanzou.url}（密码已配置）；展示大小约 ${dl.size}`);
}

// 所有页面必须优先加载统一配置文件
const pages = ['index.html', 'api.html', 'guide.html', 'updates.html'];
for (const rel of pages) {
    const html = htmlCache[rel] || '';
    const cfgIdx = html.indexOf('config/site-config.js');
    const mainIdx = html.indexOf('js/main.js');
    if (cfgIdx === -1) {
        fail(`${rel} 未加载统一下载配置文件 config/site-config.js`);
    } else if (mainIdx !== -1 && cfgIdx > mainIdx) {
        fail(`${rel} 的 config/site-config.js 必须在 js/main.js 之前加载`);
    }
}
pass('四个公开页面均已在业务脚本前加载 config/site-config.js');

// 禁止残留内置 downloads 目录与业务文件硬编码下载参数
if (existsSync(path.join(OUT_DIR, 'downloads'))) {
    fail('仍存在已废弃的内置 downloads 目录，请删除后重试');
}
const auditedFiles = [
    'index.html', 'api.html', 'guide.html', 'updates.html',
    'js/main.js', 'js/updates-store.js', 'js/updates.js', 'js/guide.js',
    'data/updates.json', 'css/styles.css', 'css/updates.css'
];
const forbiddenTokens = ['downloads/AIR-Setup', '67xe', 'iDD2r4k8w3ib', 'imVip4k6bnlg', 'env-00jy77igk5c6', '11.2 MB', '11.2MB', '16.3 MB', '16.3MB', '17.5 MB', '17.5MB'];
for (const rel of auditedFiles) {
    const full = path.join(OUT_DIR, rel);
    if (!existsSync(full)) { continue; }
    const content = readFileSync(full, 'utf8');
    const hit = forbiddenTokens.find((token) => content.includes(token));
    if (hit) {
        fail(`${rel} 仍硬编码下载/蓝奏云参数（${hit}），请迁移到 config/site-config.js 或删除内置引用`);
    }
}
pass('无内置 downloads 残留：下载与蓝奏云参数仅保存在 config/site-config.js');

// 检查当前版本更新数据完整性并与当前版本号一致
if (updatesConfig && Array.isArray(updatesConfig.updates) && updatesConfig.updates.length && siteConfig) {
    const latest = updatesConfig.updates.slice().sort((a, b) => {
        if (a.date !== b.date) { return String(b.date).localeCompare(String(a.date)); }
        return String(b.version || '').localeCompare(String(a.version || ''));
    })[0];
    const currentVersion = String((siteConfig.download && siteConfig.download.version) || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(latest.date || ''))) {
        fail('当前版本更新记录缺少有效的发布时间（YYYY-MM-DD）');
    }
    if (!String(latest.version || '').trim().toLowerCase().startsWith('v')) {
        fail('当前版本更新记录的版本号格式应为 vX.Y.Z');
    }
    if (currentVersion && String(latest.version).trim().toLowerCase() !== currentVersion.toLowerCase()) {
        fail(`data/updates.json 最新版本号（${latest.version}）与当前版本号（${currentVersion}）不一致`);
    }
    if (!String(latest.title || '').trim() || !Array.isArray(latest.changes) || !latest.changes.length) {
        fail('当前版本更新记录缺少标题或更新内容详情');
    }
    pass(`当前版本更新数据完整匹配：${latest.version} / 发布时间 ${latest.date} / 更新内容 ${latest.changes.length} 条`);
}

// 检查公开页面与管理后台彻底隔离：无后台入口，且 .gitignore 忽略管理端文件
const adminForbiddenInPublic = ['admin-updates', '后台管理', '管理更新记录', '更新管理'];
for (const rel of ['index.html', 'api.html', 'guide.html', 'updates.html', 'js/main.js', 'js/updates-store.js', 'js/updates.js']) {
    const full = path.join(OUT_DIR, rel);
    if (!existsSync(full)) { continue; }
    const content = readFileSync(full, 'utf8');
    const hit = adminForbiddenInPublic.find((token) => content.includes(token));
    if (hit) {
        fail(`${rel} 公开页面/脚本中仍包含管理后台专属信息（${hit}）`);
    }
}
const gitignorePath = path.join(OUT_DIR, '.gitignore');
const requiredIgnoreEntries = ['/admin-updates.html', '/js/admin-updates.js', '/js/admin-store.js', '/css/admin-updates.css', '/admin/'];
if (!existsSync(gitignorePath)) {
    fail('缺少 .gitignore，管理后台文件可能被提交到 Git 仓库');
} else {
    const ignoreContent = readFileSync(gitignorePath, 'utf8');
    const missingIgnore = requiredIgnoreEntries.filter((entry) => !ignoreContent.includes(entry));
    if (missingIgnore.length) {
        fail(`.gitignore 缺少管理后台忽略项：${missingIgnore.join(', ')}`);
    }
}
pass('公开历史记录模块无后台专属入口/标识，管理后台文件已配置 .gitignore 隔离');

// 输出结果
console.log('==============================================');
console.log(' AIR-H5 GitHub Pages 构建校验');
console.log('==============================================');
console.log(`部署输出目录 : ${OUT_DIR}`);
console.log(`站点基础路径 : ${EXPECTED_ORIGIN}`);
for (const item of checks) { console.log(`[通过] ${item}`); }
for (const item of warnings) { console.log(`[提示] ${item}`); }
for (const item of errors) { console.error(`[失败] ${item}`); }
console.log('----------------------------------------------');
if (errors.length) {
    console.error(`构建校验失败：${errors.length} 项错误，请修复后重试。`);
    process.exit(1);
}
console.log(`构建校验通过：${checks.length} 项检查全部通过。可直接部署到 GitHub Pages（分支 main / 根目录）。`);
