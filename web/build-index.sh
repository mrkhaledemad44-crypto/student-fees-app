#!/bin/bash
# يجمّع أجزاء web/ في app/assets/index.html
# الاستخدام: bash web/build-index.sh   (من أي مكان)
set -e
cd "$(dirname "$0")/.."
python3 - <<'PY'
head = open('web/head.html', encoding='utf-8').read()
app  = open('web/app.js', encoding='utf-8').read()
stmt = open('web/parts/statement.js', encoding='utf-8').read()
lock = open('web/parts/lock.js', encoding='utf-8').read()
app = app.replace('/*__STATEMENT__*/', stmt.rstrip())
out = head.replace('</body>\n</html>', '<script>\n' + app + '\n</script>\n<script>\n' + lock + '\n</script>\n</body>\n</html>')
open('app/assets/index.html', 'w', encoding='utf-8').write(out)
print('assembled', len(out.encode()), 'bytes -> app/assets/index.html')
PY
