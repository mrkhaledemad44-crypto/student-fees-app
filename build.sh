#!/bin/bash
# بناء APK لتطبيق «مصاريف الطلاب» من المصدر.
#
# المتطلبات: JDK 17 + أدوات أندرويد (aapt2/d8/zipalign/apksigner) + مفتاح التوقيع.
#   bash setup-toolchain.sh                 # ينزّل JDK والأدوات إلى ~/apk (مرة واحدة)
#   export KSPASS='...'                     # كلمة سر المفتاح (من الـvault)
#   export KS="$HOME/keystore/fees2.keystore"   # مسار المفتاح
#   bash build.sh
#
# الناتج: fees2-app.apk في جذر المشروع.
set -e
cd "$(dirname "$0")"
ROOT="$PWD"

BT="${BT:-$HOME/apk/android-14}"
JAVA_HOME="${JAVA_HOME:-$HOME/apk/jdk-17.0.21.1+2}"
export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"
ANDROID_JAR="${ANDROID_JAR:-$HOME/apk/android-35/android.jar}"
KS="${KS:-$ROOT/keystore/fees2.keystore}"

APP="$ROOT/app"
OUT="$ROOT/out"
: "${KSPASS:?لازم تحدد كلمة سر المفتاح: export KSPASS=...}"
[ -f "$KS" ] || { echo "مفيش مفتاح في: $KS"; exit 1; }

rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex"

echo "== 1/6 أيقونات =="
python3 "$ROOT/make-icons.py"

echo "== 2/6 aapt2 =="
"$BT/aapt2" compile --dir "$APP/res" -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/base.apk" -I "$ANDROID_JAR" --manifest "$APP/AndroidManifest.xml" \
    -R "$OUT/res.zip" --java "$OUT/gen" --auto-add-overlay

echo "== 3/6 javac =="
javac -encoding UTF-8 -source 8 -target 8 -nowarn -classpath "$ANDROID_JAR" -d "$OUT/classes" \
    "$APP/src/com/mrkhaled/fees2/MainActivity.java" $(find "$OUT/gen" -name '*.java')

echo "== 4/6 d8 =="
"$BT/d8" --lib "$ANDROID_JAR" --min-api 21 --output "$OUT/dex" $(find "$OUT/classes" -name '*.class')

echo "== 5/6 تجميع الحزمة =="
cp "$OUT/dex/classes.dex" "$OUT/classes.dex"
mkdir -p "$OUT/stage" && cd "$OUT/stage"
cp "$OUT/base.apk" app.apk
cp "$OUT/classes.dex" classes.dex
zip -q -u app.apk classes.dex
mkdir -p assets
cp "$APP/assets/index.html" assets/index.html
zip -q -r -u app.apk assets

echo "== 6/6 محاذاة + توقيع =="
"$BT/zipalign" -f -p 4 app.apk aligned.apk
"$BT/apksigner" sign --ks "$KS" --ks-pass "pass:$KSPASS" --key-pass "pass:$KSPASS" \
    --out "$ROOT/fees2-app.apk" aligned.apk

echo "== تحقّق =="
"$BT/apksigner" verify --print-certs "$ROOT/fees2-app.apk" | head -4
"$BT/aapt2" dump badging "$ROOT/fees2-app.apk" | head -4
ls -la "$ROOT/fees2-app.apk"
