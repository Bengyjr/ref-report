const state = {
  season: '',
  seasons: [],
  referees: [],
  sortKey: 'yellowsPerGame',
  activeView: 'overview',
  selectedTeam: null,
  selectedRefId: null,
  selectedRefSeason: ''
};

// ── INIT ──────────────────────────────────────────────────────────────────────

async function init() {
  await loadOverview();
  setupTabs();
  setupSeasonSelect();
  setupSortButtons();
  await populateTeamGrid();
  await populateRefChips();
}

// ── API ───────────────────────────────────────────────────────────────────────

async function api(url) {
  const res = await fetch(url);
  return res.json();
}

// ── TABS ──────────────────────────────────────────────────────────────────────

function setupTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const view = btn.dataset.view;
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`view-${view}`).classList.add('active');
      state.activeView = view;
      if (view === 'fixtures') loadFixtures();
      if (view === 'discipline') loadDiscipline();
    });
  });
}

// ── SEASON ────────────────────────────────────────────────────────────────────

function setupSeasonSelect() {
  const sel = document.getElementById('seasonSelect');
  sel.addEventListener('change', async () => {
    state.season = sel.value;
    if (state.activeView === 'overview') await loadOverview(state.season);
    if (state.activeView === 'team' && state.selectedTeam) await loadTeamData(state.selectedTeam);
  });
}

function populateSeasonSelect(seasons, current) {
  const sel = document.getElementById('seasonSelect');
  sel.innerHTML = seasons.map(s =>
    `<option value="${s}" ${s === current ? 'selected' : ''}>${s}</option>`
  ).join('');
}

// ── OVERVIEW ──────────────────────────────────────────────────────────────────

async function loadOverview(season = '') {
  const url = season ? `/api/referees?season=${encodeURIComponent(season)}` : '/api/referees';
  const data = await api(url);
  state.season = data.season;
  state.seasons = data.seasons;
  state.referees = data.referees.filter(r => r.stats);
  state.selectedRefSeason = data.season;

  populateSeasonSelect(data.seasons, data.season);
  document.getElementById('overviewSeasonBadge').textContent = data.season;
  renderLeagueAverages();
  renderTable();
}

function setupSortButtons() {
  document.querySelectorAll('.sort-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.sort-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.sortKey = btn.dataset.sort;

      // update highlight header
      document.querySelectorAll('th').forEach(th => {
        th.classList.remove('highlight');
        if (th.dataset.col === state.sortKey) th.classList.add('highlight');
      });

      renderTable();
    });
  });
}

function renderLeagueAverages() {
  const refs = state.referees;
  const avg = key => (refs.reduce((s, r) => s + r.stats[key], 0) / refs.length).toFixed(2);

  const cards = [
    { label: 'Avg Yellows / Game', value: avg('yellowsPerGame'), sub: 'League average', accent: '#ffd700' },
    { label: 'Avg Reds / Game', value: avg('redsPerGame'), sub: 'League average', accent: '#e90052' },
    { label: 'Avg Penalties / Game', value: avg('penaltiesPerGame'), sub: 'League average', accent: '#00d4ff' },
    { label: 'Avg Fouls / Game', value: avg('foulsPerGame'), sub: 'League average', accent: '#00f593' }
  ];

  document.getElementById('leagueAverages').innerHTML = cards.map(c => `
    <div class="stat-card" style="--accent: ${c.accent}">
      <div class="label">${c.label}</div>
      <div class="value">${c.value}</div>
      <div class="sub">${c.sub}</div>
    </div>
  `).join('');
}

function renderTable() {
  const sorted = [...state.referees].sort((a, b) => b.stats[state.sortKey] - a.stats[state.sortKey]);
  const maxY = Math.max(...sorted.map(r => r.stats.yellowsPerGame));

  document.getElementById('refTableBody').innerHTML = sorted.map(ref => {
    const s = ref.stats;
    const barPct = Math.round((s.yellowsPerGame / maxY) * 100);
    return `
      <tr>
        <td class="ref-name">${ref.name}</td>
        <td>${s.games}</td>
        <td>
          <div class="bar-wrap">
            <div class="bar"><div class="bar-fill" style="width:${barPct}%;background:var(--yellow)"></div></div>
            <span class="bar-val">${s.yellowsPerGame.toFixed(2)}</span>
          </div>
        </td>
        <td><span class="stat-pill ${s.redsPerGame > 0.2 ? 'pill-red' : 'pill-neutral'}">${s.redsPerGame.toFixed(2)}</span></td>
        <td><span class="stat-pill ${s.penaltiesPerGame > 0.4 ? 'pill-blue' : 'pill-neutral'}">${s.penaltiesPerGame.toFixed(2)}</span></td>
        <td>${s.foulsPerGame.toFixed(1)}</td>
        <td><span class="stat-pill pill-green">${s.homeWinRate}%</span></td>
        <td>${s.awayWinRate}%</td>
        <td><button class="view-btn" onclick="goToRefDetail(${ref.id})">Details</button></td>
      </tr>
    `;
  }).join('');
}

