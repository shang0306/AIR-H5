/* ============================================================
   AIR 官网 · 更新历史后台管理
   依赖：js/main.js、js/updates-store.js
   功能：新增 / 编辑 / 删除 / 恢复默认配置 / 导出与导入 JSON
   ============================================================ */
(function () {
    'use strict';

    var store = window.AIRUpdatesStore;
    var doc = document;
    var form = doc.getElementById('update-form');
    if (!store || !form) { return; }

    var formTitle = doc.getElementById('admin-form-title');
    var formMessage = doc.getElementById('admin-form-message');
    var idInput = doc.getElementById('update-id');
    var versionInput = doc.getElementById('update-version');
    var dateInput = doc.getElementById('update-date');
    var titleInput = doc.getElementById('update-title');
    var summaryInput = doc.getElementById('update-summary');
    var changesInput = doc.getElementById('update-changes');
    var lanzouInput = doc.getElementById('update-lanzou');
    var passwordInput = doc.getElementById('update-lanzou-password');
    var officialInput = doc.getElementById('update-official');
    var tagsInput = doc.getElementById('update-tags');
    var saveBtn = doc.getElementById('admin-save-btn');
    var cancelEditBtn = doc.getElementById('admin-cancel-edit');
    var resetFormBtn = doc.getElementById('admin-reset-form');
    var exportBtn = doc.getElementById('admin-export');
    var importInput = doc.getElementById('admin-import');
    var resetDefaultsBtn = doc.getElementById('admin-reset-defaults');
    var recordsEl = doc.getElementById('admin-records');
    var countEl = doc.getElementById('admin-count');
    var sourceBadge = doc.getElementById('admin-source-badge');
    var jsonPreview = doc.getElementById('admin-json-preview');
    var confirmEl = doc.getElementById('admin-confirm');
    var confirmTitle = doc.getElementById('admin-confirm-title');
    var confirmMessage = doc.getElementById('admin-confirm-message');
    var confirmOkBtn = doc.getElementById('admin-confirm-ok');
    var confirmCancelBtn = doc.getElementById('admin-confirm-cancel');

    var editingId = null;
    var confirmAction = null;

    function escapeHTML(value) {
        return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
            return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
        });
    }

    function todayString() {
        var now = new Date();
        var m = String(now.getMonth() + 1).padStart(2, '0');
        var d = String(now.getDate()).padStart(2, '0');
        return now.getFullYear() + '-' + m + '-' + d;
    }

    function setMessage(text, type) {
        if (!formMessage) { return; }
        formMessage.textContent = text || '';
        formMessage.className = 'admin-form-message' + (type ? ' is-' + type : '');
    }

    function resetForm() {
        editingId = null;
        form.reset();
        idInput.value = '';
        dateInput.value = todayString();
        var cfg = store.getDownloadConfig ? store.getDownloadConfig() : { lanzou: { url: '', password: '' }, official: { url: '' } };
        lanzouInput.value = '';
        passwordInput.value = '';
        lanzouInput.placeholder = '留空继承全局配置' + (cfg.lanzou.url ? '（' + cfg.lanzou.url + '）' : '');
        passwordInput.placeholder = '留空继承全局配置' + (cfg.lanzou.password ? '（' + cfg.lanzou.password + '）' : '');
        officialInput.placeholder = '留空继承全局官网下载地址';
        formTitle.textContent = '新增更新记录';
        saveBtn.textContent = '保存更新记录';
        cancelEditBtn.hidden = true;
    }

    function fillForm(record) {
        editingId = record.id;
        idInput.value = record.id;
        versionInput.value = record.version || '';
        dateInput.value = record.date || '';
        titleInput.value = record.title || '';
        summaryInput.value = record.summary || '';
        changesInput.value = (record.changes || []).join('\n');
        // 记录级字段仅回填自定义覆盖值；留空表示继承 config/site-config.js
        lanzouInput.value = record.lanzouUrl || '';
        passwordInput.value = record.lanzouPassword || '';
        officialInput.value = record.officialUrl || '';
        tagsInput.value = (record.tags || []).join('，');
        formTitle.textContent = '编辑更新记录 · ' + record.version;
        saveBtn.textContent = '保存修改';
        cancelEditBtn.hidden = false;
        setMessage('', '');
        render();
        var panel = doc.getElementById('admin-form-panel');
        if (panel && panel.scrollIntoView) {
            panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        versionInput.focus();
    }

    function collectForm() {
        return {
            version: versionInput.value,
            date: dateInput.value,
            title: titleInput.value,
            summary: summaryInput.value,
            changes: changesInput.value,
            lanzouUrl: lanzouInput.value,
            lanzouPassword: passwordInput.value,
            officialUrl: officialInput.value,
            tags: tagsInput.value
        };
    }

    function renderRecord(record) {
        var changes = record.changes || [];
        var tags = record.tags || [];
        var cfg = store.getDownloadConfig ? store.getDownloadConfig() : { lanzou: { url: '', password: '' }, official: { url: '' } };
        var resolvedLanzou = record.lanzouUrl || cfg.lanzou.url || '';
        var resolvedPassword = record.lanzouPassword || cfg.lanzou.password || '';
        var resolvedOfficial = record.officialUrl || cfg.official.url || '';
        return '<article class="admin-record' + (record.id === editingId ? ' is-editing' : '') + '" data-record-id="' + escapeHTML(record.id) + '">' +
            '<div class="admin-record-head">' +
                '<div class="admin-record-version">' +
                    '<strong>' + escapeHTML(record.version) + '</strong>' +
                    (record.id === editingId ? '<span class="update-tag">编辑中</span>' : '') +
                    tags.map(function (tag) { return '<span class="update-tag">' + escapeHTML(tag) + '</span>'; }).join('') +
                '</div>' +
                '<time class="admin-record-date" datetime="' + escapeHTML(record.date) + '">' + escapeHTML(record.date) + '</time>' +
            '</div>' +
            '<h3 class="admin-record-title">' + escapeHTML(record.title) + '</h3>' +
            (record.summary ? '<p class="admin-record-summary">' + escapeHTML(record.summary) + '</p>' : '') +
            '<p class="admin-record-meta">更新内容 ' + changes.length + ' 条 · 蓝奏云：' + escapeHTML(resolvedLanzou) +
                (record.lanzouUrl ? '（版本自定义）' : '（继承全局）') +
                ' · 提取码：' + escapeHTML(resolvedPassword) +
                ' · 官网下载：' + escapeHTML(resolvedOfficial || '未配置') +
                (record.officialUrl ? '（版本自定义）' : '（继承全局）') + '</p>' +
            '<div class="admin-record-actions">' +
                '<button class="btn btn-admin-soft" type="button" data-action="edit" data-id="' + escapeHTML(record.id) + '">编辑</button>' +
                '<button class="btn btn-admin-danger" type="button" data-action="delete" data-id="' + escapeHTML(record.id) + '">删除</button>' +
            '</div>' +
        '</article>';
    }

    function render() {
        var updates = store.getAll();
        if (countEl) { countEl.textContent = '共 ' + updates.length + ' 条'; }
        if (sourceBadge) { sourceBadge.textContent = store.getSource() === 'local' ? '本地管理数据' : '配置数据'; }
        if (jsonPreview) { jsonPreview.textContent = store.exportJSON(true); }
        if (!updates.length) {
            recordsEl.innerHTML = '<div class="admin-empty">暂无更新记录，请在左侧表单中新增第一条版本记录，或恢复默认配置。</div>';
            return;
        }
        recordsEl.innerHTML = updates.map(renderRecord).join('');
    }

    function openConfirm(title, message, okText, action) {
        confirmTitle.textContent = title;
        confirmMessage.textContent = message;
        confirmOkBtn.textContent = okText;
        confirmAction = action;
        confirmEl.hidden = false;
        confirmEl.setAttribute('aria-hidden', 'false');
        confirmOkBtn.focus();
    }

    function closeConfirm() {
        confirmEl.hidden = true;
        confirmEl.setAttribute('aria-hidden', 'true');
        confirmAction = null;
    }

    form.addEventListener('submit', function (event) {
        event.preventDefault();
        var payload = collectForm();
        var errors = store.validate(payload);
        if (errors.length) {
            setMessage(errors.join('；'), 'error');
            var firstField = errors[0].indexOf('版本号') !== -1 ? versionInput
                : errors[0].indexOf('发布') !== -1 ? dateInput
                : errors[0].indexOf('更新内容') !== -1 ? changesInput
                : errors[0].indexOf('蓝奏云') !== -1 ? lanzouInput
                : officialInput;
            if (firstField) { firstField.focus(); }
            return;
        }
        var wasEditing = !!editingId;
        var targetId = editingId;
        var task = wasEditing ? store.update(targetId, payload) : store.add(payload);
        task.then(function (record) {
            resetForm();
            render();
            setMessage((wasEditing ? '已保存对 ' : '已新增 ') + record.version + (wasEditing ? ' 的修改。' : ' 更新记录。'), 'success');
        }).catch(function (error) {
            setMessage(error && error.message ? error.message : '保存失败，请检查输入内容。', 'error');
        });
    });

    cancelEditBtn.addEventListener('click', function () {
        resetForm();
        render();
        setMessage('已取消编辑。', '');
    });

    resetFormBtn.addEventListener('click', function () {
        resetForm();
        render();
        setMessage('', '');
    });

    recordsEl.addEventListener('click', function (event) {
        var btn = event.target && event.target.closest ? event.target.closest('[data-action]') : null;
        if (!btn) { return; }
        var id = btn.getAttribute('data-id');
        var record = store.getById(id);
        if (!record) { return; }
        if (btn.getAttribute('data-action') === 'edit') {
            fillForm(record);
            return;
        }
        if (btn.getAttribute('data-action') === 'delete') {
            openConfirm('删除更新记录', '确定要删除 ' + record.version + '（' + record.date + '）的更新记录吗？删除后可通过“恢复默认配置”还原默认数据。', '确认删除', function () {
                return store.remove(id).then(function () {
                    if (editingId === id) {
                        resetForm();
                    }
                    render();
                    setMessage('已删除 ' + record.version + ' 更新记录。', 'success');
                }).catch(function (error) {
                    setMessage(error && error.message ? error.message : '删除失败。', 'error');
                });
            });
        }
    });

    exportBtn.addEventListener('click', function () {
        var json = store.exportJSON(true);
        try {
            var blob = new Blob([json + '\n'], { type: 'application/json;charset=utf-8' });
            var url = URL.createObjectURL(blob);
            var a = doc.createElement('a');
            a.href = url;
            a.download = 'updates.json';
            doc.body.appendChild(a);
            a.click();
            doc.body.removeChild(a);
            window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
            setMessage('已导出 updates.json，替换仓库中的 data/updates.json 并部署后即可对全部访客生效。', 'success');
        } catch (error) {
            setMessage('导出失败，请复制下方“当前配置 JSON”手动保存。', 'error');
        }
    });

    importInput.addEventListener('change', function () {
        var file = importInput.files && importInput.files[0];
        if (!file) { return; }
        var reader = new FileReader();
        reader.onload = function () {
            store.importData(String(reader.result || '')).then(function () {
                resetForm();
                render();
                setMessage('已导入更新历史配置，共 ' + store.getAll().length + ' 条记录。', 'success');
            }).catch(function (error) {
                setMessage(error && error.message ? error.message : '导入失败，请检查 JSON 格式。', 'error');
            });
            importInput.value = '';
        };
        reader.onerror = function () {
            setMessage('文件读取失败，请重试。', 'error');
            importInput.value = '';
        };
        reader.readAsText(file, 'utf-8');
    });

    resetDefaultsBtn.addEventListener('click', function () {
        openConfirm('恢复默认配置', '确定要清除当前浏览器中的后台修改，并恢复 data/updates.json 的默认更新记录吗？', '确认恢复', function () {
            return store.reset().then(function () {
                resetForm();
                render();
                setMessage('已恢复 data/updates.json 默认配置。', 'success');
            }).catch(function (error) {
                setMessage(error && error.message ? error.message : '恢复默认配置失败。', 'error');
            });
        });
    });

    confirmCancelBtn.addEventListener('click', closeConfirm);
    confirmEl.addEventListener('click', function (event) {
        if (event.target && event.target.hasAttribute && event.target.hasAttribute('data-admin-confirm-cancel')) {
            closeConfirm();
        }
    });
    doc.addEventListener('keydown', function (event) {
        if ((event.key === 'Escape' || event.key === 'Esc') && !confirmEl.hidden) {
            event.preventDefault();
            closeConfirm();
        }
    });
    confirmOkBtn.addEventListener('click', function () {
        var action = confirmAction;
        closeConfirm();
        if (typeof action === 'function') {
            var result = action();
            if (result && typeof result.catch === 'function') {
                result.catch(function (error) {
                    setMessage(error && error.message ? error.message : '操作失败。', 'error');
                });
            }
        }
    });

    function bootstrap() {
        resetForm();
        render();
    }

    store.init().then(bootstrap).catch(function (error) {
        resetForm();
        render();
        setMessage(error && error.message ? error.message : '初始化更新历史数据失败。', 'error');
    });
    store.subscribe(function () { render(); });
})();
