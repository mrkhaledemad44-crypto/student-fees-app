
(function () {
    'use strict';
    var LOCK_KEY = 'fees.lock.v1';
    var bridge = window.AndroidData || null;

    var screen = document.getElementById('lockScreen');
    var titleEl = document.getElementById('lockTitle');
    var hintEl = document.getElementById('lockHint');
    var dotsEl = document.getElementById('lockDots');
    var keypadEl = document.getElementById('keypad');
    var bioBtn = document.getElementById('bioBtn');
    var cancelBtn = document.getElementById('lockCancel');
    var bioWrap = document.getElementById('bioWrap');
    var bioToggleBtn = document.getElementById('bioToggleBtn');

    var record = null;
    var mode = 'unlock';
    var step = 0;
    var entry = '';
    var pendingPin = '';
    var locked = false;

    var K = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    function sha256(text) {
        var bytes = [];
        for (var i = 0; i < text.length; i += 1) {
            var c = text.charCodeAt(i);
            if (c < 128) bytes.push(c);
            else if (c < 2048) { bytes.push(192 | (c >> 6), 128 | (c & 63)); }
            else { bytes.push(224 | (c >> 12), 128 | ((c >> 6) & 63), 128 | (c & 63)); }
        }
        var bitLen = bytes.length * 8;
        bytes.push(0x80);
        while (bytes.length % 64 !== 56) bytes.push(0);
        for (var b = 7; b >= 0; b -= 1) bytes.push((bitLen / Math.pow(2, b * 8)) & 0xff);

        var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
        for (var chunk = 0; chunk < bytes.length; chunk += 64) {
            var w = new Array(64);
            for (var t = 0; t < 16; t += 1) {
                w[t] = (bytes[chunk + t * 4] << 24) | (bytes[chunk + t * 4 + 1] << 16) | (bytes[chunk + t * 4 + 2] << 8) | bytes[chunk + t * 4 + 3];
            }
            for (var t2 = 16; t2 < 64; t2 += 1) {
                var s0 = (w[t2 - 15] >>> 7 | w[t2 - 15] << 25) ^ (w[t2 - 15] >>> 18 | w[t2 - 15] << 14) ^ (w[t2 - 15] >>> 3);
                var s1 = (w[t2 - 2] >>> 17 | w[t2 - 2] << 15) ^ (w[t2 - 2] >>> 19 | w[t2 - 2] << 13) ^ (w[t2 - 2] >>> 10);
                w[t2] = (w[t2 - 16] + s0 + w[t2 - 7] + s1) | 0;
            }
            var a = h[0], bb = h[1], cc = h[2], dd = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
            for (var t3 = 0; t3 < 64; t3 += 1) {
                var S1 = (e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7);
                var ch = (e & f) ^ (~e & g);
                var temp1 = (hh + S1 + ch + K[t3] + w[t3]) | 0;
                var S0 = (a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10);
                var maj = (a & bb) ^ (a & cc) ^ (bb & cc);
                var temp2 = (S0 + maj) | 0;
                hh = g; g = f; f = e; e = (dd + temp1) | 0;
                dd = cc; cc = bb; bb = a; a = (temp1 + temp2) | 0;
            }
            h[0] = (h[0] + a) | 0; h[1] = (h[1] + bb) | 0; h[2] = (h[2] + cc) | 0; h[3] = (h[3] + dd) | 0;
            h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
        }
        var out = '';
        for (var x = 0; x < 8; x += 1) out += ('00000000' + (h[x] >>> 0).toString(16)).slice(-8);
        return out;
    }
    function hashPin(pin, salt) {
        var value = salt + '|' + pin;
        for (var i = 0; i < 2000; i += 1) value = sha256(value);
        return value;
    }
    function newSalt() {
        var out = '';
        for (var i = 0; i < 16; i += 1) out += Math.floor(Math.random() * 16).toString(16);
        return out;
    }

    function readLock() {
        try {
            var raw = localStorage.getItem(LOCK_KEY);
            if (raw) return JSON.parse(raw);
        } catch (e) {}
        return null;
    }
    function writeLock(next) {
        record = next;
        try { localStorage.setItem(LOCK_KEY, JSON.stringify(next)); } catch (e) {}
        if (bridge && bridge.saveLock) { try { bridge.saveLock(JSON.stringify(next)); } catch (e) {} }
        refreshBioButton();
    }
    function restoreLockFromDisk() {
        if (!bridge || !bridge.loadLock) return null;
        try {
            var raw = bridge.loadLock();
            if (!raw) return null;
            var parsed = JSON.parse(raw);
            if (parsed && parsed.hash && parsed.salt) {
                try { localStorage.setItem(LOCK_KEY, raw); } catch (e) {}
                return parsed;
            }
        } catch (e) {}
        return null;
    }

    function biometricWorks() {
        if (!bridge || !bridge.biometricAvailable || !bridge.requestBiometric) return false;
        try { return Boolean(bridge.biometricAvailable()); } catch (e) { return false; }
    }
    function refreshBioButton() {
        var can = biometricWorks();
        bioWrap.hidden = !can;
        bioToggleBtn.textContent = record && record.bio ? 'افتح ببصمة الإصبع ✓' : 'افتح ببصمة الإصبع';
        bioBtn.hidden = !(can && record && record.bio);
    }

    function drawDots() {
        dotsEl.textContent = '';
        var total = Math.max(6, entry.length);
        for (var i = 0; i < total; i += 1) {
            var dot = document.createElement('i');
            if (i < entry.length) dot.className = 'on';
            dotsEl.appendChild(dot);
        }
    }

    function key(label, kind, onClick) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = kind || '';
        b.textContent = label;
        b.addEventListener('click', onClick);
        return b;
    }

    function buildKeypad() {
        keypadEl.textContent = '';
        ['1', '2', '3', '4', '5', '6', '7', '8', '9'].forEach(function (digit) {
            keypadEl.appendChild(key(digit, '', function () { addDigit(digit); }));
        });
        keypadEl.appendChild(key('مسح', 'small', function () { entry = entry.slice(0, -1); drawDots(); }));
        keypadEl.appendChild(key('0', '', function () { addDigit('0'); }));
        keypadEl.appendChild(key('✓', 'primary', submit));
    }

    function addDigit(digit) {
        if (entry.length >= 6) return;
        entry += digit;
        drawDots();
        hintEl.textContent = '';
    }

    function titles() {
        if (mode === 'setup') {
            titleEl.textContent = step === 0 ? 'اعمل رقم سري' : 'أعد الرقم السري';
            return;
        }
        if (mode === 'change') {
            titleEl.textContent = step === 0 ? 'ادخل الرقم السري الحالي' : (step === 1 ? 'الرقم السري الجديد' : 'أعد الرقم الجديد');
            return;
        }
        titleEl.textContent = 'ادخل الرقم السري';
    }

    function submit() {
        if (entry.length < 4) { hintEl.textContent = 'الرقم 4 أرقام على الأقل'; return; }

        if (mode === 'setup') {
            if (step === 0) {
                pendingPin = entry;
                entry = '';
                step = 1;
                titles();
                drawDots();
                hintEl.textContent = '';
                return;
            }
            if (entry !== pendingPin) {
                hintEl.textContent = 'الرقمين مش زي بعض، جرب تاني';
                entry = '';
                step = 0;
                pendingPin = '';
                titles();
                drawDots();
                return;
            }
            var salt = newSalt();
            writeLock({ v: 1, salt: salt, hash: hashPin(entry, salt), bio: false });
            finish();
            if (window.__toast) window.__toast('تم تفعيل القفل');
            return;
        }

        if (mode === 'unlock') {
            if (record && hashPin(entry, record.salt) === record.hash) {
                finish();
            } else {
                entry = '';
                drawDots();
                hintEl.textContent = 'الرقم غلط، جرب تاني';
            }
            return;
        }

        if (mode === 'change') {
            if (step === 0) {
                if (!record || hashPin(entry, record.salt) !== record.hash) {
                    entry = '';
                    drawDots();
                    hintEl.textContent = 'الرقم الحالي غلط';
                    return;
                }
                entry = '';
                step = 1;
                titles();
                drawDots();
                hintEl.textContent = '';
                return;
            }
            if (step === 1) {
                pendingPin = entry;
                entry = '';
                step = 2;
                titles();
                drawDots();
                return;
            }
            if (entry !== pendingPin) {
                hintEl.textContent = 'الرقمين مش زي بعض، جرب تاني';
                entry = '';
                step = 1;
                pendingPin = '';
                titles();
                drawDots();
                return;
            }
            var salt2 = newSalt();
            writeLock({ v: 1, salt: salt2, hash: hashPin(entry, salt2), bio: Boolean(record && record.bio) });
            finish();
            if (window.__toast) window.__toast('تم تغيير الرقم السري');
            return;
        }
    }

    function openLock(nextMode) {
        mode = nextMode;
        step = 0;
        entry = '';
        pendingPin = '';
        locked = true;
        hintEl.textContent = '';
        cancelBtn.hidden = nextMode !== 'change';
        bioBtn.hidden = true;
        titles();
        drawDots();
        screen.hidden = false;
        refreshBioButton();
        if (nextMode === 'unlock' && record && record.bio && biometricWorks()) {
            setTimeout(function () {
                try { bridge.requestBiometric(); } catch (e) {}
            }, 350);
        }
    }

    function finish() {
        locked = false;
        entry = '';
        pendingPin = '';
        screen.hidden = true;
        hintEl.textContent = '';
        if (window.__unlocked) window.__unlocked();
    }

    window.__bioResult = function (ok) {
        if (!locked) return;
        if (ok) { finish(); return; }
        hintEl.textContent = 'البصمة ما اشتغلتش، استخدم الرقم السري';
        refreshBioButton();
    };

    bioBtn.addEventListener('click', function () {
        try { bridge.requestBiometric(); } catch (e) {}
    });
    cancelBtn.addEventListener('click', function () {
        if (mode === 'change') { screen.hidden = true; locked = false; }
    });
    document.getElementById('changePinBtn').addEventListener('click', function () {
        if (!record) { openLock('setup'); return; }
        openLock('change');
    });
    bioToggleBtn.addEventListener('click', function () {
        if (!record) return;
        writeLock({ v: record.v || 1, salt: record.salt, hash: record.hash, bio: !record.bio });
        if (!record.bio) {
            try { bridge.requestBiometric(); } catch (e) {}
        }
        if (window.__toast) window.__toast(record.bio ? 'البصمة اتفعلت' : 'البصمة اتلغت');
    });

    buildKeypad();

    record = readLock();
    if (!record) record = restoreLockFromDisk();
    refreshBioButton();
    if (record) openLock('unlock'); else openLock('setup');
})();
