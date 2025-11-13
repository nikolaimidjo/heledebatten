/**
 * heleDEBATTEN - Automated Scheduler
 *
 * Kjører pipeline automatisk med node-cron
 * Standard: Hver 6. time (kan justeres)
 */

const cron = require('node-cron');
const { runDailyPipeline } = require('./scrape-and-cluster.js');
const fs = require('fs').promises;
const path = require('path');

const LOGS_DIR = path.join(__dirname, 'logs');

// ============================================
// CONFIGURATION
// ============================================

// Cron schedule: '0 */6 * * *' = Every 6 hours
// '0 * * * *' = Every hour
// '*/30 * * * *' = Every 30 minutes
const SCHEDULE = '0 */6 * * *'; // Every 6 hours

// ============================================
// LOGGING
// ============================================

async function ensureLogsDir() {
    try {
        await fs.mkdir(LOGS_DIR, { recursive: true });
    } catch (error) {
        // Directory exists
    }
}

async function writeSchedulerLog(message) {
    await ensureLogsDir();
    const date = new Date().toISOString().split('T')[0];
    const logFile = path.join(LOGS_DIR, `scheduler-${date}.log`);
    const timestamp = new Date().toISOString();
    await fs.appendFile(logFile, `[${timestamp}] ${message}\n`);
}

function log(message, emoji = 'ℹ️') {
    const timestamp = new Date().toISOString();
    console.log(`${emoji} [${timestamp}] ${message}`);
}

// ============================================
// PIPELINE RUNNER
// ============================================

let isRunning = false;
let lastRunTime = null;
let lastRunResult = null;

async function runScheduledPipeline() {
    if (isRunning) {
        log('Pipeline allerede i gang - hopper over denne kjøringen', '⏭️');
        await writeSchedulerLog('Skipped: Pipeline already running');
        return;
    }

    try {
        isRunning = true;
        log('⏰ SCHEDULED RUN - Starter pipeline...', '⏰');
        await writeSchedulerLog('Scheduled pipeline started');

        const result = await runDailyPipeline();

        lastRunTime = new Date();
        lastRunResult = result;

        log(`✅ Pipeline fullført: ${result.newArticles} nye artikler, ${result.newDebates} nye debatter`, '✅');
        await writeSchedulerLog(`Pipeline completed: ${result.newArticles} articles, ${result.newDebates} debates`);

    } catch (error) {
        log(`❌ Pipeline feilet: ${error.message}`, '❌');
        await writeSchedulerLog(`ERROR: ${error.message}`);

    } finally {
        isRunning = false;
    }
}

// ============================================
// SCHEDULER SETUP
// ============================================

async function startScheduler() {
    log('═══════════════════════════════════════', 'ℹ️');
    log('  heleDEBATTEN - SCHEDULER', 'ℹ️');
    log('═══════════════════════════════════════', 'ℹ️');
    log(`Tidsplan: ${SCHEDULE}`, 'ℹ️');
    log('(Hver 6. time)', 'ℹ️');
    log('═══════════════════════════════════════\n', 'ℹ️');

    await writeSchedulerLog('Scheduler started');

    // Schedule the job
    cron.schedule(SCHEDULE, async () => {
        await runScheduledPipeline();
    }, {
        scheduled: true,
        timezone: 'Europe/Oslo'
    });

    log('✅ Scheduler startet', '✅');
    log('⏰ Neste kjøring om 6 timer', '⏰');
    log('\nKjører første gang nå...\n', 'ℹ️');

    // Run immediately on startup
    await runScheduledPipeline();

    // Keep process alive and log status every hour
    setInterval(async () => {
        const now = new Date();
        const status = isRunning ? 'KJØRER' : 'VENTER';
        const lastRun = lastRunTime ? lastRunTime.toLocaleString('no-NO') : 'Aldri';

        log(`Status: ${status} | Siste kjøring: ${lastRun}`, 'ℹ️');

        if (lastRunResult) {
            log(`   Resultat: ${lastRunResult.newArticles} artikler, ${lastRunResult.newDebates} debatter`, 'ℹ️');
        }

        await writeSchedulerLog(`Status check: ${status}, last run: ${lastRun}`);
    }, 60 * 60 * 1000); // Every hour
}

// ============================================
// GRACEFUL SHUTDOWN
// ============================================

process.on('SIGINT', async () => {
    log('\n⚠️  Mottar SIGINT - avslutter grasiøst...', '⚠️');
    await writeSchedulerLog('Scheduler stopped (SIGINT)');

    if (isRunning) {
        log('⏳ Venter på at pipeline fullføres...', '⏳');
        // Wait for pipeline to finish (max 5 minutes)
        const timeout = setTimeout(() => {
            log('❌ Timeout - tvinger shutdown', '❌');
            process.exit(1);
        }, 5 * 60 * 1000);

        // Wait for isRunning to become false
        while (isRunning) {
            await new Promise(resolve => setTimeout(resolve, 1000));
        }

        clearTimeout(timeout);
    }

    log('✅ Scheduler avsluttet', '✅');
    process.exit(0);
});

process.on('SIGTERM', async () => {
    log('\n⚠️  Mottar SIGTERM - avslutter...', '⚠️');
    await writeSchedulerLog('Scheduler stopped (SIGTERM)');
    process.exit(0);
});

// ============================================
// START
// ============================================

startScheduler().catch(error => {
    log(`❌ Fatal error: ${error.message}`, '❌');
    writeSchedulerLog(`FATAL ERROR: ${error.message}`);
    process.exit(1);
});
