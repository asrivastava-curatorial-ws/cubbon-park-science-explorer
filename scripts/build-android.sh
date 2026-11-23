#!/usr/bin/env bash
# Builds the Android APK on Linux, start to finish.
#
#   bash scripts/build-android.sh            debug APK (installable for testing)
#   bash scripts/build-android.sh release    release APK/AAB (needs a signing key, see docs/BUILD.md)
#
# Needs: Node 22+, JDK 21, wget, unzip. Installs the Android SDK parts it needs
# into $ANDROID_HOME (default ~/Android/Sdk) if they are not already there.
set -euo pipefail

cd "$(dirname "$0")/.."
MODE="${1:-debug}"

export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
PLATFORM="android-36"
BUILD_TOOLS="36.0.0"
# Any newer "Command line tools only" zip from https://developer.android.com/studio works too.
CMDLINE_ZIP_URL="https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip"

need() { command -v "$1" >/dev/null 2>&1 || { echo "Missing: $1. $2" >&2; exit 1; }; }
need node "Install Node 22 or newer."
need java "Install JDK 21: 'sudo apt install openjdk-21-jdk', or with SDKMAN pick a 21.x identifier from 'sdk list java'."
need wget "sudo apt install wget"
need unzip "sudo apt install unzip"

JAVA_MAJOR="$(java -version 2>&1 | sed -n 's/.*version "\([0-9]*\).*/\1/p' | head -1)"
# Capacitor 8 compiles for Java 21, and the Gradle 8.14 wrapper in android/ runs on JDK 21 to 24.
if [ "${JAVA_MAJOR:-0}" -lt 21 ] || [ "${JAVA_MAJOR:-0}" -gt 24 ]; then
  echo "JDK 21 is required (found ${JAVA_MAJOR:-none}). JDK 22 to 24 also work; older and newer ones do not." >&2
  echo "Ubuntu: sudo apt install openjdk-21-jdk    SDKMAN: sdk list java, then sdk install java <a 21.x identifier>" >&2
  exit 1
fi

SDKMANAGER="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
if [ ! -x "$SDKMANAGER" ]; then
  echo "==> Installing Android command-line tools into $ANDROID_HOME"
  mkdir -p "$ANDROID_HOME/cmdline-tools"
  TMP="$(mktemp -d)"
  wget -q --show-progress -O "$TMP/cmdline-tools.zip" "$CMDLINE_ZIP_URL"
  unzip -q "$TMP/cmdline-tools.zip" -d "$TMP"
  rm -rf "$ANDROID_HOME/cmdline-tools/latest"
  mv "$TMP/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
  rm -rf "$TMP"
fi

if [ ! -d "$ANDROID_HOME/platforms/$PLATFORM" ] || [ ! -d "$ANDROID_HOME/build-tools/$BUILD_TOOLS" ]; then
  echo "==> Installing SDK platform and build tools"
  yes | "$SDKMANAGER" --licenses >/dev/null || true
  "$SDKMANAGER" "platform-tools" "platforms;$PLATFORM" "build-tools;$BUILD_TOOLS"
fi

echo "==> Building the web app"
[ -d node_modules ] || npm ci
npm run build

echo "==> Copying it into the Android project"
npx cap sync android

echo "==> Compiling"
cd android
echo "sdk.dir=$ANDROID_HOME" > local.properties
VERSION="$(node -p "require('../package.json').version")"
OUT="../dist-native"
mkdir -p "$OUT"
if [ "$MODE" = "release" ]; then
  ./gradlew --no-daemon assembleRelease bundleRelease
  cp app/build/outputs/apk/release/*.apk "$OUT/" 2>/dev/null || true
  cp app/build/outputs/bundle/release/*.aab "$OUT/" 2>/dev/null || true
else
  ./gradlew --no-daemon assembleDebug
  cp app/build/outputs/apk/debug/app-debug.apk "$OUT/cubbon-science-$VERSION-debug.apk"
fi
cd ..
echo
echo "Done. Output:"
ls -lh dist-native/
echo
echo "Install on a connected phone:  adb install -r dist-native/cubbon-science-$VERSION-debug.apk"
