(function () {
    'use strict';

    var AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
    var KEY = 'fees.data.v2';
    var KEY_MONTH = 'fees.month.v2';
    var KEY_GROUP = 'fees.group.v2';
    var KEY_VIEW = 'fees.view.v2';
    var KEY_SORT = 'fees.sort.v2';
    var seq = 0;

    function uid() { seq += 1; return 's' + Date.now().toString(36) + seq; }
    function ar(value) {
        return String(value).replace(/[0-9]/g, function (d) { return AR_DIGITS.charAt(Number(d)); });
    }
    function plural(n, one, two, few) {
        if (n === 1) return one;
        if (n === 2) return two;
        return ar(n) + ' ' + few;
    }

    function keyParts(key) {
        var parts = String(key).split('-');
        return { y: Number(parts[0]), m: Number(parts[1]) };
    }
    function makeKey(y, m) { return y + '-' + (m < 10 ? '0' + m : String(m)); }
    function prevKey(key) {
        var p = keyParts(key); var m = p.m - 1; var y = p.y;
        if (m < 1) { m = 12; y -= 1; }
        return makeKey(y, m);
    }
    function nextKey(key) {
        var p = keyParts(key); var m = p.m + 1; var y = p.y;
        if (m > 12) { m = 1; y += 1; }
        return makeKey(y, m);
    }
    function monthLabel(key) { return AR_MONTHS[keyParts(key).m - 1]; }
    function monthFull(key) { return AR_MONTHS[keyParts(key).m - 1] + ' ' + ar(keyParts(key).y); }
    function currentMonthKey() { var d = new Date(); return makeKey(d.getFullYear(), d.getMonth() + 1); }

    // The academic year: September through August.
    function schoolMonths() {
        var now = new Date();
        var year = now.getFullYear();
        var monthIndex = now.getMonth() + 1;
        var startYear = monthIndex >= 9 ? year : year - 1;
        var out = [];
        for (var i = 0; i < 12; i += 1) {
            var m = ((8 + i) % 12) + 1;
            var y = startYear + (i < 4 ? 0 : 1);
            out.push({ key: makeKey(y, m), label: AR_MONTHS[m - 1], year: y });
        }
        return out;
    }
    var SCHOOL = schoolMonths();

    // Every month the app can show: the school year, widened back so the sheet always lists six.
    var MONTH_LIST = (function () {
        var start = SCHOOL[0].key;
        var back = currentMonthKey();
        for (var i = 0; i < 5; i += 1) back = prevKey(back);
        if (back < start) start = back;
        var out = [];
        var k = start;
        var end = SCHOOL[SCHOOL.length - 1].key;
        var guard = 0;
        while (k <= end && guard < 40) { out.push(k); k = nextKey(k); guard += 1; }
        return out;
    })();

    var PALETTE = [
        { bg: '#E9F1EE', fg: '#4F8F7E' },
        { bg: '#F7EFE4', fg: '#B07A3F' },
        { bg: '#EEEBF7', fg: '#6A5A9E' },
        { bg: '#F9ECEC', fg: '#B4585F' },
        { bg: '#E9F0F7', fg: '#4A7BA6' },
        { bg: '#EFF2E7', fg: '#6D8A4A' }
    ];
    function colorFor(g) {
        var index = typeof g.color === 'number' ? g.color : 0;
        return PALETTE[index % PALETTE.length];
    }

    function blank() { return { v: 2, groups: [], sib: [] }; }
    function load(key, fallback) {
        try {
            var raw = localStorage.getItem(key);
            if (!raw) return fallback;
            var parsed = JSON.parse(raw);
            return parsed === null ? fallback : parsed;
        } catch (e) { return fallback; }
    }
    function save(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); return true; }
        catch (e) { toast('مش قادر يحفظ على الموبايل'); return false; }
    }
    function money(n) {
        var v = Math.round((Number(n) || 0) * 100) / 100;
        return v.toLocaleString('en-US');
    }
    function parseAmount(text, fallback) {
        var digits = String(text || '').replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); }).replace(/[^\d.]/g, '');
        var v = Number(digits);
        return isFinite(v) && v > 0 ? v : fallback;
    }

    var storageOk = true;
    try {
        localStorage.setItem('fees.probe', '1');
        localStorage.removeItem('fees.probe');
    } catch (e) { storageOk = false; }

    var bridge = window.AndroidData || null;

    var db = load(KEY, null);
    if ((!db || !db.groups || !db.groups.length) && bridge) {
        try {
            var disk = bridge.load();
            if (disk) {
                var fromDisk = JSON.parse(disk);
                if (fromDisk && fromDisk.groups && fromDisk.groups.length) {
                    db = { v: 2, groups: fromDisk.groups };
                    if (fromDisk.sib && fromDisk.sib.length) db.sib = fromDisk.sib;
                    try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e2) {}
                }
            }
        } catch (e) {}
    }
    if (!db || !db.groups) db = blank();

    if (typeof db.window !== 'number') db.window = 10;
    var colorsChanged = false;
    db.groups.forEach(function (item, index) {
        if (typeof item.color !== 'number') { item.color = index % PALETTE.length; colorsChanged = true; }
    });
    if (colorsChanged) { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e3) {} }

    var month = load(KEY_MONTH, null) || currentMonthKey();
    if (MONTH_LIST.indexOf(month) < 0) month = MONTH_LIST.indexOf(currentMonthKey()) >= 0 ? currentMonthKey() : MONTH_LIST[MONTH_LIST.length - 1];
    var groupId = load(KEY_GROUP, null) || (db.groups[0] ? db.groups[0].id : '');
    var savedView = load(KEY_VIEW, null);
    var view = (savedView === 'group' && groupId) ? 'group' : 'home';
    var tab = 'home';
    var search = '';
    var sortMode = load(KEY_SORT, null) || 'add';
    var filter = 'all';
    var editing = '';
    var confirmDel = '';
    var confirmGroupDel = '';
    var addOpen = false;
    var newGroupOpen = false;
    var pendingPay = null;
    var pendingUnmark = null;
    var sibPickFor = null;

    var el = {};
    ['backBtn', 'pageTitle', 'pageSub', 'monthBar', 'prevMonth', 'monthPill', 'monthPillText', 'nextMonth',
     'warnCard', 'avatar', 'homeView', 'accountsView', 'reportsView', 'settingsView', 'groupView',
     'groupCount', 'groupList', 'setupCard', 'firstGroup', 'newGroupBtn', 'newGroupForm',
     'tExpected', 'tCollected', 'tRemaining', 'accList', 'accMonthPill', 'repMonthPill', 'repGroups',
     'years', 'groupStrip', 'stripPaid', 'stripLate', 'stripLateLabel', 'stripOld', 'groupMonthPill', 'windowCard',
     'searchInput', 'sortChips', 'filters', 'emptyNote', 'list', 'addArea', 'groupForm',
     'exportText', 'importText', 'monthSheet', 'monthList',
     'payOverlay', 'payTitle', 'payInfo', 'payInput', 'payAllRow', 'payAll', 'payFull',
     'confirmOverlay', 'confirmText', 'confirmYes', 'confirmNo', 'confirmThird', 'toast', 'tabbar',
     'sibOverlay', 'sibSearch', 'sibList', 'sibOptWrap', 'sibOpt', 'sibOptText'
    ].forEach(function (id) { el[id] = document.getElementById(id); });

    var toastTimer = null;
    function toast(text, ms) {
        el.toast.textContent = text;
        el.toast.className = 'toast show';
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { el.toast.className = 'toast'; }, ms || 2400);
    }

    function group() {
        for (var i = 0; i < db.groups.length; i += 1) if (db.groups[i].id === groupId) return db.groups[i];
        return db.groups[0] || null;
    }
    function payFor(s, m) {
        var value = s && s.paid ? s.paid[m] : undefined;
        var amount = Number(s && s.amount) || 0;
        if (value === true) return amount;
        if (typeof value === 'number') return value;
        return 0;
    }
    function leftFor(s, m) {
        return Math.max(0, (Number(s.amount) || 0) - payFor(s, m));
    }
    function paidIn(s, m) {
        var amount = Number(s.amount) || 0;
        if (amount <= 0) return true;
        return payFor(s, m) >= amount;
    }
    function isPaid(s) { return paidIn(s, month); }
    function todayISO() {
        var d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
    function niceDate(iso) {
        if (!iso) return '';
        var parts = String(iso).split('-');
        if (parts.length !== 3) return '';
        var day = Number(parts[2]);
        var monthIndex = Number(parts[1]) - 1;
        if (!day || monthIndex < 0 || monthIndex > 11) return '';
        return ar(day) + ' ' + AR_MONTHS[monthIndex];
    }
    function lastPayDate(s, m) {
        var log = s.payLog || [];
        for (var i = log.length - 1; i >= 0; i -= 1) if (log[i].m === m) return log[i].d;
        return '';
    }
    function addPayment(s, m, amount, dateISO) {
        var left = leftFor(s, m);
        if (left <= 0) return false;
        var take = Math.min(amount, left);
        if (!(take > 0)) return false;
        s.paid = s.paid || {};
        s.paid[m] = payFor(s, m) + take;
        s.payLog = s.payLog || [];
        s.payLog.push({ m: m, d: dateISO || todayISO(), a: take });
        if (s.payLog.length > 300) s.payLog = s.payLog.slice(-300);
        return true;
    }
    function clearPayment(s, m) {
        if (s.paid) delete s.paid[m];
        if (s.payLog) s.payLog = s.payLog.filter(function (item) { return item.m !== m; });
    }

    /* ---------- الأخوات ---------- */
    // الربط علاقة ثابتة بين طالبين، متخزنة في db.sib كأزواج.
    // شكل paid و payLog ما اتغيرش خالص، فأي نسخة قديمة تتحدّث عادي.
    function sibPairs() {
        if (!db.sib || !db.sib.length) db.sib = db.sib || [];
        return db.sib;
    }
    function groupById(id) {
        for (var i = 0; i < db.groups.length; i += 1) if (db.groups[i].id === id) return db.groups[i];
        return null;
    }
    function sameSide(side, gid, sid) { return !!side && side.g === gid && side.s === sid; }
    function brosOf(gid, sid) {
        var out = [];
        (db.sib || []).forEach(function (p) {
            if (!p) return;
            if (sameSide(p.a, gid, sid)) out.push(p.b);
            else if (sameSide(p.b, gid, sid)) out.push(p.a);
        });
        return out;
    }
    function isLinked(gid1, sid1, gid2, sid2) {
        var list = brosOf(gid1, sid1);
        for (var i = 0; i < list.length; i += 1) if (list[i].g === gid2 && list[i].s === sid2) return true;
        return false;
    }
    function linkPair(gid1, sid1, gid2, sid2) {
        if (isLinked(gid1, sid1, gid2, sid2)) return false;
        sibPairs().push({ a: { g: gid1, s: sid1 }, b: { g: gid2, s: sid2 } });
        return true;
    }
    function unlinkPair(gid1, sid1, gid2, sid2) {
        db.sib = (db.sib || []).filter(function (p) {
            if (!p) return false;
            var ab = sameSide(p.a, gid1, sid1) && sameSide(p.b, gid2, sid2);
            var ba = sameSide(p.b, gid1, sid1) && sameSide(p.a, gid2, sid2);
            return !(ab || ba);
        });
    }
    function broNames(gid, sid) {
        return brosOf(gid, sid).map(function (b) {
            var bs = findStudent(b.g, b.s);
            return bs ? bs.name : '';
        }).filter(function (n) { return !!n; });
    }
    function monthsText(allocs) {
        var uniq = [];
        allocs.forEach(function (al) {
            var n = monthLabel(al.m);
            if (uniq.indexOf(n) < 0) uniq.push(n);
        });
        return uniq.join(' + ');
    }

    // The earliest month this group has any record in. Nothing older can be owed.
    function groupStartKey(g) {
        var best = '';
        g.students.forEach(function (s) {
            if (s.since && (!best || s.since < best)) best = s.since;
            if (s.paid) {
                Object.keys(s.paid).forEach(function (k) { if (!best || k < best) best = k; });
            }
            if (s.payLog) {
                s.payLog.forEach(function (e) { if (e && e.m && (!best || e.m < best)) best = e.m; });
            }
        });
        if (!best || best > month) return month;
        return best;
    }
    // He keeps collecting a month until the cutoff day of the month after it.
    var DEFAULT_CUTOFF = 10;
    function cutoffDay() {
        var v = Number(db.window);
        if (!(v >= 1 && v <= 28)) return DEFAULT_CUTOFF;
        return Math.round(v);
    }
    function windowCloseTime(monthKey) {
        var p = keyParts(monthKey);
        var m = p.m + 1;
        var y = p.y;
        if (m > 12) { m = 1; y += 1; }
        return new Date(y, m - 1, cutoffDay(), 23, 59, 59, 999).getTime();
    }
    function windowOpen(monthKey) {
        return new Date().getTime() <= windowCloseTime(monthKey);
    }
    function arrearsFor(g, s) {
        var start = groupStartKey(g);
        var k = month;
        var list = [];
        var due = 0;
        var guard = 0;
        while (k >= start && guard < 36) {
            // a month still inside its collection window is never arrears
            if (!paidIn(s, k) && !windowOpen(k)) { list.push(k); due += leftFor(s, k); }
            k = prevKey(k);
            guard += 1;
        }
        return { count: list.length, due: due, months: list };
    }
    function groupStats(g) {
        var paid = 0;
        var due = 0;
        var late = 0;
        var old = 0;
        g.students.forEach(function (s) {
            if (isPaid(s)) { paid += 1; return; }
            due += 1;
            var owed = arrearsFor(g, s).count;
            if (owed >= 1) late += 1;
            if (owed >= 2) old += 1;
        });
        return { paid: paid, due: due, late: late, old: old, total: g.students.length };
    }

    function button(text, kind, onClick) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn' + (kind ? ' ' + kind : '');
        b.textContent = text;
        b.addEventListener('click', onClick);
        return b;
    }
    function chip(text, on, onClick) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (on ? ' on' : '');
        b.textContent = text;
        b.addEventListener('click', onClick);
        return b;
    }
    function field(label, value, placeholder, numeric) {
        var wrap = document.createElement('label');
        var cap = document.createElement('span');
        cap.className = 'field-label';
        cap.textContent = label;
        var input = document.createElement('input');
        input.className = 'field';
        input.type = numeric ? 'tel' : 'text';
        input.inputMode = numeric ? 'numeric' : 'text';
        input.value = value === undefined || value === null ? '' : String(value);
        if (placeholder) input.placeholder = placeholder;
        wrap.appendChild(cap);
        wrap.appendChild(input);
        return { wrap: wrap, input: input };
    }

    function mirror() {
        if (!bridge) return;
        try { bridge.save(JSON.stringify(db)); } catch (e) {}
    }
    function persist() {
        if (save(KEY, db)) { mirror(); render(); }
    }

    window.__flush = function () {
        try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {}
        mirror();
    };
    window.__importData = function (text) {
        try {
            var parsed = JSON.parse(String(text || ''));
            if (!parsed || !parsed.groups || !parsed.groups.length) throw new Error('bad');
            db = { v: 2, groups: parsed.groups };
            if (typeof parsed.window === 'number') db.window = parsed.window;
            if (parsed.sib && parsed.sib.length) db.sib = parsed.sib;
            groupId = db.groups[0].id;
            addOpen = false;
            newGroupOpen = false;
            view = 'home';
            save(KEY_GROUP, groupId);
            if (save(KEY, db)) { mirror(); toast('تم استرجاع البيانات'); render(); }
            else toast('مش قادر يحفظ على الموبايل');
        } catch (e) {
            toast('الملف مش نسخة صالحة');
        }
    };
    window.__toast = toast;
    window.__unlocked = function () { render(); };
    window.__back = function () {
        if (view === 'group') { goHome(); return 'true'; }
        if (tab !== 'home') { setTab('home'); return 'true'; }
        return 'false';
    };

    function setMonth(next) {
        month = next;
        save(KEY_MONTH, month);
        render();
    }
    function stepMonth(delta) {
        var index = MONTH_LIST.indexOf(month) + delta;
        if (index < 0 || index >= MONTH_LIST.length) return;
        setMonth(MONTH_LIST[index]);
    }
    function setTab(next) {
        tab = next;
        if (view === 'group') { view = 'home'; save(KEY_VIEW, view); }
        editing = ''; addOpen = false; newGroupOpen = false;
        render();
        window.scrollTo(0, 0);
    }
    function openGroup(id) {
        groupId = id;
        save(KEY_GROUP, groupId);
        view = 'group';
        save(KEY_VIEW, view);
        editing = '';
        addOpen = false;
        confirmDel = '';
        filter = 'all';
        render();
        window.scrollTo(0, 0);
    }
    function goHome() {
        view = 'home';
        save(KEY_VIEW, view);
        editing = '';
        addOpen = false;
        newGroupOpen = false;
        confirmGroupDel = '';
        render();
    }

    /* ---------- shell ---------- */

    function render() {
        if (!db.groups.length) view = 'home';
        if (view === 'group' && !group()) view = 'home';
        var g = group();

        if (view === 'group' && g) {
            el.pageTitle.textContent = g.name;
            el.pageSub.textContent = ar(g.students.length) + ' طالب · الاشتراك ' + money(g.fee) + ' ج.م';
        } else if (tab === 'accounts') {
            el.pageTitle.textContent = 'حساباتي';
            el.pageSub.textContent = 'شهر ' + monthFull(month);
        } else if (tab === 'reports') {
            el.pageTitle.textContent = 'تقارير';
            el.pageSub.textContent = 'شهر ' + monthFull(month);
        } else if (tab === 'settings') {
            el.pageTitle.textContent = 'الإعدادات';
            el.pageSub.textContent = 'مصاريف الدروس';
        } else {
            el.pageTitle.textContent = 'مصاريف الدروس';
            el.pageSub.textContent = 'شهر ' + monthFull(month);
        }
        el.backBtn.hidden = view !== 'group';
        el.avatar.hidden = view === 'group';
        el.monthBar.hidden = view === 'group' || tab === 'reports' || tab === 'settings';
        el.monthPillText.textContent = monthFull(month);
        var index = MONTH_LIST.indexOf(month);
        el.prevMonth.disabled = index <= 0;
        el.nextMonth.disabled = index >= MONTH_LIST.length - 1;

        el.homeView.hidden = view !== 'home' || tab !== 'home';
        el.accountsView.hidden = view !== 'home' || tab !== 'accounts';
        el.reportsView.hidden = view !== 'home' || tab !== 'reports';
        el.settingsView.hidden = view !== 'home' || tab !== 'settings';
        el.groupView.hidden = view !== 'group';

        var tabs = el.tabbar.querySelectorAll('button');
        for (var i = 0; i < tabs.length; i += 1) {
            tabs[i].className = tabs[i].getAttribute('data-tab') === (view === 'group' ? 'home' : tab) ? 'on' : '';
        }

        if (view === 'group') renderGroup();
        else if (tab === 'home') renderHome();
        else if (tab === 'accounts') renderAccounts();
        else if (tab === 'reports') renderReports();
        else renderSettings();
    }

    /* ---------- home ---------- */

    function renderHome() {
        var count = db.groups.length;
        el.groupCount.textContent = count === 1 ? 'جروب واحد' : (count === 2 ? 'جروبين' : ar(count) + ' جروبات');

        var firstForm = count === 0;
        el.setupCard.hidden = !firstForm;
        el.groupList.hidden = firstForm;
        el.newGroupBtn.hidden = firstForm;
        el.exportText.value = JSON.stringify(db);

        if (firstForm) {
            el.firstGroup.textContent = '';
            var name = field('اسم الجروب', '', 'مثال: الصف الرابع الابتدائي');
            var fee = field('الاشتراك الشهري (ج.م)', '', 'مثال: 120', true);
            var actions = document.createElement('div');
            actions.className = 'actions';
            actions.appendChild(button('ضيف الجروب', 'primary', function () {
                var groupName = name.input.value.trim();
                if (!groupName) { toast('اكتب اسم الجروب'); return; }
                var amount = parseAmount(fee.input.value, 0);
                var created = { id: uid(), name: groupName, fee: amount, students: [], color: 0 };
                db.groups = [created];
                if (!save(KEY, db)) return;
                mirror();
                openGroup(created.id);
                addOpen = true;
                render();
            }));
            el.firstGroup.appendChild(name.wrap);
            el.firstGroup.appendChild(fee.wrap);
            el.firstGroup.appendChild(actions);
            el.newGroupForm.textContent = '';
            return;
        }

        el.groupList.textContent = '';
        db.groups.forEach(function (item) {
            var card = document.createElement('button');
            card.type = 'button';
            card.className = 'gcard';
            var tone = colorFor(item);

            var icon = document.createElement('span');
            icon.className = 'gicon';
            icon.style.background = tone.bg;
            icon.style.color = tone.fg;
            icon.innerHTML = '<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.2A2.2 2.2 0 0 1 6.2 3H19v16.4H6.2A2.2 2.2 0 0 0 4 21.6z"/><path d="M8 7.6h7M8 11h5"/></svg>';

            var text = document.createElement('span');
            text.className = 'gtext';
            var nm = document.createElement('span');
            nm.className = 'gname';
            nm.textContent = item.name;
            var meta = document.createElement('span');
            meta.className = 'gmeta';
            meta.textContent = ar(item.students.length) + ' طالب · الاشتراك ' + money(item.fee) + ' ج.م';
            text.appendChild(nm);
            text.appendChild(meta);

            var stats = groupStats(item);
            var badge = document.createElement('span');
            if (!stats.total) {
                badge.className = 'badge none';
                badge.textContent = 'فاضي';
            } else if (stats.due === 0) {
                badge.className = 'badge ok';
                badge.textContent = '✓ مكتمل';
            } else if (stats.late > 0) {
                badge.className = 'badge warn';
                badge.textContent = ar(stats.late) + ' متأخرين';
            } else if (windowOpen(month)) {
                badge.className = 'badge none';
                badge.textContent = ar(stats.due) + ' لسه';
            } else {
                badge.className = 'badge warn';
                badge.textContent = ar(stats.due) + ' متأخرين';
            }

            card.appendChild(icon);
            card.appendChild(text);
            card.appendChild(badge);
            card.addEventListener('click', function () { openGroup(item.id); });
            el.groupList.appendChild(card);
        });

        el.newGroupBtn.textContent = '+ ضيف جروب';
        el.newGroupForm.textContent = '';
        if (newGroupOpen) {
            var box = document.createElement('div');
            box.className = 'card';
            var gname = field('اسم الجروب', '', 'مثال: الصف الرابع الابتدائي');
            var gfee = field('الاشتراك الشهري (ج.م)', '', 'مثال: 120', true);
            var row = document.createElement('div');
            row.className = 'actions';
            row.appendChild(button('ضيف', 'primary', function () {
                var groupName = gname.input.value.trim();
                if (!groupName) { toast('اكتب اسم الجروب'); return; }
                var created = { id: uid(), name: groupName, fee: parseAmount(gfee.input.value, 0), students: [], color: db.groups.length % PALETTE.length };
                db.groups.push(created);
                newGroupOpen = false;
                if (save(KEY, db)) { mirror(); render(); toast('تم إضافة الجروب'); }
            }));
            row.appendChild(button('إلغاء', '', function () { newGroupOpen = false; render(); }));
            box.appendChild(gname.wrap);
            box.appendChild(gfee.wrap);
            box.appendChild(row);
            el.newGroupForm.appendChild(box);
        }
    }

    /* ---------- accounts ---------- */

    function renderAccounts() {
        var expected = 0;
        var collected = 0;
        db.groups.forEach(function (g) {
            g.students.forEach(function (s) {
                expected += Number(s.amount) || 0;
                collected += payFor(s, month);
            });
        });
        el.tExpected.textContent = money(expected);
        el.tCollected.textContent = money(collected);
        el.tRemaining.textContent = money(Math.max(0, expected - collected));

        el.accList.textContent = '';
        if (!db.groups.length) {
            var empty = document.createElement('p');
            empty.className = 'empty';
            empty.textContent = 'لسه مفيش جروبات. ضيف جروب من «جروباتي».';
            el.accList.appendChild(empty);
            return;
        }
        db.groups.forEach(function (g) {
            var total = 0;
            var got = 0;
            g.students.forEach(function (s) {
                total += Number(s.amount) || 0;
                got += payFor(s, month);
            });
            var row = document.createElement('div');
            row.className = 'arow';
            var top = document.createElement('div');
            top.className = 'top';
            var nm = document.createElement('span');
            nm.className = 'nm';
            nm.textContent = g.name;
            var amt = document.createElement('span');
            var full = total > 0 && got >= total;
            amt.className = 'amt' + (full ? '' : ' part');
            amt.textContent = money(got) + ' / ' + money(total);
            top.appendChild(nm);
            top.appendChild(amt);
            var bar = document.createElement('div');
            bar.className = 'bar';
            var fill = document.createElement('i');
            fill.className = full ? '' : 'part';
            fill.style.width = (total > 0 ? Math.min(100, Math.round((got / total) * 100)) : 0) + '%';
            bar.appendChild(fill);
            row.appendChild(top);
            row.appendChild(bar);
            row.addEventListener('click', function () { openGroup(g.id); });
            el.accList.appendChild(row);
        });
    }

    /* ---------- reports ---------- */

    function renderReports() {
        el.repMonthPill.textContent = monthFull(month);
        el.repGroups.textContent = '';
        db.groups.forEach(function (g) {
            var row = document.createElement('div');
            row.className = 'arow';
            var top = document.createElement('div');
            top.className = 'top';
            var nm = document.createElement('span');
            nm.className = 'nm';
            nm.textContent = g.name;
            var go = document.createElement('button');
            go.type = 'button';
            go.className = 'paybtn ok';
            go.textContent = 'بيان';
            go.addEventListener('click', function () {
                printStatement({ kind: 'group', group: g, month: month });
            });
            top.appendChild(nm);
            top.appendChild(go);
            row.appendChild(top);
            el.repGroups.appendChild(row);
        });

        el.years.textContent = '';
        SCHOOL.forEach(function (m) {
            var total = 0;
            var got = 0;
            db.groups.forEach(function (g) {
                g.students.forEach(function (s) {
                    total += Number(s.amount) || 0;
                    got += payFor(s, m.key);
                });
            });
            if (total === 0 && got === 0) return;
            var row = document.createElement('div');
            row.className = 'yrow';
            var lab = document.createElement('span');
            lab.textContent = m.label + ' ' + ar(m.year);
            var val = document.createElement('b');
            val.textContent = money(got) + ' من ' + money(total) + ' ج.م';
            row.appendChild(lab);
            row.appendChild(val);
            el.years.appendChild(row);
        });
        if (!el.years.children.length) {
            var none = document.createElement('p');
            none.className = 'empty';
            none.textContent = 'لسه مفيش تحصيل متسجل.';
            el.years.appendChild(none);
        }
    }

    /* ---------- settings ---------- */

    function renderSettings() {
        el.exportText.value = JSON.stringify(db);
        el.windowCard.textContent = '';
        var head = document.createElement('p');
        head.className = 'line';
        head.textContent = 'كل شهر بيفضل «لسه بيتحصّل» لحد اليوم ' + ar(cutoffDay()) + ' من الشهر اللي بعده، وبعد كده اللي ما دفعش يبقى متأخر.';
        var f = field('آخر يوم تحصيل في الشهر اللي بعده (1 إلى 28)', cutoffDay(), '', true);
        var actions = document.createElement('div');
        actions.className = 'actions';
        actions.appendChild(button('احفظ اليوم', 'primary', function () {
            var v = Math.round(Number(f.input.value));
            if (!(v >= 1 && v <= 28)) { toast('اكتب يوم من 1 لـ28'); return; }
            db.window = v;
            persist();
            toast('اتحفظ: التحصيل لحد يوم ' + ar(v));
        }));
        el.windowCard.appendChild(head);
        el.windowCard.appendChild(f.wrap);
        el.windowCard.appendChild(actions);
    }

    /* ---------- group ---------- */

    function renderGroup() {
        var g = group();
        if (!g) return;
        var stats = groupStats(g);
        var openNow = windowOpen(month);
        el.stripPaid.textContent = ar(stats.paid);
        el.stripLate.textContent = ar(stats.due);
        el.stripLate.className = 'v ' + (openNow ? 'due' : 'amber');
        el.stripLateLabel.textContent = openNow ? 'لسه' : 'متأخرين';
        el.stripOld.textContent = ar(stats.old);
        el.groupMonthPill.textContent = monthFull(month);

        el.searchInput.value = search;
        el.sortChips.textContent = '';
        [['add', 'ترتيب الإضافة'], ['alpha', 'أبجدي']].forEach(function (mode) {
            el.sortChips.appendChild(chip(mode[1], sortMode === mode[0], function () {
                sortMode = mode[0];
                save(KEY_SORT, sortMode);
                render();
            }));
        });
        el.filters.textContent = '';
        [['all', 'الكل'], ['paid', 'دفعوا'], ['unpaid', 'لسه']].forEach(function (f) {
            el.filters.appendChild(chip(f[1], filter === f[0], function () { filter = f[0]; editing = ''; confirmDel = ''; render(); }));
        });

        var students = g.students.slice();
        if (search.trim()) {
            var q = search.trim();
            students = students.filter(function (s) { return String(s.name).indexOf(q) >= 0; });
        }
        if (filter === 'paid') students = students.filter(isPaid);
        if (filter === 'unpaid') students = students.filter(function (s) { return !isPaid(s); });
        if (sortMode === 'alpha') {
            students = students.slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });
        }

        el.emptyNote.textContent = '';
        el.list.textContent = '';
        if (!students.length) {
            var note = document.createElement('p');
            note.className = 'empty';
            if (!g.students.length) note.textContent = 'لسه مفيش طلاب. ضيف أول طالب.';
            else if (filter === 'paid') note.textContent = 'مفيش حد دفع الشهر ده لسه.';
            else if (filter === 'unpaid') note.textContent = 'كل الطلاب دفعوا الشهر ده.';
            else note.textContent = 'مفيش طالب بالاسم ده.';
            el.emptyNote.appendChild(note);
        }

        students.forEach(function (s) {
            if (editing === s.id) { el.list.appendChild(studentEditor(g, s)); return; }
            var paid = isPaid(s);
            var debt = paid ? { count: 0, due: 0 } : arrearsFor(g, s);

            var row = document.createElement('div');
            row.className = 'row';

            var av = document.createElement('span');
            av.className = 'av';
            av.textContent = String(s.name || '؟').trim().charAt(0);

            var who = document.createElement('div');
            who.className = 'who';
            var nameBtn = document.createElement('button');
            nameBtn.type = 'button';
            nameBtn.className = 'nm';
            nameBtn.textContent = s.name;
            nameBtn.addEventListener('click', function () { editing = s.id; confirmDel = ''; render(); });
            var sub = document.createElement('span');
            sub.className = 'sub';
            if (paid) {
                var when = lastPayDate(s, month);
                sub.textContent = when ? 'دفع ' + niceDate(when) : 'مدفوع';
            } else if (debt.count >= 2) {
                sub.textContent = debt.count === 2 ? 'شهرين متأخر' : ar(debt.count) + ' شهور متأخر';
            } else if (debt.count === 1) {
                sub.textContent = 'شهر متأخر';
            } else if (windowOpen(month)) {
                sub.textContent = 'لسه بيتحصّل';
            } else {
                sub.textContent = 'شهر متأخر';
            }
            who.appendChild(nameBtn);
            who.appendChild(sub);
            var broNamesList = broNames(g.id, s.id);
            if (broNamesList.length) {
                var linkLine = document.createElement('span');
                linkLine.className = 'sub sibwho';
                linkLine.textContent = (broNamesList.length === 1 ? 'مع أخوه: ' : 'مع أخواته: ') + broNamesList.join('، ');
                who.appendChild(linkLine);
            }

            var pay = document.createElement('button');
            pay.type = 'button';
            if (paid) {
                pay.className = 'paybtn ok';
                pay.textContent = '✓ مدفوع';
            } else if (debt.count >= 2) {
                pay.className = 'paybtn late';
                pay.textContent = money(debt.due) + ' ج.م';
            } else if (debt.count === 1) {
                pay.className = 'paybtn warn';
                pay.textContent = money(debt.due) + ' ج.م';
            } else if (windowOpen(month)) {
                pay.className = 'paybtn due';
                pay.textContent = money(leftFor(s, month)) + ' ج.م';
            } else {
                pay.className = 'paybtn warn';
                pay.textContent = money(leftFor(s, month)) + ' ج.م';
            }
            pay.addEventListener('click', function () {
                if (paid) { askUnmark(g, s); return; }
                openPay(g, s);
            });

            row.appendChild(av);
            row.appendChild(who);
            row.appendChild(pay);
            el.list.appendChild(row);
        });

        el.addArea.textContent = '';
        if (!addOpen) {
            el.addArea.appendChild(button('+ ضيف طالب', '', function () { addOpen = true; render(); }));
        } else {
            el.addArea.appendChild(addBox(g));
        }

        el.groupForm.textContent = '';
        var nameField = field('اسم الجروب', g.name);
        var feeField = field('الاشتراك الشهري (ج.م)', g.fee, '', true);
        var actions = document.createElement('div');
        actions.className = 'actions';
        actions.appendChild(button('احفظ', 'primary', function () {
            var newName = nameField.input.value.trim();
            if (!newName) { toast('اكتب اسم الجروب'); return; }
            var newFee = parseAmount(feeField.input.value, g.fee);
            g.name = newName;
            g.fee = newFee;
            g.students.forEach(function (s) { s.amount = newFee; });
            persist();
            toast('تم حفظ الجروب');
        }));
        actions.appendChild(button('اقفل', '', function () { el.groupForm.textContent = ''; }));
        el.groupForm.appendChild(nameField.wrap);
        el.groupForm.appendChild(feeField.wrap);
        el.groupForm.appendChild(actions);

        var delActions = document.createElement('div');
        delActions.className = 'actions';
        if (confirmGroupDel === g.id) {
            delActions.appendChild(button('متأكد؟ امسح الجروب', 'danger', function () {
                db.groups = db.groups.filter(function (item) { return item.id !== g.id; });
                confirmGroupDel = '';
                view = 'home';
                save(KEY_VIEW, view);
                persist();
                toast('اتمسح الجروب');
            }));
        } else {
            delActions.appendChild(button('امسح الجروب', 'danger', function () { confirmGroupDel = g.id; render(); }));
        }
        el.groupForm.appendChild(delActions);
    }

    function openSibPicker() {
        if (!sibPickFor) return;
        el.sibSearch.value = '';
        renderSibList('');
        el.sibOverlay.hidden = false;
    }
    function renderSibList(q) {
        el.sibList.textContent = '';
        var term = String(q || '').trim();
        var any = false;
        db.groups.forEach(function (g2) {
            if (!sibPickFor) return;
            var items = g2.students.filter(function (st) {
                if (g2.id === sibPickFor.g && st.id === sibPickFor.s) return false;
                if (isLinked(sibPickFor.g, sibPickFor.s, g2.id, st.id)) return false;
                return !term || String(st.name).indexOf(term) >= 0;
            });
            if (!items.length) return;
            var head = document.createElement('div');
            head.className = 'sibgroup';
            head.textContent = g2.name;
            el.sibList.appendChild(head);
            items.forEach(function (st) {
                any = true;
                var b = document.createElement('button');
                b.type = 'button';
                b.className = 'mitem';
                var nm = document.createElement('span');
                nm.className = 'sibname';
                nm.textContent = st.name;
                b.appendChild(nm);
                var tag = document.createElement('span');
                tag.className = 'sibtag';
                tag.textContent = 'اشتراكه ' + money(st.amount) + ' ج.م';
                b.appendChild(tag);
                b.addEventListener('click', function () {
                    if (!sibPickFor) return;
                    linkPair(sibPickFor.g, sibPickFor.s, g2.id, st.id);
                    sibPickFor = null;
                    el.sibOverlay.hidden = true;
                    persist();
                    toast('اتربطوا');
                });
                el.sibList.appendChild(b);
            });
        });
        if (!any) {
            var none = document.createElement('p');
            none.className = 'empty';
            none.textContent = term ? 'مفيش طالب بالاسم ده.' : 'مفيش طلاب تانيين يتربطوا.';
            el.sibList.appendChild(none);
        }
    }

    function askUnmark(g, s) {
        var paidBros = brosOf(g.id, s.id).filter(function (b) {
            var bs = findStudent(b.g, b.s);
            return bs && paidIn(bs, month);
        });
        pendingUnmark = { groupId: g.id, studentId: s.id, month: month, sname: s.name, bros: paidBros };
        el.confirmText.className = 'line';
        el.confirmYes.hidden = false;
        el.confirmNo.hidden = false;
        if (paidBros.length) {
            var names = paidBros.map(function (b) {
                var bs = findStudent(b.g, b.s);
                var bg = groupById(b.g);
                return (bs ? bs.name : 'أخوه') + (bg ? ' (' + bg.name + ')' : '');
            }).join('، ');
            el.confirmText.textContent = s.name + ' متسجل في نفس الدفعة مع ' + names +
                '. لو ألغيت دفع ' + s.name + ' لوحده، هما هيفضلوا مسجلين دافع. تحب تلغي دفعهم كمان؟';
            el.confirmYes.textContent = 'الغِ الكل';
            el.confirmNo.textContent = 'الغِ ده بس';
            el.confirmThird.hidden = false;
        } else {
            el.confirmText.textContent = 'متأكد إنك عايز تلغي دفع ' + s.name + ' لشهر ' + monthLabel(month) + '؟';
            el.confirmYes.textContent = 'نعم';
            el.confirmNo.textContent = 'لا';
            el.confirmThird.hidden = true;
        }
        el.confirmOverlay.hidden = false;
    }
    function closeConfirm() {
        el.confirmOverlay.hidden = true;
        pendingUnmark = null;
    }

    function studentEditor(g, s) {
        var box = document.createElement('div');
        box.className = 'card';
        box.style.margin = '6px 0 12px';
        var nameField = field('اسم الطالب', s.name);
        var amountField = field('الاشتراك (ج.م)', s.amount, '', true);
        var actions = document.createElement('div');
        actions.className = 'actions';
        actions.appendChild(button('احفظ', 'primary', function () {
            var newName = nameField.input.value.trim();
            if (!newName) { toast('اكتب اسم الطالب'); return; }
            var newAmount = parseAmount(amountField.input.value, s.amount);
            g.students = g.students.map(function (item) {
                if (item.id !== s.id) return item;
                var kept = {};
                Object.keys(item).forEach(function (k) { kept[k] = item[k]; });
                kept.id = item.id;
                kept.name = newName;
                kept.amount = newAmount;
                kept.paid = item.paid || {};
                kept.payLog = item.payLog || [];
                return kept;
            });
            editing = '';
            persist();
            toast('تم الحفظ');
        }));
        actions.appendChild(button('اقفل', '', function () { editing = ''; confirmDel = ''; render(); }));
        box.appendChild(nameField.wrap);
        box.appendChild(amountField.wrap);
        box.appendChild(actions);

        var brosBox = document.createElement('div');
        var brosHead = document.createElement('span');
        brosHead.className = 'field-label';
        brosHead.textContent = 'أخواته — بيتسجلوا معاه تلقائي، كل واحد بمبلغه';
        brosBox.appendChild(brosHead);
        var broList = brosOf(g.id, s.id);
        if (!broList.length) {
            var none = document.createElement('p');
            none.className = 'sibnote';
            none.textContent = 'مفيش أخوات مربوطين.';
            brosBox.appendChild(none);
        }
        broList.forEach(function (b) {
            var bs = findStudent(b.g, b.s);
            var bg = groupById(b.g);
            var chipEl = document.createElement('span');
            chipEl.className = 'sibchip';
            var t = document.createElement('span');
            t.textContent = (bs ? bs.name : 'اتشال') + (bg ? ' — ' + bg.name : '');
            var x = document.createElement('button');
            x.type = 'button';
            x.className = 'sibx';
            x.textContent = '✕';
            x.addEventListener('click', function () {
                unlinkPair(g.id, s.id, b.g, b.s);
                persist();
                toast('اتفك الربط');
            });
            chipEl.appendChild(t);
            chipEl.appendChild(x);
            brosBox.appendChild(chipEl);
        });
        var broActions = document.createElement('div');
        broActions.className = 'actions';
        broActions.appendChild(button('+ اربط أخ', 'teal', function () {
            sibPickFor = { g: g.id, s: s.id };
            openSibPicker();
        }));
        brosBox.appendChild(broActions);
        box.appendChild(brosBox);

        var del = document.createElement('div');
        del.className = 'actions';
        if (confirmDel === s.id) {
            del.appendChild(button('متأكد؟ امسح', 'danger', function () {
                g.students = g.students.filter(function (item) { return item.id !== s.id; });
                editing = '';
                confirmDel = '';
                persist();
                toast('اتمسح الطالب');
            }));
        } else {
            del.appendChild(button('امسح الطالب', 'danger', function () { confirmDel = s.id; render(); }));
        }
        box.appendChild(del);
        return box;
    }

    function addStudents(g, items) {
        g.students = g.students.concat(items.map(function (item) {
            return { id: uid(), name: item.name, amount: item.amount, paid: {}, since: month };
        }));
    }
    function addBox(g) {
        var box = document.createElement('div');
        box.className = 'card';
        box.style.margin = '10px 0 4px';
        var nameField = field('اسم الطالب', '', 'مثال: أحمد محمود');
        var amountField = field('الاشتراك (ج.م)', g.fee, '', true);
        var actions = document.createElement('div');
        actions.className = 'actions';
        actions.appendChild(button('ضيف الطالب', 'primary', function () {
            var name = nameField.input.value.trim();
            if (!name) { toast('اكتب اسم الطالب'); return; }
            addStudents(g, [{ name: name, amount: parseAmount(amountField.input.value, g.fee) }]);
            addOpen = false;
            persist();
            toast('تم إضافة الطالب');
        }));
        actions.appendChild(button('اقفل', '', function () { addOpen = false; render(); }));
        box.appendChild(nameField.wrap);
        box.appendChild(amountField.wrap);
        box.appendChild(actions);

        var label = document.createElement('span');
        label.className = 'field-label';
        label.textContent = 'أو الصق كل الأسماء مرة واحدة، كل اسم في سطر';
        var bulk = document.createElement('textarea');
        bulk.className = 'field';
        bulk.placeholder = 'أحمد محمود\nسارة إبراهيم';
        var bulkActions = document.createElement('div');
        bulkActions.className = 'actions';
        bulkActions.appendChild(button('ضيف الأسماء', 'teal', function () {
            var names = bulk.value.split('\n').map(function (line) { return line.trim(); }).filter(Boolean);
            if (!names.length) { toast('الصق الأسماء الأول'); return; }
            addStudents(g, names.map(function (name) { return { name: name, amount: g.fee }; }));
            addOpen = false;
            persist();
            toast('تم إضافة ' + ar(names.length) + ' طالب');
        }));
        box.appendChild(label);
        box.appendChild(bulk);
        box.appendChild(bulkActions);
        return box;
    }

    /* ---------- pay ---------- */

    function findStudent(groupId2, studentId) {
        for (var i = 0; i < db.groups.length; i += 1) {
            if (db.groups[i].id !== groupId2) continue;
            for (var j = 0; j < db.groups[i].students.length; j += 1) {
                if (db.groups[i].students[j].id === studentId) return db.groups[i].students[j];
            }
        }
        return null;
    }

    function openPay(g, s) {
        pendingPay = { groupId: g.id, studentId: s.id };
        var got = payFor(s, month);
        var left = leftFor(s, month);
        var debt = arrearsFor(g, s);
        el.payTitle.textContent = 'دفع — ' + s.name;
        var bits = ['الاشتراك ' + money(s.amount) + ' ج.م في ' + monthLabel(month)];
        if (got > 0) bits.push('اتدفع ' + money(got) + ' ج.م');
        bits.push('فاضل ' + money(left) + ' ج.م');
        if (debt.count >= 2) bits.push('وعليه كمان ' + money(debt.due) + ' ج.م من ' + ar(debt.count) + ' شهور');
        el.payInfo.textContent = bits.join(' · ');
        el.payFull.textContent = 'دفع ' + monthLabel(month) + ' (' + money(left) + ' ج.م)';
        el.payFull.hidden = left <= 0;
        if (debt.count >= 2) {
            el.payAllRow.hidden = false;
            el.payAll.textContent = 'سدّد الكل (' + money(debt.due) + ' ج.م)';
        } else {
            el.payAllRow.hidden = true;
        }
        var payBros = brosOf(g.id, s.id);
        if (payBros.length) {
            el.sibOptWrap.hidden = false;
            el.sibOpt.checked = true;
            el.sibOptText.textContent = payBros.map(function (b) {
                var bs = findStudent(b.g, b.s);
                if (!bs) return 'أخوه اتشال';
                return bs.name + ' (' + money(bs.amount) + ' ج.م)';
            }).join('، ');
        } else {
            el.sibOptWrap.hidden = true;
            el.sibOpt.checked = true;
            el.sibOptText.textContent = '';
        }
        el.payInput.value = '';
        el.payOverlay.hidden = false;
    }
    function closePay() {
        pendingPay = null;
        el.payOverlay.hidden = true;
    }

    // Money goes to the oldest unpaid month first, so nothing typed is silently dropped.
    function applyPayment(g, s, amount, dateISO) {
        var left = Number(amount) || 0;
        var allocs = [];
        if (!(left > 0)) return { used: 0, allocs: allocs };
        var months = arrearsFor(g, s).months.slice().sort();
        if (!months.length) months = [month];
        var used = 0;
        months.forEach(function (k) {
            if (left <= 0) return;
            var need = leftFor(s, k);
            if (need <= 0) return;
            var take = Math.min(need, left);
            if (addPayment(s, k, take, dateISO)) {
                used += take; left -= take;
                allocs.push({ m: k, a: take, full: take >= need });
            }
        });
        return { used: used, allocs: allocs };
    }
    // نتيجة الدفع: بتتعرض له بالاسم والمبلغ، ومين اتخطى وليه
    function showResult(lines) {
        pendingUnmark = null;
        el.confirmText.className = 'line multi';
        el.confirmText.textContent = lines.join('\n');
        el.confirmYes.textContent = 'تمام';
        el.confirmYes.hidden = false;
        el.confirmNo.hidden = true;
        el.confirmThird.hidden = true;
        el.confirmOverlay.hidden = false;
    }

    function recordPay(amount, full, all) {
        var pending = pendingPay;
        if (!pending) return;
        var g = groupById(pending.groupId);
        var s = findStudent(pending.groupId, pending.studentId);
        if (!s || !g) { closePay(); return; }
        var value;
        if (all) value = arrearsFor(g, s).due;
        else if (full) value = leftFor(s, month);
        else value = amount;
        if (!(value > 0)) { toast('اكتب مبلغ أكبر من صفر'); return; }

        var wantBros = !el.sibOptWrap.hidden && el.sibOpt.checked;
        var date = todayISO();
        var res = applyPayment(g, s, value, date);
        if (!res.used) { toast('الشهر مدفوع بالكامل'); return; }
        closePay();

        // ١) الطالب اللي لمسه بيتحفظ على الموبايل الأول
        try { persist(); } catch (e) {}

        var allBros = brosOf(g.id, s.id);
        var bros = wantBros ? allBros : [];
        if (!bros.length) {
            toast('اتسجل ' + money(res.used) + ' ج.م لـ' + s.name +
                (allBros.length ? ' — أخواته ما اتسجلوش (شلت العلامة)' : ''));
            return;
        }

        // ٢) كل أخ بمبلغه هو، ومفيش حاجة بتتكتب فوق دفع موجود
        var lines = [s.name + ': ' + money(res.used) + ' ج.م — ' + monthsText(res.allocs)];
        bros.forEach(function (b) {
            var bs = findStudent(b.g, b.s);
            if (!bs) { lines.push('أخوه: مش موجود دلوقتي — ما اتسجلش'); return; }
            var done = [];
            var skipped = [];
            try {
                res.allocs.forEach(function (al) {
                    if (!al.full) { skipped.push(monthLabel(al.m) + ': الدفعة جزئية'); return; }
                    if (paidIn(bs, al.m)) { skipped.push(monthLabel(al.m) + ': مسجل دافع'); return; }
                    var need = leftFor(bs, al.m);
                    if (!(need > 0)) { skipped.push(monthLabel(al.m) + ': مسجل دافع'); return; }
                    var fee = Number(bs.amount) || 0;
                    var take = Math.min(fee, need);
                    if (take > 0 && addPayment(bs, al.m, take, date)) {
                        done.push(money(take) + ' ج.م — ' + monthLabel(al.m));
                    }
                });
                persist();
            } catch (err) {
                lines.push(bs.name + ': حصلت مشكلة وما اتحفظش — دفع ' + s.name + ' محفوظ');
                return;
            }
            if (done.length) lines.push(bs.name + ': ' + done.join(' + '));
            if (skipped.length) lines.push(bs.name + ': اتخطى — ' + skipped.join('، '));
            if (!done.length && !skipped.length) lines.push(bs.name + ': مفيش حاجة اتسجلت');
        });
        showResult(lines);
    }

    /* ---------- statement ---------- */

