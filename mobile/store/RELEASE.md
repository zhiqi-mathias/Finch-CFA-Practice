# Finch Exam Practice · store submission worksheet

**Both listings are pending.** The price in the listing file records the intended one-time purchase. Confirm **US$1.99** on each US storefront before submission. No purchases or subscriptions are implemented inside Finch. The open-source repository and existing web edition remain available separately.

The proposed identifier is `io.github.zhiqimathias.finchpractice` and the current candidate is 1.1.0 (2). Check identifier and title availability against the publisher account before registration. Verify ownership, contact information, support email, distribution countries, rating questionnaires, banking and applicable tax agreements with the account holder. Use the mobile [support](https://finch-cfa-study.quick-badge-0539.chatgpt.site/support.html) and [privacy](https://finch-cfa-study.quick-badge-0539.chatgpt.site/privacy.html) URLs. The draft screenshots are offline browser renders. Confirm the layout on supported mobile devices before using them for review.

## Android

1. Create a paid app in the intended [Play Console](https://play.google.com/console/). Verify the payments profile and the [paid price](https://support.google.com/googleplay/android-developer/answer/6334373) before launching. Select phone and tablet distribution. Check the [device catalog](https://support.google.com/googleplay/android-developer/answer/7353455) for Chromebook, desktop and other nonmobile availability.
2. Use the signed upload bundle for internal testing. Register the upload certificate with Play App Signing. Keep the local upload keystore and password private. The test APK has a different signing certificate. Do not submit the test APK. Removing a test build deletes its data.
3. Confirm the privacy, content, advertising, app access and financial features declarations for the actual release. This is an educational study tool without financial transactions, advice, ads, tracking or login. Use real devices to check startup in airplane mode, interrupted tests, screen rotation, navigation, TalkBack, text sizing, force-stop and data deletion.
4. Complete any required [closed test for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465) and obtain production access before requesting public distribution.

## iPhone and iPad

1. Select the publisher team and register the identifier in [Apple Developer](https://developer.apple.com/account/). Set up the app in [App Store Connect](https://appstoreconnect.apple.com/). Confirm the [Paid Apps Agreement and price](https://developer.apple.com/help/app-store-connect/manage-app-pricing/set-a-price/). Disable Mac and Apple Vision Pro availability in App Store Connect.
2. Open `mobile/ios/Finch.xcodeproj` with Xcode 26 or newer. Select the correct signing team for Finch and use an App Store distribution profile. Archive and validate the device build, then upload to App Store Connect. Complete TestFlight testing on iPhone and iPad, including airplane mode, VoiceOver, rotation, safe areas, backgrounding, relaunch, and local reset.
3. Verify the privacy answers and age rating. Confirm the publisher contact, App Review contact, copyright, listing details and [screenshot sizes](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications). Submit the tested build for Apple review.

## Privacy worksheet

The app uses a single local study profile per installation. It sends no user data, requests no permission for contacts or location, and includes no ad SDK, analytics or tracking. Its private progress file is excluded from cloud backup. Review the binary and declarations again if native packages or data handling change. Store billing records and reports users independently file through public GitHub Issues are handled outside the app.
