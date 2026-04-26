require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const scheduler = require('./services/scheduler');
const { runUpdate } = require('./services/updater');
const { getFixtures } = require('./services/fetcher');
const { startSocialScheduler, triggerPost } = require('./services/social');

// 30-minute fixtures cache
let fixturesCache = { data: null, fetchedAt: 0 };

const app = express();
const PORT = process.env.PORT || 3001;

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public/landing.html')));
app.get('/app', (req, res) => res.sendFile(path.join(__dirname, 'public/index.html')));

const getData = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'data/referees.json'), 'utf8'));

app.get('/api/referees', (req, res) => {
  const { season } = req.query;
  const data = getData();
  const targetSeason = season || data.seasons[0];

  const referees = data.referees.map(ref => ({
    id: ref.id,
    name: ref.name,
    stats: ref.stats[targetSeason] || null
  }));

  res.json({ season: targetSeason, seasons: data.seasons, referees, lastUpdated: data.lastUpdated || null });
});

app.get('/api/referees/:id', (req, res) => {
  const data = getData();
  const ref = data.referees.find(r => r.id === parseInt(req.params.id));
  if (!ref) return res.status(404).json({ error: 'Referee not found' });
  res.json({ ...ref, teams: data.teams });
});

app.get('/api/teams', (req, res) => {
  res.json({ teams: getData().teams });
});

app.get('/api/team/:name', (req, res) => {
  const data = getData();
  const teamName = decodeURIComponent(req.params.name);
  const { season } = req.query;
  const targetSeason = season || data.seasons[0];

  const result = data.referees
    .filter(ref => ref.teamStats && ref.teamStats[teamName])
    .map(ref => ({
      referee: ref.name,
      refId: ref.id,
      teamStats: ref.teamStats[teamName],
      seasonStats: ref.stats[targetSeason] || null
    }));

  res.json({ team: teamName, season: targetSeason, data: result });
});

app.get('/api/fixtures', async (req, res) => {
  const CACHE_MS = 30 * 60 * 1000;
  const now = Date.now();

  if (fixturesCache.data && (now - fixturesCache.fetchedAt) < CACHE_MS) {
    return res.json(fixturesCache.data);
  }

  if (!process.env.FD_API_KEY) {
    return res.status(400).json({ error: 'FD_API_KEY not configured' });
  }

  try {
    const matches = await getFixtures();
    const data = getData();

    const fixtures = matches.map(m => {
      const refName = m.referees?.find(r => r.type === 'REFEREE')?.name || null;
      const refData = refName ? data.referees.find(r => r.name === refName) : null;
      const refStats = refData?.stats?.[data.seasons[0]] || null;
      const homeTeam = m.homeTeam.shortName || m.homeTeam.name;
      const awayTeam = m.awayTeam.shortName || m.awayTeam.name;

      const teamRecord = (teamName) => {
        const ts = refData?.teamStats?.[teamName];
        if (!ts || !ts.games) return null;
        return {
          games: ts.games,
          yellows: ts.yellows,
          reds: ts.reds,
          penalties: ts.penalties,
          homeGames: ts.homeGames,
          awayGames: ts.awayGames,
          yellowsPerGame: parseFloat((ts.yellows / ts.games).toFixed(2)),
          redsPerGame: parseFloat((ts.reds / ts.games).toFixed(2)),
          penaltiesPerGame: parseFloat((ts.penalties / ts.games).toFixed(2))
        };
      };

      return {
        id: m.id,
        matchday: m.matchday,
        utcDate: m.utcDate,
        status: m.status,
        homeTeam,
        awayTeam,
        score: m.score?.fullTime || { home: null, away: null },
        referee: refName,
        refId: refData?.id || null,
        refStats: refStats ? {
          games: refStats.games,
          yellowCards: refStats.yellowCards,
          redCards: refStats.redCards,
          penalties: refStats.penalties,
          yellowsPerGame: refStats.yellowsPerGame,
          redsPerGame: refStats.redsPerGame,
          penaltiesPerGame: refStats.penaltiesPerGame,
          foulsPerGame: refStats.foulsPerGame,
          homeWinRate: refStats.homeWinRate,
          awayWinRate: refStats.awayWinRate
        } : null,
        homeTeamRecord: teamRecord(homeTeam),
        awayTeamRecord: teamRecord(awayTeam)
      };
    });

    const grouped = {};
    fixtures.forEach(f => {
      const gw = `Gameweek ${f.matchday}`;
      if (!grouped[gw]) grouped[gw] = [];
      grouped[gw].push(f);
    });

    fixturesCache = { data: { grouped, fetchedAt: new Date().toISOString() }, fetchedAt: now };
    res.json(fixturesCache.data);
  } catch (err) {
    console.error('[fixtures]', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/discipline', (req, res) => {
  const d = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/discipline.json'), 'utf8'));
  res.json(d);
});

// Manual refresh — triggers a full data pull immediately
app.post('/api/refresh', async (req, res) => {
  if (!process.env.FD_API_KEY) {
    return res.status(400).json({ error: 'FD_API_KEY not configured' });
  }
  try {
    console.log('[server] manual refresh triggered');
    const ts = await runUpdate();
    res.json({ success: true, lastUpdated: ts });
  } catch (err) {
    console.error('[server] refresh error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/status', (req, res) => {
  const data = getData();
  res.json({
    live: !!process.env.FD_API_KEY,
    lastUpdated: data.lastUpdated || null,
    currentSeason: data.seasons[0],
    refereeCount: data.referees.length
  });
});

scheduler.start();
startSocialScheduler();

// POST /api/social/post?type=weeklyReminder — manual trigger for any post template
app.post('/api/social/post', async (req, res) => {
  const { type, a, b, c } = req.query;
  if (!type) return res.status(400).json({ error: 'type required' });
  const result = await triggerPost(type, { a, b, c });
  res.json(result);
});

app.listen(PORT, () => {
  console.log(`Ref Report running at http://localhost:${PORT}`);
  console.log(`Live updates: ${process.env.FD_API_KEY ? 'ENABLED' : 'DISABLED (set FD_API_KEY in .env)'}`);
});
