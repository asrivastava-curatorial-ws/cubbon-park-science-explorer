# Building and releasing

The app is a web app (`dist/`) wrapped by [Capacitor](https://capacitorjs.com) 8
for Android and iOS. The same `dist/` is also an installable PWA.

```
npm run build        ->  dist/                 web app + service worker
npx cap sync         ->  android/, ios/        copies dist/ and plugin config into the native projects
gradlew / Xcode      ->  .apk / .aab / .ipa
```

Toolchain: Node 22+, JDK 21, Android SDK platform 36 and build-tools 36.0.0
(Android Gradle Plugin 8.13, Gradle 8.14.3), Xcode for iOS. Minimum OS
versions are Android 7.0 (API 24) and iOS 15.

## Android

### One command

```bash
bash scripts/build-android.sh
```

The script checks for Node, JDK 21, `wget` and `unzip`; downloads the Android
command-line tools into `$ANDROID_HOME` (default `~/Android/Sdk`) if they are
missing; installs the platform and build tools; builds the web app; syncs;
and compiles. The APK lands in `dist-native/cubbon-science-<version>-debug.apk`.

Install it on a phone with USB debugging on:

```bash
adb install -r dist-native/cubbon-science-0.1.0-debug.apk
```

or copy the file to the phone and open it (allow "install unknown apps" once).

### By hand

```bash
# JDK 21. Either from Ubuntu's own packages:
sudo apt install openjdk-21-jdk
# or through SDKMAN, using the newest 21.x identifier it lists:
sdk list java | grep -E '21\.[0-9.]+-tem'
sdk install java <that identifier>

# Android command-line tools
export ANDROID_HOME="$HOME/Android/Sdk"
mkdir -p "$ANDROID_HOME/cmdline-tools"
wget -O /tmp/cmdline-tools.zip https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
unzip -q /tmp/cmdline-tools.zip -d /tmp && mv /tmp/cmdline-tools "$ANDROID_HOME/cmdline-tools/latest"
yes | "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --licenses
"$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" "platform-tools" "platforms;android-36" "build-tools;36.0.0"

# build
npm ci && npm run build && npx cap sync android
cd android && ./gradlew assembleDebug
```

Hosts the build downloads from: `dl.google.com` (SDK and Google Maven),
`repo.maven.apache.org` (Maven Central), `plugins.gradle.org`,
`services.gradle.org` (Gradle itself, first run only) and `registry.npmjs.org`.

### A signed release build

A debug APK is fine for testing and for a study. For Google Play or wider
distribution you need your own signing key. Create it once and keep it safe:
losing it means you can never update the published app.

```bash
keytool -genkeypair -v -keystore ~/keys/cubbon-science.jks -alias cubbonscience \
        -keyalg RSA -keysize 4096 -validity 10000
```

Add the key to the Gradle build without committing secrets:

```bash
cat >> ~/.gradle/gradle.properties <<'EOF'
CUBBON_KEYSTORE=/home/you/keys/cubbon-science.jks
CUBBON_KEYSTORE_PASSWORD=...
CUBBON_KEY_ALIAS=cubbonscience
CUBBON_KEY_PASSWORD=...
EOF
```

Then, in `android/app/build.gradle`, inside `android { ... }`:

```gradle
signingConfigs {
    release {
        if (project.hasProperty('CUBBON_KEYSTORE')) {
            storeFile file(CUBBON_KEYSTORE)
            storePassword CUBBON_KEYSTORE_PASSWORD
            keyAlias CUBBON_KEY_ALIAS
            keyPassword CUBBON_KEY_PASSWORD
        }
    }
}
```

and add `signingConfig signingConfigs.release` inside `buildTypes { release { ... } }`.
Build with `bash scripts/build-android.sh release`. The `.aab` in
`dist-native/` is what Google Play accepts.

Bump `versionCode` (an integer, +1 for every upload) and `versionName` in
`android/app/build.gradle`, and `version` in `package.json`, for each release.

### What the Android app asks for

| Permission | Why | When |
| --- | --- | --- |
| Location (fine and coarse) | Your dot on the map; optional place on a journal entry | Only when you tap "Show where I am" or "Add where I am" |
| Internet | Required by the WebView. The app makes no network requests | Never used |
| Network state | Added by the location library to check connectivity; granted automatically, no prompt | |
| Camera | Not requested. "Take a photo" opens the phone's own camera app | |

No hardware is required: location and camera are declared optional, so the
app installs on tablets and phones without GPS or a camera.

App data is excluded from cloud backup and device transfer
(`allowBackup="false"`, `data_extraction_rules.xml`), so the promise "nothing
leaves your phone unless you share it" holds on Android too.

## iOS

An iOS binary can only be compiled on macOS with Xcode. The project uses Swift
Package Manager, so there is no CocoaPods step.

```bash
npm ci && npm run build && npx cap sync ios
npx cap open ios          # opens ios/App/App.xcodeproj in Xcode
```

In Xcode: select the *App* target, then *Signing & Capabilities*, and choose
your team.

- **Free Apple ID:** runs on your own iPhone; the install expires after 7 days.
- **Apple Developer Program:** archive (*Product > Archive*) and distribute
  through TestFlight or the App Store.
- **No Mac:** the GitHub Actions workflow compiles an unsigned simulator build
  on a macOS runner, which proves the project builds. For visitors with
  iPhones, use the PWA below; it needs no App Store and no signing.

`Info.plist` already carries the permission texts for location, camera and
photo library, and `ITSAppUsesNonExemptEncryption = false`.

## PWA (works on iPhone without a Mac)

```bash
npm run build
```

Upload `dist/` to any static HTTPS host (GitHub Pages, GitLab Pages, an S3
bucket, the museum's web server). All URLs inside are relative, so a
sub-folder works. Visitors open the link, then:

- **Android/Chrome:** menu > *Install app*
- **iPhone/Safari:** Share > *Add to Home Screen*

After the first visit the service worker has every file cached and the app
runs offline. A QR code at the museum entrance pointing to this URL is the
simplest way to hand the app to walk participants.

## Continuous integration

`.github/workflows/build.yml` runs on every push to `main`:

1. **web**: type-check, unit tests, production build, end-to-end tests
2. **android**: debug APK, uploaded as the `android-debug-apk` artifact
3. **ios**: unsigned simulator build (allowed to fail; it never blocks the APK)

Download artifacts from the run page: *Actions > Build > (run) > Artifacts*.

## Dependency audit

`npm audit --omit=dev` reports no known vulnerabilities in the libraries
that ship inside the app (checked on 23 November 2026).

`npm audit` without that flag reports four moderate advisories, all in
`glob` and `minimatch`. `vite-plugin-pwa` uses them through `workbox-build`
while building, to list the files in `dist/`. They run only on the build
machine, on patterns this repository supplies, and are not part of the app.
The fix npm offers downgrades the plugin to an older major version; a
patched `workbox-build` is the better thing to wait for.

## Changing the app ID or name

The ID is `io.github.asrivastavacuratorialws.cubbonscience`. Change it before
the first store release if the museum wants its own; it cannot change after.

1. `capacitor.config.ts`: `appId`, `appName`
2. `android/app/build.gradle`: `namespace`, `applicationId`
3. `android/app/src/main/res/values/strings.xml`: `app_name`, `title_activity_main`, `package_name`, `custom_url_scheme`
4. Move `android/app/src/main/java/io/github/.../MainActivity.java` to the folder matching the new ID and fix its `package` line
5. `ios/App/App.xcodeproj/project.pbxproj`: both `PRODUCT_BUNDLE_IDENTIFIER` lines; `ios/App/App/Info.plist`: `CFBundleDisplayName`
6. `vite.config.ts` (PWA `name`, `short_name`) and `src/content/en/ui.json` (`app.name`, `app.short`)

Simplest safe route: delete `android/` and `ios/`, edit `capacitor.config.ts`,
run `npx cap add android && npx cap add ios`, then re-apply the manifest and
`Info.plist` edits described above and run `npm run icons`.

## Icons and launch images

```bash
npm run icons
```

`scripts/make-icons.mjs` draws the icon as SVG and writes every size for web,
Android (legacy, round, adaptive) and iOS, plus launch images. Edit the `mark()`
function to change the artwork.

## Screenshots

```bash
npm run build && npm run preview &
npm run shots                       # docs/screenshots/*.png
SHOTS_THEME=github npm run shots    # docs/screenshots/github/*.png
```

Every screen and every simulation at phone size, ready to use as figures.