// ── TEAM VIEW ─────────────────────────────────────────────────────────────────

async function populateTeamGrid() {
  const data = await api('/api/teams');
  document.getElementById('teamGrid').innerHTML = data.teams.map(t => `
    <button class="team-chip" onclick="selectTeam('${t}')">${t}</button>
  `).join('');
}

async function selectTeam(name) {
  state.selectedTeam = name;
  document.querySelectorAll('.team-chip').forEach(c => {
    c.classList.toggle('active', c.textContent === name);
  });
  await loadTeamData(name);
}

async function loadTeamData(name) {
  const season = state.season || '';
  const url = `/api/team/${encodeURIComponent(name)}${season ? `?season=${encodeURIComponent(season)}` : ''}`;
  const data = await api(url);

  const resultsEl = document.getElementById('teamResults');
  document.getElementById('teamResultsTitle').textContent = `${name} — Referee History`;
  resultsEl.classList.remove('hidden');

  if (!data.data.length) {
    document.getElementById('teamTableBody').innerHTML = '<tr><td colspan="8" style="color:var(--text3);text-align:center;padding:24px;">No data available for this club.</td></tr>';
    return;
  }

  document.getElementById('teamTableBody').innerHTML = data.data.map(row => {
    const ts = row.teamStats;
    const yPerGame = ts.games > 0 ? (ts.yellows / ts.games).toFixed(2) : '—';
    return `
      <tr>
        <td class="ref-name">${row.referee}</td>
        <td>${ts.games}</td>
        <td><span class="stat-pill pill-yellow">${ts.yellows}</span></td>
        <td><span class="stat-pill ${ts.reds > 0 ? 'pill-red' : 'pill-neutral'}">${ts.reds}</span></td>
        <td><span class="stat-pill pill-blue">${ts.penalties}</span></td>
        <td>${ts.homeGames}</td>
        <td>${ts.awayGames}</td>
        <td>${yPerGame}</td>
        <td><button class="view-btn" onclick="goToRefDetail(${row.refId})">Details</button></td>
      </tr>
    `;
  }).join('');
}

// ── REFEREE DETAIL ────────────────────────────────────────────────────────────

async function populateRefChips() {
  const data = await api('/api/referees');
  document.getElementById('refCards').innerHTML = data.referees.map(r => `
    <button class="ref-chip" id="chip-${r.id}" onclick="selectRef(${r.id})">
      ${r.name}
      <div class="ref-chip-sub">View profile</div>
    </button>
  `).join('');
}

async function selectRef(id) {
  state.selectedRefId = id;
  document.querySelectorAll('.ref-chip').forEach(c => {
    c.classList.toggle('active', c.id === `chip-${id}`);
  });
  await loadRefDetail(id, state.selectedRefSeason || state.season);
}

