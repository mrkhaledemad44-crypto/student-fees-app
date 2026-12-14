#!/bin/bash
set -e
APK="$HOME/apk"
mkdir -p "$APK"
cd /tmp && rm -rf apk-toolchain && mkdir apk-toolchain && cd apk-toolchain
if [ ! -x "$APK/jdk-17.0.21.1+2/bin/javac" ]; then
    echo "== JDK 17 =="
    curl -sSL -o jdk17.tar.gz 'https://api.adoptium.net/v3/binary/latest/17/ga/linux/x64/jdk/hotspot/normal/eclipse'
    mkdir -p jdkx && tar -xzf jdk17.tar.gz -C jdkx
    rm -rf "$APK/jdk-17.0.21.1+2"
    mv "$(ls -d jdkx/*/ | head -1)" "$APK/jdk-17.0.21.1+2"
fi
if [ ! -x "$APK/android-14/aapt2" ]; then
    echo "== build-tools r35 =="
    curl -sSL -o bt.zip https://dl.google.com/android/repository/build-tools_r35_linux.zip
    rm -rf btx && mkdir btx && unzip -q bt.zip -d btx
    rm -rf "$APK/android-14"
    mv "$(ls -d btx/*/ | head -1)" "$APK/android-14"
    chmod +x "$APK/android-14/"* 2>/dev/null || true
fi
if [ ! -f "$APK/android-35/android.jar" ]; then
    echo "== platform-35 =="
    curl -sSL -o plat.zip https://dl.google.com/android/repository/platform-35_r02.zip
    rm -rf platx && mkdir platx && unzip -q plat.zip -d platx
    rm -rf "$APK/android-35"
    mv "$(ls -d platx/*/ | head -1)" "$APK/android-35"
fi
echo toolchain ready
