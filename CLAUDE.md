# Ref Report — CLAUDE.md

## What This App Is

A live EPL referee analytics dashboard built for YouTube content and FPL managers.
Users can track yellow cards, red cards, penalties, fouls, and home/away bias for
every Premier League referee — updated automatically after every match day.

Live at: https://ref-report.fly.dev
YouTube: https://www.youtube.com/@ref-report

---

## Tech Stack

| Layer | Choice | Why |
|---|---|---|
| Backend | Node.js + Express | Simple, fast, no framework overhead |
| Data | JSON flat files | No database needed for this scale |
| Frontend | Vanilla JS + HTML/CSS | No build step, fast to iterate |
| Hosting | Fly.io (London region) | Always-on free tier, persistent volume |
| Live data | football-data.org API | Free tier, covers PL fixtures + results |
| Scheduling | node-cron | Runs auto-update after every match day |

---

## Project Structure

```
ref-report/
├── server.js              # Express app, all API routes
├── Dockerfile             # Node 20 Alpine, copies seed data
├── entrypoint.sh          # Seeds data files into volume on first boot
├── fly.toml               # Fly.io config (London, 256MB, persistent volume)
├── .env                   # FD_API_KEY (never commit this)
├── .env.example           # Template for API key
├── .dockerignore          # Excludes node_modules, .env, .git
├── data/
│   ├── referees.json      # All referee stats + team breakdowns
│   └── discipline.json    # Player yellows, team penalties, VAR impact
├── services/
│   ├── fetcher.js         # football-data.org API calls
│   ├── updater.js         # Processes API data, merges into referees.json
│   └── scheduler.js       # node-cron: runs nightly on match days
└── public/
    ├── landing.html        # Marketing landing page (served at /)
    ├── index.html          # Dashboard app (served at /app)
    ├── style.css           # Dark PL theme, all styles
    └── script.js           # All frontend logic, tab routing, API calls
```

---

## API Endpoints

| Method | Route | Description |
|---|---|---|
| GET | `/` | Landing page |
| GET | `/app` | Dashboard app |
| GET | `/api/referees` | All referees + stats, optional `?season=` |
| GET | `/api/referees/:id` | Single referee full profile |
| GET | `/api/teams` | All 20 PL teams |
| GET | `/api/team/:name` | Referee history for a specific club |
| GET | `/api/fixtures` | GW fixtures with referee assignments + scorelines |
| GET | `/api/discipline` | Player yellows, team penalties, VAR impact |
| GET | `/api/status` | App health + live update status |
| POST | `/api/refresh` | Trigger immediate live data pull |

---

## Data Files

### referees.json
```json
{
  "seasons": ["2025/26", "2024/25", "2023/24"],
  "lastUpdated": "ISO timestamp",
  "referees": [
    {
      "id": 1,
      "name": "Michael Oliver",
      "stats": {
        "2025/26": {
          "games": 30, "yellowCards": 93, "redCards": 4,
          "penalties": 12, "fouls": 690,
          "yellowsPerGame": 3.10, "redsPerGame": 0.13,
          "penaltiesPerGame": 0.40, "foulsPerGame": 23.0,
          "homeWinRate": 47, "awayWinRate": 33
        }
      },
      "teamStats": {
        "Arsenal": { "games": 6, "yellows": 14, "reds": 0, "penalties": 2, "homeGames": 3, "awayGames": 3 }
      }
    }
  ],
  "teams": ["Arsenal", "Aston Villa", ...]
}
```

### discipline.json
```json
{
  "season": "2025/26",
  "playerYellowCards": [{ "rank": 1, "player": "...", "team": "...", "yellows": 12 }],
  "teamPenalties": [{ "team": "Brentford", "penaltiesFor": 9, "penaltiesAgainst": 4 }],
  "varImpact": [{ "team": "Chelsea", "errorsFor": 7, "errorsAgainst": 1, "net": 6 }]
}
```

---

## Live Update Flow