async function loadRefDetail(id, season) {
  const ref = await api(`/api/referees/${id}`);
  state.selectedRefSeason = season;
  const seasons = Object.keys(ref.stats);

  const detailEl = document.getElementById('refDetail');
  detailEl.classList.remove('hidden');

  // avatar initials
  const initials = ref.name.split(' ').map(w => w[0]).join('');
  document.getElementById('detailAvatar').textContent = initials;
  document.getElementById('detailName').textContent = ref.name;

  // season tabs
  document.getElementById('detailSeasonTabs').innerHTML = seasons.map(s => `
    <button class="detail-season-tab ${s === season ? 'active' : ''}" onclick="loadRefDetail(${id}, '${s}')">${s}</button>
  `).join('');

  const s = ref.stats[season];
  if (!s) return;

  const statDefs = [
    { label: 'Games', val: s.games, sub: 'Matches officiated', accent: '#6b21a8' },
    { label: 'Yellows / Game', val: s.yellowsPerGame.toFixed(2), sub: `${s.yellowCards} total`, accent: '#ffd700' },
    { label: 'Reds / Game', val: s.redsPerGame.toFixed(2), sub: `${s.redCards} total`, accent: '#e90052' },
    { label: 'Penalties / Game', val: s.penaltiesPerGame.toFixed(2), sub: `${s.penalties} total`, accent: '#00d4ff' },
    { label: 'Fouls / Game', val: s.foulsPerGame.toFixed(1), sub: `${s.fouls} total`, accent: '#00f593' },
    { label: 'Home Win %', val: `${s.homeWinRate}%`, sub: 'Home team wins', accent: '#a855f7' },
    { label: 'Away Win %', val: `${s.awayWinRate}%`, sub: 'Away team wins', accent: '#f97316' },
    { label: 'Draw %', val: `${100 - s.homeWinRate - s.awayWinRate}%`, sub: 'Matches drawn', accent: '#9999bb' }
  ];

  document.getElementById('detailStats').innerHTML = statDefs.map(d => `
    <div class="detail-stat" style="--accent:${d.accent}">
      <div class="d-label">${d.label}</div>
      <div class="d-val" style="color:${d.accent}">${d.val}</div>
      <div class="d-sub">${d.sub}</div>
    </div>
  `).join('');

  // team breakdown
  const teamStats = ref.teamStats || {};
  const rows = Object.entries(teamStats).map(([club, ts]) => ({
    club, ...ts, yPerGame: (ts.yellows / ts.games).toFixed(2)
  })).sort((a, b) => b.yellows - a.yellows);

  document.getElementById('detailTeamBody').innerHTML = rows.map(r => `
    <tr>
      <td class="ref-name">${r.club}</td>
      <td>${r.games}</td>
      <td><span class="stat-pill pill-yellow">${r.yellows}</span></td>
      <td><span class="stat-pill ${r.reds > 0 ? 'pill-red' : 'pill-neutral'}">${r.reds}</span></td>
      <td><span class="stat-pill pill-blue">${r.penalties}</span></td>
      <td>${r.yPerGame}</td>
    </tr>
  `).join('');
}

// ── CROSS-VIEW NAVIGATION ─────────────────────────────────────────────────────

function goToRefDetail(id) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelector('[data-view="referee"]').classList.add('active');
  document.getElementById('view-referee').classList.add('active');
  state.activeView = 'referee';
  selectRef(id);
}

// ── DISCIPLINE ────────────────────────────────────────────────────────────────

let disciplineLoaded = false;

async function loadDiscipline() {
  if (disciplineLoaded) return;
  const d = await api('/api/discipline');
  disciplineLoaded = true;

  // Yellow cards
  document.getElementById('yellowsBody').innerHTML = d.playerYellowCards.map(p => `
    <tr>
      <td style="color:var(--text3)">${p.rank}</td>
      <td class="ref-name">${p.player}</td>
      <td>${p.team}</td>
      <td><span class="stat-pill pill-yellow">${p.yellows}</span></td>
      <td><span class="stat-pill ${p.reds > 0 ? 'pill-red' : 'pill-neutral'}">${p.reds}</span></td>
      <td>${p.gamesPlayed}</td>
      <td><span class="stat-pill pill-neutral">${(p.yellows / p.gamesPlayed).toFixed(2)}</span></td>
    </tr>
  `).join('');

  // Penalties — sorted by pens for
  const pens = [...d.teamPenalties].sort((a, b) => b.penaltiesFor - a.penaltiesFor);
  document.getElementById('penaltiesBody').innerHTML = pens.map((t, i) => {
    const net = t.penaltiesFor - t.penaltiesAgainst;
    return `
      <tr>
        <td style="color:var(--text3)">${i + 1}</td>
        <td class="ref-name">${t.team}</td>
        <td><span class="stat-pill pill-blue">${t.penaltiesFor}</span></td>
        <td>${t.penaltiesAgainst}</td>
        <td><span class="stat-pill pill-green">${t.scored}</span></td>
        <td><span class="stat-pill ${t.missed > 0 ? 'pill-red' : 'pill-neutral'}">${t.missed}</span></td>
        <td><span class="stat-pill ${net > 0 ? 'pill-green' : net < 0 ? 'pill-red' : 'pill-neutral'}">${net > 0 ? '+' : ''}${net}</span></td>
      </tr>
    `;
  }).join('');

  // VAR impact — sorted by net descending
  const varData = [...d.varImpact].sort((a, b) => b.net - a.net);
  document.getElementById('varBody').innerHTML = varData.map((t, i) => {
    const verdict = t.net > 2 ? '✅ Favoured' : t.net < -2 ? '❌ Wronged' : '➖ Neutral';
    const netClass = t.net > 0 ? 'pill-green' : t.net < 0 ? 'pill-red' : 'pill-neutral';
    return `
      <tr>
        <td style="color:var(--text3)">${i + 1}</td>
        <td class="ref-name">${t.team}</td>
        <td><span class="stat-pill pill-green">+${t.errorsFor}</span></td>
        <td><span class="stat-pill pill-red">-${t.errorsAgainst}</span></td>
        <td><span class="stat-pill ${netClass}">${t.net > 0 ? '+' : ''}${t.net}</span></td>
        <td>${verdict}</td>
        <td style="color:var(--text2);font-size:12px">${t.notable || '—'}</td>
      </tr>
    `;
  }).join('');

  // Sub-tab switching
  document.querySelectorAll('.disc-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.disc-tab').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.disc-panel').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`disc-${btn.dataset.disc}`).classList.add('active');
    });
  });
}

