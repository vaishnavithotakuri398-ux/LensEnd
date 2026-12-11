# LensEnd – Event-Based Automatic Photo Sharing

LensEnd is a React + Node.js application that organizes event photos using the event's scheduled date/time and the photo's GPS location metadata.

## Features
- Create events with title, description, start/end date and time, and event coordinates.
- Browse event pages and their photo galleries.
- In supported Chromium browsers, choose a device photo folder once and let LensEnd scan it.
- Photos whose EXIF capture time falls within the event window and whose GPS location is within the configured radius are uploaded to that event.
- Duplicate photos are skipped using a file hash.
- Manual photo upload is also available as a fallback.

## Important browser/privacy limitation
A website cannot silently read a phone/computer's entire photo gallery or upload files in the background without permission. LensEnd uses the browser's folder picker (`showDirectoryPicker`) so the user explicitly grants access to a folder. The user must open LensEnd and start a sync; background/continuous syncing is not provided by this web MVP. GPS matching requires photos to contain GPS EXIF metadata. Photos without GPS metadata are skipped by automatic location matching.

## Requirements
- Node.js 18+
- npm
- Chrome or Edge recommended for folder sync (manual upload works in other modern browsers)

## Run locally
1. Open a terminal in the project folder.
2. Install dependencies:
   ```bash
   npm install
   npm run install:all
   ```
3. Start both apps:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:5173`.

The API runs at `http://localhost:5000`.

## How to use
1. Create an event. Enter start/end time and the event's latitude/longitude (you can obtain coordinates from a map).
2. Open the event.
3. Click **Sync a photo folder** and grant folder access.
4. LensEnd reads image metadata locally, matches capture date/time and GPS distance, then uploads matching photos.
5. For testing, you can also use **Upload photos**.

## Project structure
```
LensEnd/
  client/       React + Vite frontend
  server/       Express API and local image storage
```

## API
- `GET /api/events` – list events
- `POST /api/events` – create event
- `GET /api/events/:id` – event details and photos
- `POST /api/events/:id/photos` – upload matched photos
- `DELETE /api/events/:id/photos/:photoId` – delete a photo

## Notes before public deployment
This is a portfolio-ready local MVP, not a production cloud service. Before deployment, add authentication, participant invitations, access control, cloud object storage, HTTPS, rate limits, malware/content checks, and a database such as PostgreSQL. Do not expose private event galleries publicly.