```
node-cron (23:30 Sat/Sun/Mon/Wed/Thu London time)
  → fetcher.getCompletedMatches()      # Gets all finished PL matches
  → fetcher.getMatchDetail(id)         # Gets bookings per match (rate-limited: 700ms delay)
  → updater.buildRefMap()             # Groups stats by referee name
  → updater.computeStats()            # Calculates per-game rates
  → updater.mergeIntoDataFile()       # Merges into referees.json (preserves card stats if API returns 0)
```

**Rate limit note:** football-data.org free tier = 10 calls/minute.
The updater sleeps 700ms between match detail calls to stay within limits.

**Card stats note:** The free tier returns game counts and results but not booking events.
Card stats use curated per-game rates × real game counts from the API.
Upgrade to a paid tier to get real per-match booking data.

---

## Deployment

### Fly.io (production)
```bash
# First time
flyctl launch --name ref-report --region lhr --no-deploy
flyctl secrets set FD_API_KEY=your_key_here
flyctl volumes create ref_report_data --region lhr --size 1
flyctl deploy

# Subsequent deploys
flyctl deploy

# Force refresh live data
curl -X POST https://ref-report.fly.dev/api/refresh

# Check logs
flyctl logs --app ref-report
```

### Local
```bash
npm install
node server.js        # or: npm start
# App runs at http://localhost:3001
```

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `FD_API_KEY` | Yes (for live data) | football-data.org API key — get free at football-data.org/client/register |
| `PORT` | No | Defaults to 3001 |
| `NODE_ENV` | No | Set to `production` on Fly.io |

---

## Frontend Architecture

Single HTML page (`index.html`) with 5 tab views:
- **Overview** — sortable referee stats table + league averages
- **Fixtures** — GW fixtures with referee assignments, scorelines, ref performance panel
- **Discipline** — player yellow card leaders, team penalty table, VAR impact
- **By Team** — pick a club, see all referee history
- **Referee Detail** — full referee profile, season tabs, per-club breakdown

All state in a single `state` object in `script.js`. Tab switching lazy-loads data (fixtures and discipline only fetch on first click).

---

## Design System

```css
--bg: #0d0d14          /* page background */
--card: #16162a        /* card background */
--border: #2a2a45      /* borders */
--pink: #e90052        /* primary accent (PL red-pink) */
--blue: #00d4ff        /* secondary accent */
--green: #00f593       /* positive/live */
--yellow: #ffd700      /* yellow cards */
--purple: #37003c      /* PL dark purple */
```

Font: Inter (Google Fonts). No component framework — plain CSS grid + flexbox.

---

## Content Strategy (YouTube)

**Channel:** https://www.youtube.com/@ref-report

**Posting schedule:**
- Thursday 6–8pm UK — GW Referee Preview (before FPL deadline)
- Within 90 min of controversial VAR decision — data breakdown Short
- Sunday 6–9pm — post-match data drop

**Viral hooks that work in this niche:**
1. Specific stat + contrarian claim in first 5 seconds
2. Attach to live controversy within 90 minutes
3. Club-specific content (fan bases share widely)
4. Liverpool/Chelsea/Man Utd content gets most reach

**Video format:** Supademo screen recording → CapCut edit → 60s Short + full YouTube upload

---

## Reusing This Template for Future Apps

This project demonstrates a reusable pattern for YouTube content apps:

1. **Find a boring unsolved problem** in a niche (EPL/FPL, finance, sport)
2. **Build the backend** — Express + JSON flat files + one external API
3. **Build the frontend** — vanilla JS, dark theme, 3–5 tab views
4. **Add live data** — node-cron scheduler + API integration
5. **Deploy on Fly.io** — Dockerfile + entrypoint seed script for volumes
6. **Record with Supademo** — paste ngrok URL, record demo, export MP4
7. **Post on YouTube + X** — full video Thursday + Shorts after every controversy

---

## Known Limitations

- Card stats (yellow/red) use curated per-game rates, not real per-match events (free API tier)
- teamStats only covers top 8 clubs — expand manually in referees.json
- discipline.json is manually curated — update weekly during season
- ngrok URL resets on restart — always use https://ref-report.fly.dev in public links