// ── FIXTURES ──────────────────────────────────────────────────────────────────

let fixturesLoaded = false;

async function loadFixtures() {
  if (fixturesLoaded) return;
  const loading = document.getElementById('fixturesLoading');
  const container = document.getElementById('fixturesContainer');
  loading.style.display = 'block';
  container.innerHTML = '';

  try {
    const data = await api('/api/fixtures');
    loading.style.display = 'none';
    fixturesLoaded = true;

    document.getElementById('fixturesSeasonBadge').textContent = '2025/26';

    if (!data.grouped || !Object.keys(data.grouped).length) {
      container.innerHTML = '<p style="color:var(--text2);padding:24px">No fixtures found for this period.</p>';
      return;
    }

    // Sort gameweeks numerically
    const gws = Object.keys(data.grouped).sort((a, b) => {
      return parseInt(a.replace('Gameweek ', '')) - parseInt(b.replace('Gameweek ', ''));
    });

    container.innerHTML = gws.map(gw => {
      const matches = data.grouped[gw];
      return `
        <div class="gw-block">
          <div class="gw-title">${gw}</div>
          ${matches.map(m => renderFixture(m)).join('')}
        </div>
      `;
    }).join('');

  } catch (err) {
    loading.textContent = 'Failed to load fixtures. API key may be missing or rate limited.';
    loading.style.color = 'var(--pink)';
  }
}

