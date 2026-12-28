# Collegibility

One codebase, four apps. Students enter their GPA, scores, classes and activities and see which colleges they are likely to get into. Everything stays on the student's device.

| Version | Where it comes from | How it goes out |
| --- | --- | --- |
| Chrome extension | `admit-compass/` (works as is) | `dist/collegibility-extension.zip` to the Chrome Web Store |
| Website | built from the same folder | published by GitHub on every push to `main` |
| Android | `mobile/android` | GitHub, Actions, "Android app" |
| iPhone and iPad | `mobile/ios` | GitHub, Actions, "iOS app" (builds on a cloud Mac) |

**Launching? Read [store/LAUNCH-GUIDE.md](store/LAUNCH-GUIDE.md).** Listing text is in [store/LISTINGS.md](store/LISTINGS.md), images in `store/screenshots`.

## Changing the app

Edit the files in `admit-compass/`. All four versions pick up the change. Raise `version` in `admit-compass/manifest.json` before a release; every version reads it from there. The support email and publisher name are in `admit-compass/app-config.js`.

    npm test                                      checks the calculations and PDF reader
    npm run build                                 makes dist/ (extension and website)
    cd mobile && npm ci && npm run sync           copies the app into the Android and iOS projects
    python admit-compass/tests/e2e/run_e2e.py     drives the real extension
    python admit-compass/tests/e2e/run_web.py     drives the website and phone screens

Needs Node 24. To build on your own machine: Android Studio with SDK 37, or a Mac with Xcode 27. The folder `admit-compass` keeps its old name so an installed extension keeps its saved data.
