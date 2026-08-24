# Nirbhaya Watch

Interactive civic dashboard for India state-level reporting signals.

## Local Development

```sh
npm install
npm run dev
```

Refresh live discovery data once:

```sh
npm run poll:news:once
```

Refresh live discovery data every 5 minutes:

```sh
npm run poll:news
```

## Production

Build the app:

```sh
npm ci
npm run build
```

Run the production server with server-side polling:

```sh
npm start
```

The production server serves `dist/`, runs the source poller every 5 minutes, and exposes the latest payload at `/data/live-incidents.json`.

More deployment details are in [docs/deployment.md](docs/deployment.md).
