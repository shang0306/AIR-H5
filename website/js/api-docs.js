/* ============================================================
   AIR API 文档页交互
   - 全文搜索 + 模块筛选（组合过滤）
   - 目录高亮 / 移动端目录联动
   - 代码一键复制（Clipboard API + execCommand 回退）
   - 快捷键：/ 或 Ctrl/Cmd+K 聚焦搜索，Esc 清空
   ============================================================ */
(function () {
    'use strict';

    var doc = document;
    var searchInput = doc.getElementById('api-search');
    var searchClear = doc.getElementById('search-clear');
    var searchStatus = doc.getElementById('search-status');
    var searchEmpty = doc.getElementById('search-empty');
    var searchReset = doc.getElementById('search-reset');
    var filterChips = Array.prototype.slice.call(doc.querySelectorAll('.filter-chip'));
    var entries = Array.prototype.slice.call(doc.querySelectorAll('#docs-content .doc-entry'));
    var moduleSections = Array.prototype.slice.call(doc.querySelectorAll('#docs-content .docs-module'));
    var tocLinks = Array.prototype.slice.call(doc.querySelectorAll('.toc-nav a[href^="#"]'));

    if (!searchInput || !entries.length) {
        return;
    }

    var state = { query: '', module: 'all' };

    /* ---------- 预构建搜索索引 ---------- */
    var modulesById = {};
    moduleSections.forEach(function (sec) {
        modulesById[sec.getAttribute('data-module')] = sec;
    });

    var index = entries.map(function (entry) {
        var clone = entry.cloneNode(true);
        Array.prototype.forEach.call(clone.querySelectorAll('.code-copy, .entry-hash, .sr-only'), function (n) {
            n.parentNode.removeChild(n);
        });
        var moduleTitle = '';
        var sec = entry.closest('.docs-module');
        if (sec) {
            var heading = sec.querySelector('h2');
            if (heading) { moduleTitle = heading.textContent || ''; }
        }
        var text = (moduleTitle + ' ' + clone.textContent + ' ' + entry.id + ' ' + (entry.getAttribute('data-name') || '')).toLowerCase();
        return {
            el: entry,
            module: entry.getAttribute('data-module') || 'overview',
            text: text
        };
    });

    /* ---------- 过滤逻辑 ---------- */
    function getTokens() {
        return state.query.toLowerCase().trim().split(/\s+/).filter(function (t) { return t.length > 0; });
    }

    function shorten(str, max) {
        return str.length > max ? str.slice(0, max) + '…' : str;
    }

    function countByModule(id) {
        var n = 0;
        index.forEach(function (item) {
            if (item.module === id) { n += 1; }
        });
        return n;
    }

    function applyFilters() {
        var tokens = getTokens();
        var hasQuery = tokens.length > 0;
        var hasModule = state.module !== 'all';
        var total = 0;
        var moduleTitles = {};
        moduleSections.forEach(function (sec) {
            var h = sec.querySelector('h2');
            if (h) { moduleTitles[sec.getAttribute('data-module')] = h.textContent.replace(/\s+\d+\s*项|\s+3 分钟上手|\s+v[\d.]+/g, '').trim(); }
        });

        index.forEach(function (item) {
            var moduleOk = !hasModule || item.module === state.module;
            var queryOk = true;
            for (var i = 0; i < tokens.length; i++) {
                if (item.text.indexOf(tokens[i]) === -1) {
                    queryOk = false;
                    break;
                }
            }
            var visible = moduleOk && queryOk;
            item.el.hidden = !visible;
            if (visible) { total += 1; }
        });

        // 隐藏没有可见条目的模块
        moduleSections.forEach(function (sec) {
            var visibleEntry = sec.querySelector('.doc-entry:not([hidden])');
            sec.hidden = !visibleEntry;
        });

        if (searchEmpty) {
            searchEmpty.hidden = total !== 0;
        }
        if (searchClear) {
            searchClear.hidden = !hasQuery;
        }
        if (searchStatus) {
            var msg = '';
            if (!hasQuery && !hasModule) {
                msg = '共 ' + total + ' 个文档条目 · 36 个公开函数';
            } else {
                msg = '找到 ' + total + ' 个条目';
                if (hasModule && state.module !== 'overview') {
                    msg += ' · 模块：' + (moduleTitles[state.module] || state.module);
                } else if (state.module === 'overview') {
                    msg += ' · 模块：概览';
                }
                if (hasQuery) {
                    msg += ' · 关键词“' + shorten(state.query.trim(), 24) + '”';
                }
            }
            searchStatus.textContent = msg;
        }

        // 当筛选隐藏了当前 hash 目标时清理 hash，避免残留定位困惑
        if (location.hash && index.some(function (item) {
            return '#' + item.el.id === location.hash && item.el.hidden;
        })) {
            if (history.replaceState) {
                history.replaceState(null, '', location.pathname + location.search);
            }
        }
        updateActiveToc();
    }

    function resetAll(focusSearch) {
        state.query = '';
        state.module = 'all';
        if (searchInput) {
            searchInput.value = '';
        }
        filterChips.forEach(function (chip) {
            var active = chip.getAttribute('data-filter') === 'all';
            chip.classList.toggle('is-active', active);
            chip.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        applyFilters();
        if (focusSearch) {
            try { searchInput.focus({ preventScroll: true }); } catch (e) { searchInput.focus(); }
        }
    }

    searchInput.addEventListener('input', function () {
        state.query = searchInput.value || '';
        applyFilters();
    });

    if (searchClear) {
        searchClear.addEventListener('click', function () {
            state.query = '';
            searchInput.value = '';
            applyFilters();
            try { searchInput.focus({ preventScroll: true }); } catch (e) { searchInput.focus(); }
        });
    }

    if (searchReset) {
        searchReset.addEventListener('click', function () {
            resetAll(true);
        });
    }

    filterChips.forEach(function (chip) {
        chip.addEventListener('click', function () {
            var id = chip.getAttribute('data-filter') || 'all';
            state.module = id;
            filterChips.forEach(function (c) {
                var active = c === chip;
                c.classList.toggle('is-active', active);
                c.setAttribute('aria-pressed', active ? 'true' : 'false');
            });
            applyFilters();
        });
    });

    /* ---------- 滚动偏移（吸顶导航 + 吸顶工具栏） ---------- */
    function prefersReducedMotion() {
        return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    }

    function updateScrollOffset() {
        var header = doc.querySelector('.site-header');
        var toolbar = doc.querySelector('.docs-toolbar');
        var headerH = header ? header.getBoundingClientRect().height : 64;
        var offset = headerH + 16;
        if (toolbar && toolbar.offsetHeight > 0) {
            var cs = window.getComputedStyle(toolbar);
            if (cs.position === 'sticky' || cs.position === '-webkit-sticky') {
                var top = parseFloat(cs.top) || (headerH + 12);
                offset = top + toolbar.offsetHeight + 20;
            }
        }
        doc.documentElement.style.setProperty('--docs-scroll-offset', Math.round(offset) + 'px');
        return offset;
    }

    function getScrollOffset() {
        var raw = window.getComputedStyle(doc.documentElement).getPropertyValue('--docs-scroll-offset');
        var value = parseFloat(raw);
        return isNaN(value) ? 96 : value;
    }

    /* ---------- 目录点击：清空过滤确保目标可见并显式滚动定位 ---------- */
    tocLinks.forEach(function (link) {
        link.addEventListener('click', function (event) {
            var href = link.getAttribute('href');
            var target = href && href.length > 1 ? doc.getElementById(href.slice(1)) : null;
            if (!target) { return; }
            event.preventDefault();
            if (state.query || state.module !== 'all') {
                // 目标可能被筛选隐藏：先恢复全部内容
                resetAll(false);
            }
            // 移动端点击目录后收起目录面板
            var details = link.closest('details.mobile-toc');
            if (details && details.open) {
                details.open = false;
            }
            try {
                if (window.history && window.history.pushState) {
                    window.history.pushState(null, '', href);
                }
            } catch (e) { /* 忽略 file:// 等环境限制 */ }
            target.scrollIntoView({
                behavior: prefersReducedMotion() ? 'auto' : 'smooth',
                block: 'start'
            });
        });
    });

    /* ---------- 目录当前条目高亮 ---------- */
    var tocTargets = tocLinks.map(function (link) {
        var href = link.getAttribute('href');
        var id = href && href.length > 1 ? href.slice(1) : '';
        return { link: link, id: id };
    }).filter(function (item) { return item.id; });

    function updateActiveToc() {
        if (!tocTargets.length) { return; }
        var threshold = getScrollOffset() + 24;
        var activeId = '';
        var best = null;
        tocTargets.forEach(function (item) {
            var el = doc.getElementById(item.id);
            if (!el || el.hidden || (el.closest('.docs-module') && el.closest('.docs-module').hidden)) { return; }
            var rect = el.getBoundingClientRect();
            if (rect.top <= threshold) {
                if (!best || rect.top >= best.top) {
                    best = { top: rect.top, id: item.id };
                }
            }
        });
        if (best) {
            activeId = best.id;
        } else {
            // 尚未滚动到任何条目时，高亮第一个可见条目
            for (var i = 0; i < tocTargets.length; i++) {
                var t = tocTargets[i];
                var el = doc.getElementById(t.id);
                if (el && !el.hidden && !(el.closest('.docs-module') && el.closest('.docs-module').hidden)) {
                    activeId = t.id;
                    break;
                }
            }
        }
        tocLinks.forEach(function (link) {
            var href = link.getAttribute('href');
            var active = href === '#' + activeId;
            link.classList.toggle('is-active', active);
            if (active) {
                link.setAttribute('aria-current', 'location');
            } else {
                link.removeAttribute('aria-current');
            }
        });
    }

    var ticking = false;
    function onScroll() {
        if (ticking) { return; }
        ticking = true;
        window.requestAnimationFrame(function () {
            ticking = false;
            updateActiveToc();
        });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () {
        updateScrollOffset();
        onScroll();
    });

    /* ---------- 代码一键复制 ---------- */
    var toast = doc.getElementById('toast');
    var toastTimer = null;

    function showToast(message) {
        if (!toast) { return; }
        toast.textContent = message;
        toast.classList.add('is-show');
        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(function () {
            toast.classList.remove('is-show');
        }, 2200);
    }

    function legacyCopy(text) {
        var area = doc.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.top = '-9999px';
        area.style.left = '-9999px';
        area.style.opacity = '0';
        doc.body.appendChild(area);
        area.select();
        area.setSelectionRange(0, area.value.length);
        var ok = false;
        try { ok = doc.execCommand('copy'); } catch (e) { ok = false; }
        doc.body.removeChild(area);
        return ok;
    }

    function copyText(text) {
        if (navigator.clipboard && window.isSecureContext) {
            return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () {
                return legacyCopy(text);
            });
        }
        return Promise.resolve(legacyCopy(text));
    }

    function onCopyClick(btn) {
        var block = btn.closest('.code-block');
        if (!block) { return; }
        var codeEl = block.querySelector('pre code');
        if (!codeEl) { return; }
        var text = codeEl.textContent || '';
        var label = btn.querySelector('span') || btn;
        copyText(text).then(function (ok) {
            if (!ok) {
                showToast('复制失败，请手动选择代码复制');
                return;
            }
            btn.classList.add('is-copied');
            label.textContent = '已复制';
            btn.setAttribute('aria-label', '已复制代码');
            showToast('代码已复制到剪贴板');
            window.setTimeout(function () {
                btn.classList.remove('is-copied');
                label.textContent = '复制';
                btn.setAttribute('aria-label', '复制代码');
            }, 1600);
        });
    }

    doc.addEventListener('click', function (event) {
        var btn = event.target && event.target.closest ? event.target.closest('.code-copy') : null;
        if (btn) {
            onCopyClick(btn);
            return;
        }
        // 点击条目 # 链接时把该条目锚点复制到剪贴板（不阻止默认跳转）
        var hashLink = event.target && event.target.closest ? event.target.closest('.entry-hash') : null;
        if (hashLink) {
            var url = location.origin + location.pathname + hashLink.getAttribute('href');
            copyText(url).then(function (ok) {
                if (ok) { showToast('已复制条目链接'); }
            });
        }
    });

    /* ---------- 键盘快捷键 ---------- */
    doc.addEventListener('keydown', function (event) {
        var tag = (doc.activeElement && doc.activeElement.tagName || '').toLowerCase();
        var typing = tag === 'input' || tag === 'textarea' || tag === 'select' || (doc.activeElement && doc.activeElement.isContentEditable);
        var key = event.key || '';
        if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'k') {
            event.preventDefault();
            searchInput.focus();
            searchInput.select();
            return;
        }
        if (!typing && key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
            event.preventDefault();
            searchInput.focus();
            searchInput.select();
            return;
        }
        if (key === 'Escape' || key === 'Esc') {
            if (doc.activeElement === searchInput) {
                if (searchInput.value) {
                    event.preventDefault();
                    state.query = '';
                    searchInput.value = '';
                    applyFilters();
                }
                searchInput.blur();
            }
        }
    });

    /* ---------- 初始化 ---------- */
    updateScrollOffset();
    applyFilters();
    onScroll();
})();
