# Hall of Spies — leaderboard setup (Vercel)

New files to drop into the project root (next to index.html):

- `leaderboard.html` — the top-10 page
- `leaderboard.js` — browser helper (fetch top scores, submit a score)
- `api/scores.js` — serverless API (GET top 10, POST a score)

## One-time setup

1. Deploy the project to Vercel as before.
2. In the Vercel dashboard: Project → Storage → Marketplace → add **Upstash Redis** (free tier) and connect it to this project.
   This adds `KV_REST_API_URL` / `KV_REST_API_TOKEN` (or the `UPSTASH_REDIS_REST_*` pair) as environment variables. The API reads either.
3. Redeploy so the function picks up the variables.

Check it works: open `/api/scores` — you should see `{"scores":[]}`.

## How it behaves

- Ranked by best win streak; each name keeps only its highest streak.
- Names: up to 16 letters/numbers/spaces, light profanity filter.
- Limits: 10 submissions per minute per IP, streaks capped at 500.
- Scores come from the player's browser, so a determined cheater can post fake ones. Real protection would need the match to be played on the server.
