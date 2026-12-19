/* ============================================================
   AIR 官网 · 更新历史数据服务
   ------------------------------------------------------------
   设计目标：
   1. 数据与视图分离：更新记录默认从 data/updates.json 读取，
      新增版本只需维护该 JSON（或通过后台导出覆盖），无需改动核心代码；
      蓝奏云与官网下载参数统一来自 config/site-config.js。
   2. 后台管理：支持在浏览器端新增 / 编辑 / 删除 / 重置 / 导入导出，
      修改持久化到 localStorage，可导出为 data/updates.json 发布。
   3. 扩展接口：所有公开方法挂载在 window.AIRUpdatesStore，
      并通过 document 事件 air:updates:changed 通知外部模块。
   ============================================================ */
(function (global) {
    'use strict';

    var CONFIG_URL = 'data/updates.json';
    var STORAGE_KEY = 'air.updates.history.v2';
    var EMPTY_CONFIG = { schemaVersion: 1, updates: [] };

    var state = {
        initialized: false,
        initializing: null,
        config: null,
        meta: { url: '', password: '' },
        updates: [],
        source: 'config',
        error: null
    };
    var listeners = [];

    function clone(value) {
        return value == null ? value : JSON.parse(JSON.stringify(value));
    }

    function safeString(value) {
        return value == null ? '' : String(value).trim();
    }

    function isValidDate(value) {
        return /^\d{4}-\d{2}-\d{2}$/.test(value) && !isNaN(new Date(value + 'T00:00:00').getTime());
    }

    function todayString() {
        var now = new Date();
        var m = String(now.getMonth() + 1).padStart(2, '0');
        var d = String(now.getDate()).padStart(2, '0');
        return now.getFullYear() + '-' + m + '-' + d;
    }

    function safeUrl(value) {
        var url = safeString(value);
        if (!url) { return ''; }
        if (/^https?:\/\//i.test(url)) { return url; }
        // 允许站内相对路径或 http(s) 链接，用于扩展自定义下载地址
        if (/^(\.\/|\/)?[A-Za-z0-9_\-./?=&%#]+$/.test(url) && !/^javascript:/i.test(url)) {
            return url;
        }
        return '';
    }

    function getGlobalDownloadConfig() {
        var cfg = (global.AIR_SITE_CONFIG && global.AIR_SITE_CONFIG.download) || {};
        var lanzou = cfg.lanzou || {};
        var official = cfg.official || {};
        return {
            version: safeString(cfg.version),
            filename: safeString(cfg.filename),
            lanzou: { url: safeUrl(lanzou.url), password: safeString(lanzou.password) },
            official: { url: safeUrl(official.url) }
        };
    }

    function normalizeChanges(value) {
        if (Array.isArray(value)) {
            return value.map(safeString).filter(Boolean);
        }
        return safeString(value).split(/\r?\n/).map(function (line) {
            return line.replace(/^[-*•\s]+/, '').trim();
        }).filter(Boolean);
    }

    function normalizeTags(value) {
        if (Array.isArray(value)) {
            return value.map(safeString).filter(Boolean);
        }
        return safeString(value).split(/[,，]/).map(function (tag) {
            return tag.trim();
        }).filter(Boolean);
    }

    function normalizeMeta() {
        // 蓝奏云全局参数统一来自 config/site-config.js
        var lanzou = getGlobalDownloadConfig().lanzou;
        return { url: lanzou.url, password: lanzou.password };
    }

    function createId(version, date) {
        var base = (safeString(version) + '-' + safeString(date)).toLowerCase()
            .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'update';
        return base + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    }

    function normalizeRecord(raw, meta, existingIds) {
        raw = raw && typeof raw === 'object' ? raw : {};
        // 保留额外字段，方便后续扩展（例如渠道、附件、校验信息等）
        var record = clone(raw);
        var version = safeString(raw.version);
        var date = isValidDate(safeString(raw.date)) ? safeString(raw.date) : todayString();
        var id = safeString(raw.id);
        if (!id || (existingIds && existingIds[id])) {
            id = createId(version, date);
            while (existingIds && existingIds[id]) {
                id = createId(version, date);
            }
        }
        record.id = id;
        record.version = version;
        record.date = date;
        record.title = safeString(raw.title) || (version ? version + ' 更新' : '版本更新');
        record.summary = safeString(raw.summary);
        record.changes = normalizeChanges(raw.changes);
        // 记录级字段仅作为可选覆盖；留空时渲染层自动继承统一配置
        record.lanzouUrl = safeUrl(raw.lanzouUrl);
        record.lanzouPassword = safeString(raw.lanzouPassword);
        record.officialUrl = safeUrl(raw.officialUrl);
        record.tags = normalizeTags(raw.tags);
        return record;
    }

    function validateRecordInput(raw) {
        raw = raw && typeof raw === 'object' ? raw : {};
        var errors = [];
        if (!safeString(raw.version)) { errors.push('请填写版本号，例如 v1.1.0'); }
        if (!isValidDate(safeString(raw.date))) { errors.push('请填写有效的发布日期（YYYY-MM-DD）'); }
        if (!normalizeChanges(raw.changes).length) { errors.push('请填写至少一条更新内容'); }
        var lanzou = safeString(raw.lanzouUrl);
        if (lanzou && !/^https?:\/\//i.test(lanzou)) {
            errors.push('自定义蓝奏云下载链接需以 http:// 或 https:// 开头；留空表示继承全局配置');
        }
        var official = safeString(raw.officialUrl);
        if (official && !safeUrl(official)) {
            errors.push('自定义官网下载地址格式无效（请填写相对路径或 http(s) 链接）');
        }
        return errors;
    }

    function compareVersion(a, b) {
        var pa = String(a || '').replace(/^v/i, '').split(/[.\-+_]/);
        var pb = String(b || '').replace(/^v/i, '').split(/[.\-+_]/);
        var len = Math.max(pa.length, pb.length);
        for (var i = 0; i < len; i++) {
            var na = parseInt(pa[i], 10);
            var nb = parseInt(pb[i], 10);
            if (!isNaN(na) && !isNaN(nb)) {
                if (na !== nb) { return nb - na; }
            } else {
                var sa = pa[i] || '';
                var sb = pb[i] || '';
                if (sa !== sb) { return sb.localeCompare(sa); }
            }
        }
        return 0;
    }

    function sortUpdates(list) {
        return (list || []).slice().sort(function (a, b) {
            if (a.date !== b.date) { return a.date < b.date ? 1 : -1; }
            return compareVersion(a.version, b.version);
        });
    }

    function readStoredPayload() {
        try {
            var raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
            if (!raw) { return null; }
            var data = JSON.parse(raw);
            if (!data || !Array.isArray(data.updates)) { return null; }
            return data;
        } catch (e) {
            return null;
        }
    }

    function persist() {
        var payload = {
            schemaVersion: 1,
            savedAt: new Date().toISOString(),
            updates: state.updates
        };
        if (global.localStorage) {
            global.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
        }
    }

    function notify(eventName, extra) {
        var detail = {
            event: eventName,
            source: state.source,
            meta: getMeta(),
            updates: api.getAll()
        };
        if (extra) { detail.record = clone(extra); }
        listeners.slice().forEach(function (fn) {
            try { fn(detail); } catch (e) { /* 单个监听器异常不影响其它订阅者 */ }
        });
        if (typeof global.CustomEvent === 'function' && global.document) {
            try {
                global.document.dispatchEvent(new global.CustomEvent('air:updates:changed', { detail: detail }));
            } catch (e) { /* 兼容不支持 CustomEvent 构造的环境 */ }
        }
    }

    function normalizeConfig(rawConfig) {
        var raw = rawConfig && typeof rawConfig === 'object' ? rawConfig : {};
        var meta = normalizeMeta();
        var seen = {};
        var rawUpdates = Array.isArray(raw.updates) ? raw.updates : [];
        var updates = rawUpdates.map(function (item) {
            var record = normalizeRecord(item, meta, seen);
            seen[record.id] = true;
            return record;
        });
        return {
            schemaVersion: raw.schemaVersion || 1,
            siteName: raw.siteName || 'AIR',
            meta: meta,
            updates: updates,
            raw: raw
        };
    }

    function fetchConfig() {
        if (typeof global.fetch !== 'function') {
            return Promise.resolve(normalizeConfig(EMPTY_CONFIG));
        }
        return global.fetch(CONFIG_URL, { cache: 'no-store' }).then(function (response) {
            if (!response.ok) { throw new Error('HTTP ' + response.status); }
            return response.json();
        }).then(function (json) {
            return normalizeConfig(json);
        }).catch(function (error) {
            state.error = error;
            return normalizeConfig(EMPTY_CONFIG);
        });
    }

    function applyConfig(config, source) {
        state.config = config;
        state.meta = normalizeMeta();
        state.updates = config.updates.map(function (record) {
            return normalizeRecord(record, state.meta);
        });
        state.source = source;
        state.initialized = true;
    }

    function initialize(force) {
        if (state.initializing && !force) { return state.initializing; }
        state.initializing = fetchConfig().then(function (config) {
            var stored = readStoredPayload();
            if (stored && Array.isArray(stored.updates)) {
                var meta = normalizeMeta();
                state.config = config;
                state.meta = meta;
                state.updates = stored.updates.map(function (record) {
                    return normalizeRecord(record, meta);
                });
                state.source = 'local';
                state.initialized = true;
            } else {
                applyConfig(config, 'config');
            }
            notify('init');
            return api;
        });
        return state.initializing;
    }

    function ensureReady() {
        return state.initialized ? Promise.resolve(api) : initialize();
    }

    function getDefaults() {
        if (state.config && state.config.updates) {
            return sortUpdates(clone(state.config.updates));
        }
        return [];
    }

    function getAll() {
        return sortUpdates(clone(state.updates));
    }

    function getById(id) {
        var target = state.updates.filter(function (record) { return record.id === id; })[0];
        return target ? clone(target) : null;
    }

    function getLatest() {
        var all = getAll();
        return all.length ? all[0] : null;
    }

    function getMeta() {
        return clone(normalizeMeta());
    }

    function getDownloadConfig() {
        return clone(getGlobalDownloadConfig());
    }

    function add(raw) {
        return ensureReady().then(function () {
            var errors = validateRecordInput(raw);
            if (errors.length) { throw new Error(errors.join('；')); }
            var seen = {};
            state.updates.forEach(function (record) { seen[record.id] = true; });
            var record = normalizeRecord(raw, state.meta, seen);
            record.id = createId(record.version, record.date);
            while (seen[record.id]) { record.id = createId(record.version, record.date); }
            state.updates.push(record);
            state.source = 'local';
            persist();
            notify('add', record);
            return clone(record);
        });
    }

    function update(id, patch) {
        return ensureReady().then(function () {
            var index = -1;
            for (var i = 0; i < state.updates.length; i++) {
                if (state.updates[i].id === id) { index = i; break; }
            }
            if (index === -1) { throw new Error('未找到对应的更新记录'); }
            var current = state.updates[index];
            var merged = Object.assign({}, current, patch || {}, { id: current.id });
            var errors = validateRecordInput(merged);
            if (errors.length) { throw new Error(errors.join('；')); }
            var seen = {};
            state.updates.forEach(function (record, idx) {
                if (idx !== index) { seen[record.id] = true; }
            });
            var next = normalizeRecord(merged, state.meta, seen);
            next.id = current.id;
            state.updates[index] = next;
            state.source = 'local';
            persist();
            notify('update', next);
            return clone(next);
        });
    }

    function remove(id) {
        return ensureReady().then(function () {
            var before = state.updates.length;
            state.updates = state.updates.filter(function (record) { return record.id !== id; });
            if (state.updates.length === before) { throw new Error('未找到对应的更新记录'); }
            state.source = 'local';
            persist();
            notify('remove', { id: id });
            return true;
        });
    }

    function clearStored() {
        if (global.localStorage) {
            global.localStorage.removeItem(STORAGE_KEY);
        }
    }

    function reset() {
        clearStored();
        return fetchConfig().then(function (config) {
            applyConfig(config, 'config');
            notify('reset');
            return api;
        });
    }

    function exportData() {
        return {
            schemaVersion: 1,
            siteName: 'AIR',
            exportedAt: new Date().toISOString(),
            updates: getAll()
        };
    }

    function exportJSON(pretty) {
        return JSON.stringify(exportData(), null, pretty === false ? 0 : 2);
    }

    function importData(input) {
        return ensureReady().then(function () {
            var raw = input;
            if (typeof raw === 'string') {
                try { raw = JSON.parse(raw); }
                catch (e) { throw new Error('导入内容不是有效的 JSON 格式'); }
            }
            if (Array.isArray(raw)) {
                raw = { schemaVersion: 1, updates: raw };
            }
            if (!raw || typeof raw !== 'object' || !Array.isArray(raw.updates)) {
                throw new Error('导入数据必须包含 updates 数组');
            }
            if (!raw.updates.length) {
                throw new Error('导入数据中的 updates 不能为空');
            }
            var meta = normalizeMeta();
            var seen = {};
            var normalized = [];
            raw.updates.forEach(function (item, index) {
                var errors = validateRecordInput(item);
                if (errors.length) {
                    throw new Error('第 ' + (index + 1) + ' 条记录有误：' + errors.join('；'));
                }
                var record = normalizeRecord(item, meta, seen);
                seen[record.id] = true;
                normalized.push(record);
            });
            state.meta = meta;
            state.updates = normalized;
            state.source = 'local';
            persist();
            notify('import');
            return api;
        });
    }

    function subscribe(listener) {
        if (typeof listener !== 'function') { return function () {}; }
        listeners.push(listener);
        return function () {
            listeners = listeners.filter(function (fn) { return fn !== listener; });
        };
    }

    var api = {
        CONFIG_URL: CONFIG_URL,
        STORAGE_KEY: STORAGE_KEY,
        init: initialize,
        ready: ensureReady,
        getAll: getAll,
        getLatest: getLatest,
        getById: getById,
        getDefaults: getDefaults,
        getMeta: getMeta,
        getDownloadConfig: getDownloadConfig,
        add: add,
        update: update,
        remove: remove,
        reset: reset,
        clearStored: clearStored,
        exportData: exportData,
        exportJSON: exportJSON,
        importData: importData,
        validate: validateRecordInput,
        sortUpdates: sortUpdates,
        subscribe: subscribe,
        getSource: function () { return state.source; },
        getError: function () { return state.error; }
    };

    global.AIRUpdatesStore = api;

    if (global.document) {
        if (global.document.readyState === 'loading') {
            global.document.addEventListener('DOMContentLoaded', function () {
                initialize().catch(function () {});
            });
        } else {
            initialize().catch(function () {});
        }
    }
})(typeof window !== 'undefined' ? window : this);
