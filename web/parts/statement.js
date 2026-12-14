    function statementHtml(scope) {
        var m = scope.month;
        var title = scope.kind === 'group' ? scope.group.name : 'كل الجروبات';
        var rows = '';
        var expectedAll = 0;
        var collectedAll = 0;
        var groups = scope.kind === 'group' ? [scope.group] : db.groups;
        groups.forEach(function (g) {
            var gExpected = 0;
            var gCollected = 0;
            if (scope.kind === 'all') {
                rows += '<tr class="gname"><td colspan="5">' + escapeHtml(g.name) + '</td></tr>';
            }
            g.students.forEach(function (st) {
                var got = payFor(st, m);
                var left = leftFor(st, m);
                gExpected += Number(st.amount) || 0;
                gCollected += got;
                var when = lastPayDate(st, m);
                rows += '<tr><td>' + escapeHtml(st.name) + '</td><td>' + money(st.amount) + '</td><td>' + money(got) + '</td><td>' + money(left) + '</td><td>' + (when ? escapeHtml(niceDate(when)) : '—') + '</td></tr>';
            });
            if (scope.kind === 'all') {
                rows += '<tr class="gsum"><td>إجمالي ' + escapeHtml(g.name) + '</td><td>' + money(gExpected) + '</td><td>' + money(gCollected) + '</td><td>' + money(gExpected - gCollected) + '</td><td></td></tr>';
            }
            expectedAll += gExpected;
            collectedAll += gCollected;
        });

        var today = todayISO();
        return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">'
            + '<style>'
            + 'body{font-family:"Segoe UI",Tahoma,Arial,sans-serif;color:#251f21;padding:16px;margin:0}'
            + 'h1{font-size:20px;margin:0 0 4px}'
            + '.sub{font-size:12.5px;color:#585254;margin:0 0 14px}'
            + 'table{width:100%;border-collapse:collapse;font-size:12.5px}'
            + 'th,td{border-bottom:1px solid #eae9ea;padding:7px 6px;text-align:right}'
            + 'th{background:#f4efec;font-weight:600}'
            + 'tr.gname td{background:#f4efec;font-weight:700;font-size:13px}'
            + 'tr.gsum td{font-weight:700}'
            + '.tot{margin-top:14px;font-size:13.5px;font-weight:700}'
            + '</style></head><body>'
            + '<h1>بيان مصاريف الطلاب</h1>'
            + '<p class="sub">' + escapeHtml(title) + ' · شهر ' + monthLabel(m) + ' · اتعمل في ' + escapeHtml(niceDate(today)) + '</p>'
            + '<table><thead><tr><th>الطالب</th><th>الاشتراك</th><th>اتدفع</th><th>الباقي</th><th>تاريخ الدفع</th></tr></thead><tbody>'
            + rows
            + '</tbody></table>'
            + '<p class="tot">المطلوب ' + money(expectedAll) + ' ج.م · اتحصل ' + money(collectedAll) + ' ج.م · الباقي ' + money(expectedAll - collectedAll) + ' ج.م</p>'
            + '</body></html>';
    }

    function escapeHtml(text) {
        return String(text === undefined || text === null ? '' : text)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function printStatement(scope) {
        var html = statementHtml(scope);
        if (bridge && bridge.printHtml) {
            try { bridge.printHtml(html, 'بيان مصاريف الطلاب'); return; } catch (e) {}
        }
        var win = null;
        try { win = window.open('', '_blank'); } catch (e) { win = null; }
        if (win && win.document) {
            win.document.open();
            win.document.write(html);
            win.document.close();
            setTimeout(function () { try { win.focus(); win.print(); } catch (e) {} }, 400);
            return;
        }
        toast('مش قادر يفتح شاشة الطباعة');
    }

