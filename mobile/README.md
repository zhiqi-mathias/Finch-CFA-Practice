# Finch mobile

The Android and iOS apps bundle the same study engine and question bank as the open-source web edition. Each app has one local profile per installation. Settings, streaks, attempts, history and review items are independent of the website and any other device. None of the study flows require a connection.

Run `node mobile/tests/exam.cjs` after bundling to exercise the CFA and FRM controls, offline case tables, draft recovery and score sheets. Use the same Chrome and Playwright setup as for the touch suite.

## Build the study document

From the repository root, run `node mobile/bundle.cjs` using Node.js 20 or later. It creates `mobile/build/www/finch.html` with bundled case files, fonts, icons, license texts, local support information and a restrictive content security policy. The mobile edition loads only this document. It uses a native file bridge for progress. Double-clicking the document alone cannot provide native persistence.

## Android

Open `mobile/android` with Android Studio. Use a Java 17 or 21 development kit and the Android 36 platform. From that directory run `./gradlew testDebugUnitTest assembleDebug bundleRelease`. The wrapper uses Gradle 8.13. The default release build is unsigned. For a private release set `FINCH_KEYSTORE` to the absolute path of the publisher’s upload keystore, along with `FINCH_STORE_PASSWORD`, `FINCH_KEY_ALIAS` and `FINCH_KEY_PASSWORD` in the local build environment only. Keep signing material outside the repository.

The app targets API 36 and supports Android 9 or newer with an up-to-date system WebView. It declares no internet permission. The WebView rejects navigation and external requests, uses no web storage and cannot access local files. A narrow Java interface writes an atomic JSON file to the app’s no-backup folder. Backup and transfer exclusions are configured in the manifest and XML rules.

## iPhone and iPad

Open `mobile/ios/Finch.xcodeproj` in Xcode 26 or later. Select the Finch scheme and an iPhone or iPad running iOS or iPadOS 16 or later. The Xcode build phase generates the study document. On a Mac with Xcode, the unsigned simulator build can also be checked with the following command from this directory.

```sh
xcodebuild -project ios/Finch.xcodeproj -scheme Finch -configuration Debug -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

The Swift app uses a nonpersistent WebKit data store. It loads the bundled document and blocks navigation away from it. The app keeps progress in an atomic file in Application Support, under a directory excluded from backup. The Apple project targets iPhone and iPad. Also verify storefront availability settings before release.

## Checks

Run `node mobile/tests/appearance.cjs` with the Chrome setup below to check System, Light and Night across the web and bundled mobile editions. The test changes the device preference, switches themes during a question, reopens the profile and checks that resetting returns to System. Screenshots are saved in `mobile/build/appearance`.

Run `node test.cjs` at the repository root. Run `node mobile/bundle.cjs` again before testing changes. To run the offline touch suite, make `playwright-core` available to Node and set `CHROME` to the local Chrome executable. Run `node mobile/tests/touch.cjs`. Tests use isolated sessions, block networking, simulate each native bridge, and write preview screenshots under the ignored build directory.

Run `node mobile/tests/learner.cjs` for two longer sessions with the same Chrome dependency. This suite drives visible controls with taps and swipes, rotates the viewport and creates a new browser context on each launch. It keeps only the simulated native file between launches. To check the shipped document, extract `assets/finch.html` from the APK and set `FINCH_DOCUMENT` to that file’s absolute path. These sessions use Chromium for both storage adapters.

On macOS, run the Apple bridge checks from `mobile` with the following commands. This checks real WebKit and Swift file operations in a temporary directory, including an interrupted test, damaged data and a failed reset. Also test the signed release on phones and tablets before submitting.

```sh
swiftc -swift-version 5 ios/Finch/Progress.swift ios/Finch/StudyView.swift tests/WebKitSmoke.swift -o build/WebKitSmoke
./build/WebKitSmoke
```

The Android tests use Robolectric to exercise the activity, bundled asset, WebView settings, back dispatch, recreation and private file storage. Robolectric simulates the Android framework and does not render the WebView. For publisher setup and the planned one-time purchase price, see [the release worksheet](store/RELEASE.md). No production signing material or paid binaries belong in the public repository.
