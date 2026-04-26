const fs = require('fs');
const path = require('path');
const { getCompletedMatches, getMatchDetail } = require('./fetcher');

const DATA_FILE = path.join(__dirname, '../data/referees.json');
const SEASON_KEY = '2025/26';
const DELAY_MS = 700; // stay within free tier rate limit (10 req/min)

const sleep = ms => new Promise(r => setTimeout(r, ms));

function buildRefMap(matches) {
  const map = {};
  for (const m of matches) {
    const name = m.referees?.[0]?.name;
    if (!name) continue;
    if (!map[name]) map[name] = { games: 0, yellowCards: 0, redCards: 0, penalties: 0, fouls: 0, homeWins: 0, awayWins: 0, draws: 0 };
    map[name].games++;
    const score = m.score?.fullTime;
    if (score) {
      if (score.home > score.away) map[name].homeWins++;
      else if (score.away > score.home) map[name].awayWins++;
      else map[name].draws++;
    }
  }
  return map;
}

async function enrichWithEvents(matches, refMap) {
  let processed = 0;
  for (const m of matches) {
    const name = m.referees?.[0]?.name;
    if (!name || !refMap[name]) continue;

    try {
      await sleep(DELAY_MS);
      const detail = await getMatchDetail(m.id);
      const bookings = detail.bookings || [];

      for (const b of bookings) {
        if (b.card === 'YELLOW_CARD') refMap[name].yellowCards++;
        if (b.card === 'RED_CARD' || b.card === 'YELLOW_RED_CARD') refMap[name].redCards++;
      }

      processed++;
      if (processed % 10 === 0) console.log(`[updater] processed ${processed}/${matches.length} matches`);
    } catch (err) {
      console.warn(`[updater] skipped match ${m.id}: ${err.message}`);
    }
  }
}

function computeStats(refMap) {
  const result = {};
  for (const [name, r] of Object.entries(refMap)) {
    if (r.games < 3) continue;
    const g = r.games;
    result[name] = {
      games: g,
      yellowCards: r.yellowCards,
      redCards: r.redCards,
      penalties: r.penalties,
      fouls: r.fouls,
      yellowsPerGame: parseFloat((r.yellowCards / g).toFixed(2)),
      redsPerGame: parseFloat((r.redCards / g).toFixed(2)),
      penaltiesPerGame: parseFloat((r.penalties / g).toFixed(2)),
      foulsPerGame: parseFloat((r.fouls / g).toFixed(1)),
      homeWinRate: Math.round((r.homeWins / g) * 100),
      awayWinRate: Math.round((r.awayWins / g) * 100)
    };
  }
  return result;
}

function mergeIntoDataFile(newStats) {
  const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

  if (!data.seasons.includes(SEASON_KEY)) {
    data.seasons.unshift(SEASON_KEY);
  }

  for (const [name, stats] of Object.entries(newStats)) {
    const existing = data.referees.find(r => r.name === name);
    if (existing) {
      const prev = existing.stats[SEASON_KEY] || {};
      // Free tier doesn't return booking events — keep curated card stats
      // if the API returned zeros, fall back to what we already have
      existing.stats[SEASON_KEY] = {
        games: stats.games,
        yellowCards:      stats.yellowCards  || prev.yellowCards  || 0,
        redCards:         stats.redCards     || prev.redCards     || 0,
        penalties:        stats.penalties    || prev.penalties    || 0,
        fouls:            stats.fouls        || prev.fouls        || 0,
        yellowsPerGame:   stats.yellowCards  ? stats.yellowsPerGame  : prev.yellowsPerGame  || 0,
        redsPerGame:      stats.redCards     ? stats.redsPerGame     : prev.redsPerGame     || 0,
        penaltiesPerGame: stats.penalties    ? stats.penaltiesPerGame: prev.penaltiesPerGame|| 0,
        foulsPerGame:     stats.fouls        ? stats.foulsPerGame    : prev.foulsPerGame    || 0,
        homeWinRate: stats.homeWinRate,
        awayWinRate: stats.awayWinRate
      };
    } else {
      data.referees.push({
        id: data.referees.length + 1,
        name,
        stats: { [SEASON_KEY]: stats },
        teamStats: {}
      });
    }
  }

  data.lastUpdated = new Date().toISOString();
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
  console.log(`[updater] data file updated at ${data.lastUpdated}`);
  return data.lastUpdated;
}

async function runUpdate() {
  if (!process.env.FD_API_KEY) {
    console.warn('[updater] FD_API_KEY not set — skipping live update');
    return null;
  }

  console.log('[updater] fetching completed PL matches for 2025/26...');
  const matches = await getCompletedMatches();
  console.log(`[updater] ${matches.length} matches found`);

  const refMap = buildRefMap(matches);
  await enrichWithEvents(matches, refMap);
  const stats = computeStats(refMap);
  return mergeIntoDataFile(stats);
}

module.exports = { runUpdate };