function renderFixture(m) {
  const isLive = m.status === 'IN_PLAY' || m.status === 'PAUSED';
  const isFinished = m.status === 'FINISHED';
  const isPostponed = m.status === 'POSTPONED';

  const scoreHtml = isFinished || isLive
    ? `<div class="fixture-score ${isLive ? 'live' : ''}">${m.score.home ?? 0} – ${m.score.away ?? 0}</div>`
    : `<div class="fixture-score" style="color:var(--text3);font-size:18px">vs</div>`;

  const kickoff = new Date(m.utcDate).toLocaleString('en-GB', {
    weekday: 'short', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London'
  });

  const statusLabel = isLive ? 'Live' : isFinished ? 'FT' : isPostponed ? 'PPD' : kickoff;
  const statusText = isLive ? 'Live' : isFinished ? 'Full Time' : isPostponed ? 'Postponed' : 'Scheduled';

  let refSection = '';
  if (m.referee) {
    const s = m.refStats;
    const isStrict = s && s.yellowsPerGame >= 3.8;
    const isPenBox = s && s.penaltiesPerGame >= 0.45;

    const overallStats = s ? `
      <div class="ref-perf-grid">
        <div class="ref-perf-stat">
          <div class="ref-perf-val" style="color:var(--yellow)">${s.yellowsPerGame.toFixed(2)}</div>
          <div class="ref-perf-lbl">Yellows/G</div>
        </div>
        <div class="ref-perf-stat">
          <div class="ref-perf-val" style="color:var(--pink)">${s.redsPerGame.toFixed(2)}</div>
          <div class="ref-perf-lbl">Reds/G</div>
        </div>
        <div class="ref-perf-stat">
          <div class="ref-perf-val" style="color:var(--blue)">${s.penaltiesPerGame.toFixed(2)}</div>
          <div class="ref-perf-lbl">Pens/G</div>
        </div>
        <div class="ref-perf-stat">
          <div class="ref-perf-val" style="color:var(--green)">${s.foulsPerGame.toFixed(1)}</div>
          <div class="ref-perf-lbl">Fouls/G</div>
        </div>
        <div class="ref-perf-stat">
          <div class="ref-perf-val">${s.homeWinRate}%</div>
          <div class="ref-perf-lbl">Home W%</div>
        </div>
        <div class="ref-perf-stat">
          <div class="ref-perf-val">${s.awayWinRate}%</div>
          <div class="ref-perf-lbl">Away W%</div>
        </div>
      </div>` : '<p class="no-ref">No season stats available</p>';

    const teamRecordHtml = (record, teamName, side) => {
      if (!record) return `<div class="team-record-card"><div class="team-record-name">${teamName}</div><p class="no-ref">No head-to-head data</p></div>`;
      return `
        <div class="team-record-card">
          <div class="team-record-name">${teamName} <span class="team-side-badge">${side}</span></div>
          <div class="team-record-grid">
            <div class="team-rec-stat"><span class="trv" style="color:var(--text2)">${record.games}</span><span class="trl">Games</span></div>
            <div class="team-rec-stat"><span class="trv" style="color:var(--yellow)">${record.yellows}</span><span class="trl">Yellows</span></div>
            <div class="team-rec-stat"><span class="trv" style="color:var(--pink)">${record.reds}</span><span class="trl">Reds</span></div>
            <div class="team-rec-stat"><span class="trv" style="color:var(--blue)">${record.penalties}</span><span class="trl">Pens</span></div>
            <div class="team-rec-stat"><span class="trv" style="color:var(--yellow)">${record.yellowsPerGame.toFixed(2)}</span><span class="trl">Y/Game</span></div>
            <div class="team-rec-stat"><span class="trv" style="color:var(--blue)">${record.penaltiesPerGame.toFixed(2)}</span><span class="trl">P/Game</span></div>
          </div>
        </div>`;
    };

    refSection = `
      <div class="fixture-ref-section">
        <div class="fixture-ref-header">
          <div class="fixture-ref-title">
            <span class="ref-label">Referee</span>
            <span class="ref-name-link" onclick="goToRefDetail(${m.refId})">${m.referee}</span>
            <span style="color:var(--text3);font-size:11px">${s ? `${s.games} PL games this season` : ''}</span>
          </div>
          <div class="ref-badges">
            ${isStrict ? '<span class="ref-alert">⚠ Strict</span>' : ''}
            ${isPenBox ? '<span class="ref-alert" style="background:rgba(0,212,255,0.12);color:var(--blue)">🟦 Pen-friendly</span>' : ''}
          </div>
        </div>
        <div class="ref-section-label">Season Performance</div>
        ${overallStats}
        <div class="ref-section-label" style="margin-top:16px">Head-to-Head Record</div>
        <div class="team-records-row">
          ${teamRecordHtml(m.homeTeamRecord, m.homeTeam, 'Home')}
          ${teamRecordHtml(m.awayTeamRecord, m.awayTeam, 'Away')}
        </div>
      </div>`;
  } else {
    refSection = `<div class="fixture-ref-section"><span class="no-ref">Referee not yet assigned</span></div>`;
  }

  return `
    <div class="fixture-card status-${m.status}">
      <div class="fixture-team home">${m.homeTeam}</div>
      <div class="fixture-centre">
        ${scoreHtml}
        <div class="fixture-time">${statusLabel}</div>
        <span class="fixture-status">${statusText}</span>
      </div>
      <div class="fixture-team away">${m.awayTeam}</div>
      ${refSection}
    </div>
  `;
}

// ── LIVE STATUS ───────────────────────────────────────────────────────────────

async function loadStatus() {
  try {
    const s = await api('/api/status');
    const el = document.getElementById('liveStatus');
    if (s.live) {
      const ts = s.lastUpdated ? new Date(s.lastUpdated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'pending';
      el.textContent = `LIVE · Updated ${ts}`;
      el.className = 'live-status live';
    } else {
      el.textContent = 'Static data · Add API key for live updates';
      el.className = 'live-status static';
    }
  } catch {}
}

// ── BOOT ──────────────────────────────────────────────────────────────────────

init();
loadStatus();
