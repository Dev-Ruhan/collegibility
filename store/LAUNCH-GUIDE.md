# Launch guide

Only the account owner can do these steps: they involve ID checks, payments, legal agreements and private keys. Never share the keys or put them in chat. Developer accounts must belong to an adult, so a parent should open them if needed; the publisher name in `admit-compass/app-config.js` should then match.

## Before you submit anything

1. **Check the college figures.** `admit-compass/data/colleges.js` holds rounded numbers that were never checked against each college's Common Data Set. The app says so, but the public will rely on them.
2. **Try both apps on real phones.** Look at: import a PDF, export, import a profile, dark mode, the back button.
3. **Be sure of the app ID**, `com.collegibility.app`. It can never change after the first upload.

## Android (Google Play)

1. Open a developer account at play.google.com/console (one-time fee, ID check).
2. In GitHub: Settings, Secrets and variables, Actions. Add `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PASSWORD`. Both values are in the `PRIVATE - do not share` folder on your computer. **Back that folder up**; it proves that updates come from you.
3. GitHub, Actions, "Android app", Run workflow. Download **google-play-bundle** from the finished run and unzip it to get `app-release.aab`. (**android-test-apk** installs directly on a phone.)
4. Play Console, Create app. Fill in the listing from LISTINGS.md and upload the `google-play-...` images.
5. **New personal accounts must first run a closed test: at least 12 testers opted in for 14 days in a row.** Create a closed testing release, upload the `.aab`, and invite 15 or more people in case some drop out.
6. Then apply for production access and publish.

## iPhone and iPad (App Store)

1. Join the Apple Developer Program at developer.apple.com/programs (yearly fee).
2. At developer.apple.com, Certificates, Identifiers & Profiles, register the App ID `com.collegibility.app`.
3. In App Store Connect, My Apps, add a new app with that ID, name Collegibility, SKU `collegibility`.
4. App Store Connect, Users and Access, Integrations: create a **Team key** with the **Admin** role and download the `.p8` file (possible only once).
5. In GitHub, add four secrets: `APPLE_TEAM_ID` (Membership page), `ASC_KEY_ID`, `ASC_ISSUER_ID`, and `ASC_KEY_P8` (the whole text of the file).
6. GitHub, Actions, "iOS app", Run workflow, tick **Sign and send to App Store Connect**. The build then appears under TestFlight.
7. Test it with TestFlight, fill in the listing from LISTINGS.md, upload the `app-store-...` images, paste the reviewer note and submit.

Apple sometimes rejects apps that feel like a website (guideline 4.2). This one works offline with everything built in, and the reviewer note says so, but approval is Apple's decision.

## Chrome Web Store

Register at chrome.google.com/webstore/devconsole (one-time fee), choose New item, upload `collegibility-extension.zip`, and use the `chrome-web-store` images.

## Updates

Change the code, raise `version` in `admit-compass/manifest.json`, push. The website updates itself. Run the two app workflows and submit the new builds.

## Your own web address (optional)

Buy a domain, then GitHub, Settings, Pages, Custom domain. Afterwards update the three URLs in LISTINGS.md and in both stores.
