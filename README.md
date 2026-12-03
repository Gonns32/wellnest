# Wellnest

A static, mobile-first health and nutrition tracker with a Progressive Web App manifest and service worker.

## Features

- Meal logging, editable portions, estimated calories and total carbs
- Filipino meal suggestions, favorites, and meal history
- Manual glucose readings with time, context, linked meals, and CSV export
- Weight, sleep, blood pressure, mood, and activity tracking
- Daily workout plan, hydration, and reminders
- Seven-day starter and nutrition reports
- Local browser storage and offline shell caching
- Install prompt for supported browsers, with iOS and Android installation instructions

## Run locally

Serve the `dist` directory over HTTP:

```sh
cd dist
python -m http.server 3000
```

Then open http://localhost:3000. Service workers and PWA installation need HTTPS in production. Localhost is treated as secure for development.

## Deploy

Deploy the contents of `dist/` to any static host that supports HTTPS. Keep the files together so `manifest.webmanifest`, the service worker, images, and fonts retain their relative paths.

## Privacy and health data

Records are stored in the browser's local storage on the device. They are not synced between browsers or devices. Food and glucose values are estimates or manually entered records, not a substitute for clinical advice. Use targets supplied by your care team.

## Meal photography

The bundled four-panel meal image is a generated illustration for the sample dishes.

## License

This project is provided for personal use. Included font license notices are in `dist/`.
