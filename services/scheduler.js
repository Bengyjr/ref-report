const cron = require('node-cron');
const { runUpdate } = require('./updater');

// Runs at 23:30 on Sat/Sun (after all match day fixtures finish)
// and 23:30 Mon/Wed/Thu to catch midweek + Bank Holiday fixtures
const SCHEDULE = '30 23 * * 0,1,3,4,6';

function start() {
  cron.schedule(SCHEDULE, async () => {
    console.log('[scheduler] match day update triggered');
    try {
      const ts = await runUpdate();
      if (ts) console.log(`[scheduler] update complete: ${ts}`);
    } catch (err) {
      console.error('[scheduler] update failed:', err.message);
    }
  }, { timezone: 'Europe/London' });

  console.log('[scheduler] live update cron active (Sat/Sun/Mon/Wed/Thu 23:30 London time)');
}

module.exports = { start };
