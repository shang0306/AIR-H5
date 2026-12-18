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
                    btn.textContent = '已复制';
                    showToast('已复制邮箱：' + text);
                    window.setTimeout(function () { btn.textContent = original; }, 1600);
                } else {
                    showToast('复制失败，请手动选择邮箱复制');
                }
            });
        });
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
