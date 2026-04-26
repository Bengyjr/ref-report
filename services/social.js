const cron = require('node-cron');
const axios = require('axios');

const APP_URL = process.env.APP_URL || 'https://ref-report.fly.dev';

// ── POST TEMPLATES ─────────────────────────────────────────────────────────────

const posts = {
  gwPreview: (gwNumber, ref, teams) => ({
    text: `GW${gwNumber} Referee Preview 🔴\n\n${ref} is officiating ${teams}.\n\nHis stats this season:\n📊 Check the full breakdown before deadline → ${APP_URL}/app\n\n#FPL #EPL #FantasyPremierLeague #RefReport`,
  }),

  liverpoolPen: () => ({
    text: `Liverpool have received just 2 penalties all season 👀\n\nBrentford: 9\nChelsea: 8\nLiverpool: 2\n\nSame league. Same referees. Same rules.\n\n📊 Full penalty table → ${APP_URL}/app\n\n#FPL #EPL #LFC #PremierLeague #RefReport`,
  }),

  varImpact: () => ({
    text: `Chelsea: 7 VAR errors in their favour this season ✅\nLiverpool: 7 VAR errors against them ❌\n\nThe table is lying to you.\n\n📊 Full VAR impact tracker → ${APP_URL}/app\n\n#EPL #FPL #VAR #PremierLeague #RefReport`,
  }),

  strictRef: (ref, yellows) => ({
    text: `${ref} is averaging ${yellows} yellow cards per game this season 🟨\n\nThat's the highest in the Premier League.\n\nCheck who he's refereeing in your GW before deadline.\n\n📊 ${APP_URL}/app\n\n#FPL #EPL #PremierLeague #RefReport`,
  }),

  weeklyReminder: () => ({
    text: `FPL deadline is Thursday ⏰\n\nDo you know who's refereeing your captain's match?\n\n📊 Check Ref Report before you lock in → ${APP_URL}/app\n\n#FPL #FantasyPremierLeague #FPLTips #RefReport`,
  }),

  postMatch: (incident, ref) => ({
    text: `"${incident}" — ${ref} under the microscope again.\n\nHis full stats this season are on Ref Report.\n\n📊 ${APP_URL}/app\n\n#EPL #FPL #VAR #PremierLeague #RefReport`,
  })
};

// ── X (TWITTER) POSTER ────────────────────────────────────────────────────────

async function postToX(text) {
  if (!process.env.X_BEARER_TOKEN || !process.env.X_API_KEY || !process.env.X_API_SECRET ||
      !process.env.X_ACCESS_TOKEN || !process.env.X_ACCESS_SECRET) {
    console.log('[social/X] credentials not set — skipping');
    return null;
  }

  const OAuth = require('oauth-1.0a');
  const crypto = require('crypto');

  const oauth = OAuth({
    consumer: { key: process.env.X_API_KEY, secret: process.env.X_API_SECRET },
    signature_method: 'HMAC-SHA1',
    hash_function: (base, key) => crypto.createHmac('sha1', key).update(base).digest('base64')
  });

  const token = { key: process.env.X_ACCESS_TOKEN, secret: process.env.X_ACCESS_SECRET };
  const url = 'https://api.twitter.com/2/tweets';
  const authHeader = oauth.toHeader(oauth.authorize({ url, method: 'POST' }, token));

  try {
    const res = await axios.post(url, { text }, {
      headers: { ...authHeader, 'Content-Type': 'application/json' }
    });
    console.log(`[social/X] posted: ${res.data.data.id}`);
    return res.data.data.id;
  } catch (err) {
    console.error('[social/X] failed:', err.response?.data || err.message);
    return null;
  }
}

// ── SCHEDULED POSTS ───────────────────────────────────────────────────────────

function startSocialScheduler() {
  // Tuesday 10am — VAR impact post (midweek engagement)
  cron.schedule('0 10 * * 2', async () => {
    console.log('[social] posting VAR impact...');
    await postToX(posts.varImpact().text);
  }, { timezone: 'Europe/London' });

  // Wednesday 6pm — weekly penalty table post
  cron.schedule('0 18 * * 3', async () => {
    console.log('[social] posting Liverpool penalty post...');
    await postToX(posts.liverpoolPen().text);
  }, { timezone: 'Europe/London' });

  // Thursday 12pm — FPL deadline reminder
  cron.schedule('0 12 * * 4', async () => {
    console.log('[social] posting weekly deadline reminder...');
    await postToX(posts.weeklyReminder().text);
  }, { timezone: 'Europe/London' });

  // Saturday 9am — strict ref warning post
  cron.schedule('0 9 * * 6', async () => {
    console.log('[social] posting strict ref warning...');
    await postToX(posts.strictRef('Anthony Taylor', '4.11').text);
  }, { timezone: 'Europe/London' });

  console.log('[social] scheduler active — Tue/Wed/Thu/Sat auto-posts enabled');
}

// ── MANUAL TRIGGER ────────────────────────────────────────────────────────────

async function triggerPost(type, params = {}) {
  const template = posts[type];
  if (!template) return { error: `Unknown post type: ${type}` };
  const post = template(params.a, params.b, params.c);
  const id = await postToX(post.text);
  return { posted: !!id, id, text: post.text };
}

module.exports = { startSocialScheduler, triggerPost, posts };
