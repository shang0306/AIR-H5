/* ============================================================
   AIR 官网 · 更新历史公开展示页
   依赖：js/main.js、js/updates-store.js
   ============================================================ */
(function () {
    'use strict';

    var store = window.AIRUpdatesStore;
    var listEl = document.getElementById('updates-list');
    var countEl = document.getElementById('updates-count');
    var latestEl = document.getElementById('updates-latest');
    var latestDateEl = document.getElementById('updates-latest-date');
    var sourceNoteEl = document.getElementById('updates-source-note');
    if (!store || !listEl) { return; }

    function escapeHTML(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
            return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
        });
    }

    function safeHref(url) {
        var value = String(url || '').trim();
        if (/^https?:\/\//i.test(value)) { return value; }
        if (/^(\.\/|\/)?[A-Za-z0-9_\-./?=&%#]+$/.test(value) && !/^javascript:/i.test(value)) {
            return value;
        }
        return '';
    }

    function formatDisplayDate(date) {
        var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
        if (!match) { return date || ''; }
        return match[1] + '-' + match[2] + '-' + match[3];
    }

    function cloudIcon() {
        return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
            '<path d="M7.5 18.5h9.2a3.8 3.8 0 0 0 .4-7.58 5.6 5.6 0 0 0-10.82-1.8A4.7 4.7 0 0 0 7.5 18.5Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>' +
            '<path d="M12 11v5m0 0-2.2-2.2M12 16l2.2-2.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }

    function renderCard(record, index) {
        var isLatest = index === 0;
        var tags = (record.tags || []).filter(function (tag) {
            return !/^(最新|最新版本|latest)$/i.test(String(tag || '').trim());
        });
        var changes = (record.changes || []).map(function (change) {
            return '<li>' + escapeHTML(change) + '</li>';
        }).join('');
        var downloadConfig = store.getDownloadConfig ? store.getDownloadConfig() : { lanzou: { url: store.getMeta().url, password: store.getMeta().password }, official: { url: '' } };
        // 记录级链接留空时，自动继承 config/site-config.js 中的全局下载配置
        var overrideLanzou = safeHref(record.lanzouUrl);
        var overridePassword = String(record.lanzouPassword || '');
        var lanzouHref = overrideLanzou || safeHref(downloadConfig.lanzou.url) || '#';
        var officialHref = safeHref(record.officialUrl) || (isLatest ? safeHref(downloadConfig.official.url) : '');
        var password = String(overridePassword || downloadConfig.lanzou.password || '');
        var actions = '';
        if (officialHref) {
            actions += '<a class="btn btn-primary" href="' + escapeHTML(officialHref) + '" data-download="official"' +
                (/^https?:\/\//i.test(officialHref) ? ' target="_blank" rel="noopener noreferrer"' : '') +
                '>' +
                '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 19h16" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
                '官网下载' + (isLatest ? '最新版' : '此版本') +
                '</a>';
        }
        var lanzouOverrideAttrs = (overrideLanzou ? ' data-lanzou-url="' + escapeHTML(overrideLanzou) + '"' : '') +
            (overridePassword ? ' data-lanzou-password="' + escapeHTML(overridePassword) + '"' : '');
        actions += '<a class="btn btn-lanzou" href="' + escapeHTML(lanzouHref) + '" target="_blank" rel="noopener noreferrer"' +
            ' data-lanzou-download' + lanzouOverrideAttrs + '>' +
            cloudIcon() + '蓝奏云下载此版本</a>';

        return '<article class="update-card' + (isLatest ? ' is-latest' : '') + '" id="update-' + escapeHTML(record.id) + '" data-update-id="' + escapeHTML(record.id) + '">' +
            '<div class="update-card-head">' +
                '<div class="update-version-group">' +
                    '<span class="update-version">' + escapeHTML(record.version) + '</span>' +
                    (isLatest ? '<span class="update-latest-badge">最新版本</span>' : '') +
                    tags.map(function (tag) { return '<span class="update-tag">' + escapeHTML(tag) + '</span>'; }).join('') +
                '</div>' +
                '<time class="update-date" datetime="' + escapeHTML(record.date) + '">' +
                    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="3" stroke="currentColor" stroke-width="1.8"/><path d="M8 3v4M16 3v4M4 10h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' +
                    escapeHTML(formatDisplayDate(record.date)) +
                '</time>' +
            '</div>' +
            '<h2 class="update-title">' + escapeHTML(record.title) + '</h2>' +
            (record.summary ? '<p class="update-summary">' + escapeHTML(record.summary) + '</p>' : '') +
            (changes ? '<div class="update-changes-wrap"><p class="update-changes-title">更新内容</p><ul class="update-changes">' + changes + '</ul></div>' : '') +
            '<div class="update-actions">' + actions + '</div>' +
            '<p class="update-password-hint">蓝奏云提取码：<code>' + escapeHTML(password) + '</code> · 点击蓝奏云按钮会自动带出密码提示' +
            (officialHref && isLatest ? '；官网下载速度过慢时推荐使用蓝奏云网盘。' : '。') +
            '</p>' +
        '</article>';
    }

    function renderList() {
        var updates = store.getAll();
        var meta = store.getDownloadConfig ? store.getDownloadConfig() : { lanzou: store.getMeta() };
        if (countEl) { countEl.textContent = String(updates.length); }
        if (latestEl) { latestEl.textContent = updates.length ? updates[0].version : '—'; }
        if (latestDateEl) { latestDateEl.textContent = updates.length ? formatDisplayDate(updates[0].date) : '待发布'; }
        if (sourceNoteEl) {
            var baseNote = '下载地址与蓝奏云参数统一读取 config/site-config.js，更新记录由 data/updates.json 驱动。';
            sourceNoteEl.textContent = store.getSource() === 'local'
                ? baseNote + '当前浏览器已应用后台管理的本地修改，导出并替换 data/updates.json 后可对全部访客生效。'
                : baseNote + '后续新增版本只需维护配置文件，无需修改页面代码。';
        }
        if (!updates.length) {
            listEl.innerHTML = '<div class="updates-empty">' +
                '<div class="updates-empty-icon" aria-hidden="true">' +
                '<svg width="30" height="30" viewBox="0 0 24 24" fill="none"><path d="M12 8v5m0 3.2v.3M10.3 4.2 3.5 16.4A1.8 1.8 0 0 0 5 19h14a1.8 1.8 0 0 0 1.5-2.6L13.7 4.2a1.9 1.9 0 0 0-3.4 0Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
                '</div>' +
                '<h2>暂无更新记录</h2>' +
                '<p>你可以前往 <a href="admin-updates.html">更新管理后台</a> 新增第一条版本更新记录，或在 <code>data/updates.json</code> 中配置版本数据。</p>' +
                '</div>';
            return;
        }
        listEl.innerHTML = updates.map(renderCard).join('');
        if (meta && meta.lanzou && meta.lanzou.url) {
            listEl.setAttribute('data-lanzou-url', meta.lanzou.url);
        }
    }

    function renderError(message) {
        listEl.innerHTML = '<div class="updates-empty"><h2>更新历史加载失败</h2><p>' +
            escapeHTML(message || '请检查 data/updates.json 是否存在且为有效 JSON。') + '</p></div>';
    }

    store.init().then(renderList).catch(function (error) {
        renderError(error && error.message ? error.message : '');
    });
    store.subscribe(renderList);
})();
