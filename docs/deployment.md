# Deployment and Production Polling

The browser app is static after `npm run build`. A static bundle cannot keep crawling news sources by itself, so production needs a server-side process or scheduled worker.

## Recommended Deployment

Use the included Node production server on a host that supports long-running Node processes, such as Render, Railway, Fly.io, a VPS, or a container service.

Build command:

```sh
npm ci
npm run build
```

Start command:

```sh
npm start
```

What `npm start` does:

- Serves the built app from `dist/`.
- Serves live data from `/data/live-incidents.json`.
- Runs the news/source poller immediately on startup.
- Runs the poller again every 5 minutes.
- Writes runtime data to `.runtime-data/live-incidents.json` by default.

Useful environment variables:

```sh
PORT=4173
POLL_INTERVAL_MS=300000
LIVE_DATA_DIR=.runtime-data
LIVE_DATA_OUTPUT_PATH=.runtime-data/live-incidents.json
SOURCE_REGISTRY_PATH=src/data/sourceRegistry.json
```

## Static Hosts

If you deploy only the Vite static output to S3, GitHub Pages, Netlify static, or Vercel static, polling will not run in production. The frontend can refresh JSON every 5 minutes, but something server-side must generate that JSON.

For static hosting, use this pattern:

1. Run `npm run poll:news` as a separate worker, cron job, or scheduled function.
2. Write the generated JSON to object storage, such as S3, Cloudflare R2, Supabase Storage, Vercel Blob, or a small API service.
3. Deploy the frontend with:

```sh
VITE_LIVE_DATA_URL=https://your-storage-or-api.example.com/live-incidents.json
```

The app will then fetch that external URL every 5 minutes.

## Important Production Notes

- Do not write live data into `dist/` at runtime. Most production hosts treat build output as immutable.
- Do not rely on browser polling alone. Browser polling only reloads an existing JSON file.
- Keep this data labeled as discovery signals until a human/source verification layer promotes records into official public statistics.
- Use persistent storage if you need the last successful payload to survive process restarts.
