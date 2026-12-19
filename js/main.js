/* ============================================================
   AIR 官网交互脚本
   - 无任何第三方依赖，原生 JS 实现
   - 模块：顶部状态 / 移动端抽屉 / 滚动显现 / 导航高亮 / 复制邮箱 / 回到顶部
   ============================================================ */
(function () {
    'use strict';

    var doc = document;
    var root = doc.documentElement;
    var prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // 脚本可用时才启用滚动显现隐藏态，保证禁用/加载失败 JS 时内容仍完整可见
    root.classList.add('js');

    /* ---------- 顶部导航滚动状态 ---------- */
    var header = doc.getElementById('site-header');
    var toTop = doc.getElementById('to-top');

    function onScroll() {
        var y = window.pageYOffset || doc.documentElement.scrollTop || 0;
        if (header) {
            header.classList.toggle('is-scrolled', y > 8);
        }
        if (toTop) {
            toTop.classList.toggle('is-visible', y > 560);
        }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    /* ---------- 移动端导航抽屉 ---------- */
    var navToggle = doc.getElementById('nav-toggle');
    var mobileNav = doc.getElementById('mobile-nav');
    var mobileClose = doc.getElementById('mobile-close');
    var mobileLinks = mobileNav ? mobileNav.querySelectorAll('.mobile-links a, .mobile-nav-foot a') : [];
    var lastFocus = null;

    function getMobileFocusable() {
        if (!mobileNav) { return []; }
        return Array.prototype.slice.call(
            mobileNav.querySelectorAll('a[href], button:not([disabled])')
        ).filter(function (el) {
            return el.offsetParent !== null;
        });
    }

    function openMenu() {
        if (!mobileNav || !navToggle) { return; }
        lastFocus = doc.activeElement;
        mobileNav.classList.add('is-open');
        mobileNav.setAttribute('aria-hidden', 'false');
        navToggle.setAttribute('aria-expanded', 'true');
        navToggle.setAttribute('aria-label', '关闭导航菜单');
        doc.body.classList.add('nav-open');
        // 等抽屉进入可见状态后再移动焦点（双 rAF 兼容过渡初始帧）
        var focusFirst = function () {
            if (!mobileNav.classList.contains('is-open')) { return; }
            var target = mobileNav.querySelector('.mobile-links a') || getMobileFocusable()[0];
            if (target) {
                try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); }
            }
        };
        if (window.requestAnimationFrame) {
            window.requestAnimationFrame(function () {
                window.requestAnimationFrame(focusFirst);
            });
        } else {
            window.setTimeout(focusFirst, 30);
        }
    }

    function closeMenu(restoreFocus) {
        if (!mobileNav || !navToggle) { return; }
        if (!mobileNav.classList.contains('is-open')) { return; }
        mobileNav.classList.remove('is-open');
        mobileNav.setAttribute('aria-hidden', 'true');
        navToggle.setAttribute('aria-expanded', 'false');
        navToggle.setAttribute('aria-label', '打开导航菜单');
        doc.body.classList.remove('nav-open');
        if (restoreFocus !== false) {
            var canRestore = lastFocus && lastFocus !== doc.body && lastFocus !== doc.documentElement &&
                typeof lastFocus.focus === 'function' && doc.contains(lastFocus);
            var target = canRestore ? lastFocus : navToggle;
            target.focus();
        }
        lastFocus = null;
    }

    if (navToggle && mobileNav) {
        navToggle.addEventListener('click', function () {
            if (mobileNav.classList.contains('is-open')) {
                closeMenu();
            } else {
                openMenu();
            }
        });

        if (mobileClose) {
            mobileClose.addEventListener('click', function () { closeMenu(); });
        }

        // 点击遮罩区域关闭
        mobileNav.addEventListener('click', function (event) {
            if (event.target === mobileNav) {
                closeMenu();
            }
        });

        // 点击导航链接后关闭抽屉，保留默认锚点跳转
        Array.prototype.forEach.call(mobileLinks, function (link) {
            link.addEventListener('click', function () { closeMenu(false); });
        });

        doc.addEventListener('keydown', function (event) {
            if (!mobileNav.classList.contains('is-open')) { return; }
            if (event.key === 'Escape' || event.key === 'Esc') {
                event.preventDefault();
                closeMenu();
                return;
            }
            // 焦点限制在抽屉内部
            if (event.key === 'Tab') {
                var focusable = getMobileFocusable();
                if (!focusable.length) { return; }
                var first = focusable[0];
                var last = focusable[focusable.length - 1];
                if (event.shiftKey && doc.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && doc.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            }
        });

        window.addEventListener('resize', function () {
            if (window.innerWidth > 900) {
                closeMenu(false);
            }
        });
    }

    /* ---------- 滚动显现动效 ---------- */
    var revealItems = Array.prototype.slice.call(doc.querySelectorAll('.reveal'));
    if ('IntersectionObserver' in window && !prefersReducedMotion) {
        var revealObserver = new IntersectionObserver(function (entries, observer) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    observer.unobserve(entry.target);
                }
            });
        }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });

        revealItems.forEach(function (item) { revealObserver.observe(item); });

        // 极端情况下（如打印、后台标签页）兜底显示
        window.setTimeout(function () {
            revealItems.forEach(function (item) { item.classList.add('is-visible'); });
        }, 2500);
    } else {
        revealItems.forEach(function (item) { item.classList.add('is-visible'); });
    }

    /* ---------- 桌面导航当前区块高亮 ---------- */
    var desktopLinks = Array.prototype.slice.call(doc.querySelectorAll('.desktop-nav a[href^="#"]'));
    var sections = desktopLinks.map(function (link) {
        var id = link.getAttribute('href').slice(1);
        return { link: link, el: doc.getElementById(id) };
    }).filter(function (item) { return item.el; });

    function setActiveSection(id) {
        sections.forEach(function (item) {
            var active = item.el.id === id;
            item.link.classList.toggle('is-active', active);
            if (active) {
                item.link.setAttribute('aria-current', 'true');
            } else {
                item.link.removeAttribute('aria-current');
            }
        });
    }

    if ('IntersectionObserver' in window && sections.length) {
        var sectionObserver = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    setActiveSection(entry.target.id);
                }
            });
        }, { rootMargin: '-38% 0px -52% 0px', threshold: 0 });
        sections.forEach(function (item) { sectionObserver.observe(item.el); });
    }

    /* ---------- Toast 与复制邮箱 ---------- */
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
        area.style.opacity = '0';
        doc.body.appendChild(area);
        area.select();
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

    Array.prototype.forEach.call(doc.querySelectorAll('.copy-btn'), function (btn) {
        btn.addEventListener('click', function () {
            var text = btn.getAttribute('data-copy') || '';
            if (!text) { return; }
            copyText(text).then(function (ok) {
                if (ok) {
                    var original = btn.textContent;
                    var copyLabel = btn.getAttribute('data-copy-label') || '内容';
                    btn.textContent = '已复制';
                    showToast('已复制' + copyLabel + '：' + text);
                    window.setTimeout(function () { btn.textContent = original; }, 1600);
                } else {
                    showToast('复制失败，请手动选择内容复制');
                }
            });
        });
    });

    /* ---------- 下载配置读取与 DOM 同步 ---------- */
    function getDownloadConfig() {
        var cfg = (window.AIR_SITE_CONFIG && window.AIR_SITE_CONFIG.download) || {};
        var official = cfg.official || {};
        var lanzou = cfg.lanzou || {};
        return {
            version: cfg.version || '',
            filename: cfg.filename || '',
            size: cfg.size || '',
            sizeBytes: Number(cfg.sizeBytes) || 0,
            official: {
                url: official.url || '',
                label: official.label || '官网下载',
                openInNewTab: official.openInNewTab !== false
            },
            lanzou: {
                url: lanzou.url || '',
                password: lanzou.password || '',
                label: lanzou.label || '蓝奏云下载',
                badgePrefix: lanzou.badgePrefix || '密码'
            },
            notes: cfg.notes || {}
        };
    }

    function applyDownloadConfig() {
        var cfg = getDownloadConfig();
        Array.prototype.forEach.call(doc.querySelectorAll('[data-download="official"]'), function (link) {
            if (!cfg.official.url) { return; }
            link.setAttribute('href', cfg.official.url);
            link.removeAttribute('download');
            if (cfg.official.openInNewTab) {
                link.setAttribute('target', '_blank');
                link.setAttribute('rel', 'noopener noreferrer');
            } else {
                link.removeAttribute('target');
            }
        });
        Array.prototype.forEach.call(doc.querySelectorAll('[data-lanzou-download]'), function (link) {
            // data-lanzou-url / data-lanzou-password 仅用于版本级自定义覆盖；
            // 未设置覆盖时实时读取全局配置，确保修改配置即可全局生效。
            var customUrl = link.getAttribute('data-lanzou-url') || '';
            var targetUrl = customUrl || cfg.lanzou.url;
            if (targetUrl) { link.setAttribute('href', targetUrl); }
            link.setAttribute('target', '_blank');
            link.setAttribute('rel', 'noopener noreferrer');
        });
        var textMap = {
            'lanzou.password': cfg.lanzou.password,
            'lanzou.url': cfg.lanzou.url,
            'lanzou.label': cfg.lanzou.label,
            'official.url': cfg.official.url,
            'download.filename': cfg.filename,
            'download.size': cfg.size,
            'download.sizeLabel': cfg.size ? '约 ' + cfg.size : '',
            'download.version': cfg.version,
            'download.versionSize': (cfg.version && cfg.size) ? '版本 ' + cfg.version + ' · 约 ' + cfg.size : ''
        };
        Array.prototype.forEach.call(doc.querySelectorAll('[data-config-text]'), function (el) {
            var key = el.getAttribute('data-config-text');
            if (Object.prototype.hasOwnProperty.call(textMap, key) && textMap[key]) {
                el.textContent = textMap[key];
            }
        });
        Array.prototype.forEach.call(doc.querySelectorAll('[data-config-link="lanzou.url"]'), function (el) {
            if (cfg.lanzou.url) { el.setAttribute('href', cfg.lanzou.url); }
            el.setAttribute('target', '_blank');
            el.setAttribute('rel', 'noopener noreferrer');
        });
        Array.prototype.forEach.call(doc.querySelectorAll('[data-lanzou-password-badge]'), function (el) {
            if (cfg.lanzou.password) { el.textContent = cfg.lanzou.badgePrefix + ' ' + cfg.lanzou.password; }
        });
    }

    applyDownloadConfig();
    window.AIRDownloadConfig = { get: getDownloadConfig, apply: applyDownloadConfig };

    /* ---------- 蓝奏云下载提示弹窗 ---------- */
    var lanzouModal = null;
    var lanzouLastFocus = null;
    var lanzouCurrentUrl = '';
    var lanzouCurrentPassword = '';

    function getLanzouModal() {
        if (lanzouModal) { return lanzouModal; }
        lanzouModal = doc.getElementById('lanzou-modal');
        if (lanzouModal) { return lanzouModal; }
        lanzouModal = doc.createElement('div');
        lanzouModal.className = 'lanzou-modal';
        lanzouModal.id = 'lanzou-modal';
        lanzouModal.hidden = true;
        lanzouModal.innerHTML =
            '<div class="lanzou-modal-mask" data-lanzou-close></div>' +
            '<div class="lanzou-modal-card" role="dialog" aria-modal="true" aria-labelledby="lanzou-modal-title" tabindex="-1">' +
                '<button class="lanzou-modal-close" type="button" aria-label="关闭蓝奏云下载提示" data-lanzou-close>×</button>' +
                '<span class="lanzou-modal-badge">蓝奏云网盘下载</span>' +
                '<h2 id="lanzou-modal-title">蓝奏云下载 · 提取码提示</h2>' +
                '<p class="lanzou-modal-desc">' + (getDownloadConfig().notes.slowOfficialTip || '官网下载速度过慢时，可选择蓝奏云网盘下载作为替代方案。') + '已自动带出下载密码，复制后打开蓝奏云页面输入即可。</p>' +
                '<div class="lanzou-secret-row">' +
                    '<span class="lanzou-secret-label">下载密码</span>' +
                    '<strong class="lanzou-password-value" id="lanzou-password-value">' + (lanzouCurrentPassword || getDownloadConfig().lanzou.password) + '</strong>' +
                    '<button class="btn btn-primary btn-sm" id="lanzou-copy-password" type="button">复制密码</button>' +
                    '<span class="lanzou-copy-tip" id="lanzou-copy-feedback">正在尝试自动复制密码…</span>' +
                '</div>' +
                '<div class="lanzou-secret-row">' +
                    '<span class="lanzou-secret-label">下载链接</span>' +
                    '<code class="lanzou-link-value" id="lanzou-link-value">' + (lanzouCurrentUrl || getDownloadConfig().lanzou.url) + '</code>' +
                    '<button class="btn btn-ghost btn-sm" id="lanzou-copy-link" type="button">复制链接</button>' +
                '</div>' +
                '<div class="lanzou-modal-actions">' +
                    '<a class="btn btn-primary" id="lanzou-open-link" href="' + (lanzouCurrentUrl || getDownloadConfig().lanzou.url) + '" target="_blank" rel="noopener noreferrer">打开蓝奏云下载页 <span aria-hidden="true">→</span></a>' +
                    '<button class="btn btn-ghost" type="button" data-lanzou-close>稍后再下载</button>' +
                '</div>' +
                '<p class="lanzou-modal-tip">提示：' + (getDownloadConfig().notes.lanzouFallbackTip || '蓝奏云下载为官网下载的备用渠道，安装包内容与官网下载一致；如官网下载速度正常，建议优先使用官网下载。') + '</p>' +
            '</div>';
        doc.body.appendChild(lanzouModal);

        var closeButtons = lanzouModal.querySelectorAll('[data-lanzou-close]');
        Array.prototype.forEach.call(closeButtons, function (btn) {
            btn.addEventListener('click', function () { closeLanzouModal(); });
        });

        var openLink = lanzouModal.querySelector('#lanzou-open-link');
        if (openLink) {
            openLink.addEventListener('click', function () {
                window.setTimeout(closeLanzouModal, 80);
            });
        }

        var copyPasswordBtn = lanzouModal.querySelector('#lanzou-copy-password');
        var copyFeedback = lanzouModal.querySelector('#lanzou-copy-feedback');
        if (copyPasswordBtn) {
            copyPasswordBtn.addEventListener('click', function () {
                copyText(lanzouCurrentPassword || getDownloadConfig().lanzou.password).then(function (ok) {
                    if (ok) {
                        setLanzouCopyFeedback('提取码已复制，可直接粘贴到蓝奏云提取码输入框。');
                        var original = copyPasswordBtn.textContent;
                        copyPasswordBtn.textContent = '已复制';
                        window.setTimeout(function () { copyPasswordBtn.textContent = original; }, 1600);
                    } else {
                        setLanzouCopyFeedback('自动复制不可用，请长按或手动选中上方密码复制。');
                    }
                });
            });
        }

        var copyLinkBtn = lanzouModal.querySelector('#lanzou-copy-link');
        if (copyLinkBtn) {
            copyLinkBtn.addEventListener('click', function () {
                copyText(lanzouCurrentUrl || getDownloadConfig().lanzou.url).then(function (ok) {
                    var original = copyLinkBtn.textContent;
                    if (ok) {
                        copyLinkBtn.textContent = '已复制';
                        showToast('已复制蓝奏云下载链接');
                        window.setTimeout(function () { copyLinkBtn.textContent = original; }, 1600);
                    } else {
                        showToast('复制失败，请手动选择链接复制');
                    }
                });
            });
        }

        lanzouModal.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' || event.key === 'Esc') {
                event.preventDefault();
                closeLanzouModal();
                return;
            }
            if (event.key !== 'Tab') { return; }
            var focusable = Array.prototype.slice.call(lanzouModal.querySelectorAll('a[href], button:not([disabled])')).filter(function (el) {
                return el.offsetParent !== null;
            });
            if (!focusable.length) { return; }
            var first = focusable[0];
            var last = focusable[focusable.length - 1];
            if (event.shiftKey && doc.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && doc.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        });
        return lanzouModal;
    }

    function setLanzouCopyFeedback(message) {
        var feedback = doc.getElementById('lanzou-copy-feedback');
        if (feedback) { feedback.textContent = message; }
    }

    function openLanzouModal(trigger) {
        var cfg = getDownloadConfig();
        var rawUrl = trigger && trigger.getAttribute ? trigger.getAttribute('data-lanzou-url') : '';
        var rawPassword = trigger && trigger.getAttribute ? trigger.getAttribute('data-lanzou-password') : '';
        lanzouCurrentUrl = /^https?:\/\//i.test(rawUrl || '') ? rawUrl : cfg.lanzou.url;
        lanzouCurrentPassword = rawPassword ? String(rawPassword) : cfg.lanzou.password;
        var modal = getLanzouModal();
        if (!modal) { return; }
        var pwdEl = modal.querySelector('#lanzou-password-value');
        var linkEl = modal.querySelector('#lanzou-link-value');
        var openLink = modal.querySelector('#lanzou-open-link');
        if (pwdEl) { pwdEl.textContent = lanzouCurrentPassword; }
        if (linkEl) { linkEl.textContent = lanzouCurrentUrl; }
        if (openLink) { openLink.setAttribute('href', lanzouCurrentUrl); }
        lanzouLastFocus = trigger || doc.activeElement;
        modal.hidden = false;
        modal.classList.add('is-open');
        modal.setAttribute('aria-hidden', 'false');
        doc.body.classList.add('download-modal-open');
        setLanzouCopyFeedback('正在尝试自动复制密码…');
        copyText(lanzouCurrentPassword).then(function (ok) {
            setLanzouCopyFeedback(ok
                ? '已自动复制提取码，可直接粘贴到蓝奏云提取码输入框。'
                : '自动复制不可用，请点击右侧“复制密码”或手动选中密码复制。');
        });
        var card = modal.querySelector('.lanzou-modal-card');
        if (card) {
            window.setTimeout(function () {
                try { card.focus({ preventScroll: true }); } catch (e) { card.focus(); }
            }, 30);
        }
    }

    function closeLanzouModal() {
        if (!lanzouModal || lanzouModal.hidden) { return; }
        lanzouModal.hidden = true;
        lanzouModal.classList.remove('is-open');
        lanzouModal.setAttribute('aria-hidden', 'true');
        doc.body.classList.remove('download-modal-open');
        var canRestore = lanzouLastFocus && lanzouLastFocus !== doc.body && doc.contains(lanzouLastFocus) &&
            lanzouLastFocus.offsetParent !== null && typeof lanzouLastFocus.focus === 'function';
        if (canRestore) {
            lanzouLastFocus.focus();
        }
        lanzouLastFocus = null;
    }

    doc.addEventListener('click', function (event) {
        var target = event.target;
        var trigger = null;
        while (target && target !== doc) {
            if (target.getAttribute && target.getAttribute('data-lanzou-download') !== null) {
                trigger = target;
                break;
            }
            target = target.parentNode;
        }
        if (!trigger) { return; }
        event.preventDefault();
        openLanzouModal(trigger);
    });

    /* ---------- 回到顶部 ---------- */
    if (toTop) {
        toTop.addEventListener('click', function () {
            var top = doc.getElementById('home') || doc.body;
            if (prefersReducedMotion || !top.scrollIntoView) {
                window.scrollTo(0, 0);
                return;
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    /* ---------- 页脚年份 ---------- */
    var yearEl = doc.getElementById('year');
    if (yearEl) {
        yearEl.textContent = String(new Date().getFullYear());
    }
})();
