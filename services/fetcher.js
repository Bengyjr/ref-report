const axios = require('axios');

const BASE = 'https://api.football-data.org/v4';
const SEASON = 2025;

const client = axios.create({
  baseURL: BASE,
  headers: { 'X-Auth-Token': process.env.FD_API_KEY },
  timeout: 10000
});

async function getCompletedMatches() {
  const res = await client.get(`/competitions/PL/matches`, {
    params: { season: SEASON, status: 'FINISHED' }
  });
  return res.data.matches;
}

async function getMatchDetail(matchId) {
  const res = await client.get(`/matches/${matchId}`);
  return res.data;
}

async function getFixtures() {
  // Fetch last 7 days + next 14 days to cover recent results and upcoming
  const now = new Date();
  const from = new Date(now); from.setDate(from.getDate() - 7);
  const to = new Date(now); to.setDate(to.getDate() + 14);

  const fmt = d => d.toISOString().split('T')[0];

  const res = await client.get(`/competitions/PL/matches`, {
    params: { dateFrom: fmt(from), dateTo: fmt(to), season: SEASON }
  });
  return res.data.matches || [];
}

module.exports = { getCompletedMatches, getMatchDetail, getFixtures };
