/* ============================================================
   AIR 官网 · 更新历史数据读取服务（公开前端只读模块）
   ------------------------------------------------------------
   数据来源：data/updates.json（版本更新时直接覆盖该文件即可）
   下载参数：config/site-config.js（官网下载与蓝奏云配置）
   说明：本模块仅负责读取、校验、排序与订阅更新记录，
        不包含任何管理后台逻辑。
   ============================================================ */
(function (global) {
    'use strict';

    var CONFIG_URL = 'data/updates.json';

    var state = {
        initialized: false,
        initializing: null,
        config: null,
        updates: [],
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
        if (/^(\.\/|\/)?[A-Za-z0-9_\-./?=&%#]+$/.test(url) && !/^javascript:/i.test(url)) {
            return url;
        }
        return '';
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

    function createId(version, date) {
        var base = (safeString(version) + '-' + safeString(date)).toLowerCase()
            .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'update';
        return base + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    }

    function normalizeRecord(raw, existingIds) {
        raw = raw && typeof raw === 'object' ? raw : {};
        // 保留额外字段，方便后续扩展版本数据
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
        // 记录级下载字段为可选覆盖；留空时自动继承 config/site-config.js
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
        if (!isValidDate(safeString(raw.date))) { errors.push('请填写有效的发布日期/发布时间（YYYY-MM-DD）'); }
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

    function notify(eventName) {
        var detail = {
            event: eventName,
            meta: getMeta(),
            updates: getAll()
        };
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
        var seen = {};
        var rawUpdates = Array.isArray(raw.updates) ? raw.updates : [];
        var updates = rawUpdates.map(function (item) {
            var record = normalizeRecord(item, seen);
            seen[record.id] = true;
            return record;
        });
        return {
            schemaVersion: raw.schemaVersion || 1,
            siteName: raw.siteName || 'AIR',
            updates: updates,
            raw: raw
        };
    }

    function fetchConfig() {
        if (typeof global.fetch !== 'function') {
            return Promise.resolve(normalizeConfig({ updates: [] }));
        }
        return global.fetch(CONFIG_URL, { cache: 'no-store' }).then(function (response) {
            if (!response.ok) { throw new Error('HTTP ' + response.status); }
            return response.json();
        }).then(function (json) {
            return normalizeConfig(json);
        }).catch(function (error) {
            state.error = error;
            return normalizeConfig({ updates: [] });
        });
    }

    function initialize(force) {
        if (state.initializing && !force) { return state.initializing; }
        state.initializing = fetchConfig().then(function (config) {
            state.config = config;
            state.updates = config.updates.map(function (record) {
                return normalizeRecord(record);
            });
            state.initialized = true;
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
        var lanzou = getGlobalDownloadConfig().lanzou;
        return { url: lanzou.url, password: lanzou.password };
    }

    function getDownloadConfig() {
        return clone(getGlobalDownloadConfig());
    }

    function subscribe(listener) {
        if (typeof listener !== 'function') { return function () {}; }
        listeners.push(listener);
        return function () {
            listeners = listeners.filter(function (fn) { return fn !== listener; });
        };
    }

    var helpers = {
        validate: validateRecordInput,
        normalizeRecord: normalizeRecord,
        normalizeChanges: normalizeChanges,
        normalizeTags: normalizeTags,
        sortUpdates: sortUpdates,
        compareVersion: compareVersion,
        safeUrl: safeUrl,
        safeString: safeString,
        isValidDate: isValidDate
    };

    var api = {
        CONFIG_URL: CONFIG_URL,
        init: initialize,
        ready: ensureReady,
        getAll: getAll,
        getLatest: getLatest,
        getById: getById,
        getDefaults: getDefaults,
        getMeta: getMeta,
        getDownloadConfig: getDownloadConfig,
        validate: validateRecordInput,
        sortUpdates: sortUpdates,
        subscribe: subscribe,
        helpers: helpers,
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
