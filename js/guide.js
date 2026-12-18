/* ============================================================
   AIR 官网 · 操作指南页交互
   - FAQ 关键词筛选、展开全部 / 收起全部
   - 顶部快捷目录当前区块高亮
   - 无第三方依赖，原生 JS 实现
   ============================================================ */
(function () {
    'use strict';

    var doc = document;

    /* ---------- FAQ 搜索与展开/收起 ---------- */
    var faqList = doc.getElementById('faq-list');
    var faqSearch = doc.getElementById('faq-search');
    var faqCount = doc.getElementById('faq-result-count');
    var faqEmpty = doc.getElementById('faq-empty');
    var faqReset = doc.getElementById('faq-reset');
    var faqExpand = doc.getElementById('faq-expand');
    var faqCollapse = doc.getElementById('faq-collapse');

    if (faqList) {
        var faqItems = Array.prototype.slice.call(faqList.querySelectorAll('details'));

        var applyFilter = function () {
            var query = faqSearch ? faqSearch.value.trim().toLowerCase() : '';
            var matched = 0;

            faqItems.forEach(function (item) {
                var text = (item.textContent || '').toLowerCase();
                var hit = !query || text.indexOf(query) !== -1;
                item.hidden = !hit;
                if (hit) {
                    matched += 1;
                } else {
                    item.open = false;
                }
            });

            if (faqCount) {
                faqCount.textContent = query
                    ? '关键词“' + faqSearch.value.trim() + '”匹配到 ' + matched + ' 条问题'
                    : '共 ' + faqItems.length + ' 条常见问题，点击标题展开答案';
            }
            if (faqEmpty) {
                faqEmpty.hidden = !query || matched > 0;
            }
            if (faqList) {
                faqList.hidden = matched === 0;
            }
        };

        if (faqSearch) {
            faqSearch.addEventListener('input', applyFilter);
        }
        if (faqReset) {
            faqReset.addEventListener('click', function () {
                if (faqSearch) {
                    faqSearch.value = '';
                    faqSearch.focus();
                }
                applyFilter();
            });
        }
        if (faqExpand) {
            faqExpand.addEventListener('click', function () {
                faqItems.forEach(function (item) {
                    if (!item.hidden) {
                        item.open = true;
                    }
                });
            });
        }
        if (faqCollapse) {
            faqCollapse.addEventListener('click', function () {
                faqItems.forEach(function (item) {
                    item.open = false;
                });
            });
        }

        applyFilter();
    }

    /* ---------- 快捷目录当前区块高亮 ---------- */
    var tocLinks = Array.prototype.slice.call(doc.querySelectorAll('.guide-toc a[href^="#"]'));
    var tocEntries = tocLinks.map(function (link) {
        return { link: link, el: doc.getElementById(link.getAttribute('href').slice(1)) };
    }).filter(function (item) { return item.el; });

    if (tocEntries.length && 'IntersectionObserver' in window) {
        var setCurrent = function (id) {
            tocEntries.forEach(function (item) {
                var active = item.el.id === id;
                item.link.classList.toggle('is-current', active);
                if (active) {
                    item.link.setAttribute('aria-current', 'true');
                } else {
                    item.link.removeAttribute('aria-current');
                }
            });
        };

        var tocObserver = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    setCurrent(entry.target.id);
                }
            });
        }, { rootMargin: '-32% 0px -58% 0px', threshold: 0 });

        tocEntries.forEach(function (item) { tocObserver.observe(item.el); });
    }
})();
