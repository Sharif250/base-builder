# BASE BUILDER

A small mobile-first X activity checker and share-card generator for the Base community.

## Run locally
1. Install Node.js 18 or newer.
2. Copy `.env.example` to `.env`.
3. Put your **new** X Bearer Token in `.env` as `X_BEARER_TOKEN=...`.
4. Run `npm start`.
5. Open `http://localhost:3000`.

Never put the Bearer Token in `public/index.html`, a browser script, a public repository, or a chat.

## What it does
- Looks up a public X profile by username.
- Reads up to 100 recent posts available from the X user timeline endpoint.
- Counts posts matching a basic Base keyword rule (`@base`, `#base`, `base.org`, `Base chain`, etc.).
- Displays public profile fields and engagement metrics where returned.
- Generates a PNG achievement card and an X share-intent link.

## Important limits
- This is a recent-post sample, **not lifetime activity**.
- X API access, endpoint availability, rate limits and billing depend on the developer account's current plan.
- The Base keyword matching and score are a simple transparent starter rule, not an official Base ranking.
- Profile images may fall back to initials if the browser cannot export the remote image due to image-host CORS rules.
- This is an independent community tool, not affiliated with Base or X.