/*__STATEMENT__*/

    /* ---------- wiring ---------- */

    el.backBtn.addEventListener('click', goHome);
    el.prevMonth.addEventListener('click', function () { stepMonth(-1); });
    el.nextMonth.addEventListener('click', function () { stepMonth(1); });
    el.monthPill.addEventListener('click', openMonthSheet);
    el.groupMonthPill.addEventListener('click', openMonthSheet);
    el.accMonthPill.addEventListener('click', openMonthSheet);
    el.repMonthPill.addEventListener('click', openMonthSheet);
    el.monthSheet.addEventListener('click', function (event) { if (event.target === el.monthSheet) el.monthSheet.hidden = true; });
    el.newGroupBtn.addEventListener('click', function () { newGroupOpen = true; render(); });

    el.tabbar.addEventListener('click', function (event) {
        var btn = event.target.closest ? event.target.closest('button[data-tab]') : null;
        if (!btn) return;
        setTab(btn.getAttribute('data-tab'));
    });

    el.confirmYes.addEventListener('click', function () {
        var pending = pendingUnmark;
        closeConfirm();
        if (!pending) return;
        var st = findStudent(pending.groupId, pending.studentId);
        if (st) clearPayment(st, pending.month);
        var n = 0;
        (pending.bros || []).forEach(function (b) {
            var bs = findStudent(b.g, b.s);
            if (bs) { clearPayment(bs, pending.month); n += 1; }
        });
        persist();
        toast(n ? 'اتلغى دفع ' + ar(n + 1) + ' طلاب' : 'اتلغت علامة الدفع');
    });
    el.confirmNo.addEventListener('click', function () {
        var pending = pendingUnmark;
        closeConfirm();
        if (!pending) return;
        var st = findStudent(pending.groupId, pending.studentId);
        if (st) clearPayment(st, pending.month);
        persist();
        toast((pending.bros && pending.bros.length) ? 'اتلغى دفع ' + pending.sname + ' بس' : 'اتلغت علامة الدفع');
    });
    el.confirmOverlay.addEventListener('click', function (event) {
        if (event.target === el.confirmOverlay) closeConfirm();
    });
    el.confirmThird.addEventListener('click', closeConfirm);
    el.sibSearch.addEventListener('input', function () { renderSibList(el.sibSearch.value); });
    el.sibOverlay.addEventListener('click', function (event) {
        if (event.target === el.sibOverlay) { sibPickFor = null; el.sibOverlay.hidden = true; }
    });

    document.getElementById('payFull').addEventListener('click', function () { recordPay(0, true, false); });
    el.payAll.addEventListener('click', function () { recordPay(0, false, true); });
    document.getElementById('paySave').addEventListener('click', function () {
        recordPay(parseAmount(el.payInput.value, 0), false, false);
    });
    document.getElementById('payCancel').addEventListener('click', closePay);
    el.payOverlay.addEventListener('click', function (event) {
        if (event.target === el.payOverlay) closePay();
    });

    document.getElementById('statementAllBtn').addEventListener('click', function () {
        printStatement({ kind: 'all', month: month });
    });

    el.searchInput.addEventListener('input', function () {
        search = el.searchInput.value;
        render();
        try { el.searchInput.focus(); } catch (e) {}
    });

    document.getElementById('copyBtn').addEventListener('click', function () {
        el.exportText.value = JSON.stringify(db);
        el.exportText.select();
        var done = false;
        try { done = document.execCommand('copy'); } catch (e) { done = false; }
        toast(done ? 'اتنسخ' : 'حدد النص وانسخه بإيدك');
    });
    document.getElementById('restoreBtn').addEventListener('click', function () {
        window.__importData(el.importText.value);
        el.importText.value = '';
    });
    document.getElementById('fileExportBtn').addEventListener('click', function () {
        var text = JSON.stringify(db, null, 2);
        var stamp = new Date().toISOString().slice(0, 10);
        var name = 'student-fees-backup-' + stamp + '.json';
        if (bridge && bridge.exportFile) {
            try { bridge.exportFile(name, text); return; } catch (e) {}
        }
        try {
            var blob = new Blob([text], { type: 'application/json' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            a.download = name;
            document.body.appendChild(a);
            a.click();
            setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 2000);
            toast('تم تجهيز الملف');
        } catch (e) {
            el.exportText.value = text;
            toast('انسخ النص من فوق');
        }
    });
    document.getElementById('fileImportBtn').addEventListener('click', function () {
        if (bridge && bridge.importFile) {
            try { bridge.importFile(); return; } catch (e) {}
        }
        document.getElementById('fileInput').click();
    });
    document.getElementById('fileInput').addEventListener('change', function () {
        var file = this.files && this.files[0];
        var input = this;
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () { window.__importData(String(reader.result || '')); input.value = ''; };
        reader.readAsText(file);
    });

    function openMonthSheet() {
        el.monthList.textContent = '';
        var keys = [];
        var k = month;
        for (var i = 0; i < 6; i += 1) { keys.push(k); k = prevKey(k); }
        keys.forEach(function (key) {
            var item = document.createElement('button');
            item.type = 'button';
            item.className = 'mitem' + (key === month ? ' on' : '');
            var label = document.createElement('span');
            label.textContent = monthFull(key);
            item.appendChild(label);
            if (key === month) {
                var tick = document.createElement('span');
                tick.className = 'tick';
                tick.textContent = '✓';
                item.appendChild(tick);
            }
            item.addEventListener('click', function () {
                el.monthSheet.hidden = true;
                if (MONTH_LIST.indexOf(key) < 0) { month = key; save(KEY_MONTH, month); render(); return; }
                setMonth(key);
            });
            el.monthList.appendChild(item);
        });
        el.monthSheet.hidden = false;
    }

    if (!storageOk) el.warnCard.hidden = false;
    render();
})();
