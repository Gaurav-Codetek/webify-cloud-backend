const sqsService = require('../services/sqsService');
const dynamoService = require('../services/dynamoService');
const { spawn, exec } = require('child_process');
const fs = require('fs').promises;
const path = require('path');

console.log('👷 Webify concurrent deployment worker started...');

// 🧭 Helper: log progress with timestamp
function logStep(jobId, step, message) {
    const time = new Date().toISOString();
    console.log(`[${time}] [Job:${jobId}] ${step}: ${message}`);
}

// 🛠️ Helper: promisified exec for short commands (like git clone)
function execPromise(command, jobId, step) {
    return new Promise((resolve, reject) => {
        logStep(jobId, step, `Running command → ${command}`);
        exec(command, (error, stdout, stderr) => {
            if (error) {
                logStep(jobId, step, `❌ Error: ${error.message}`);
                return reject(error);
            }
            if (stdout) console.log(stdout.trim());
            if (stderr) console.warn(stderr.trim());
            resolve(stdout);
        });
    });
}

// 📦 Helper: live output for npm install & build
function runWithLiveLogs(cmd, args, cwd, jobId, step) {
    return new Promise((resolve, reject) => {
        logStep(jobId, step, `Starting → ${cmd} ${args.join(' ')}`);

        const child = spawn(cmd, args, { cwd, shell: true });

        child.stdout.on('data', (data) => {
            process.stdout.write(`[${jobId}] ${data}`);
        });

        child.stderr.on('data', (data) => {
            process.stderr.write(`[${jobId} ⚠️] ${data}`);
        });

        child.on('close', (code) => {
            if (code === 0) {
                logStep(jobId, step, '✅ Completed successfully');
                resolve();
            } else {
                reject(new Error(`${cmd} failed with exit code ${code}`));
            }
        });
    });
}

// 📁 Helper: ensure user folder exists
async function ensureUserDir(subdomain, jobId) {
    const userDir = path.join('/home/ubuntu/webify/users', subdomain);
    await fs.mkdir(userDir, { recursive: true });
    logStep(jobId, 'SETUP', `Ensured directory exists → ${userDir}`);
    return userDir;
}

// ⚙️ Main job processor
async function processJob(msg) {
    let job;
    try {
        job = JSON.parse(msg.Body);
    } catch (err) {
        console.error('❌ Invalid job JSON:', err);
        await sqsService.deleteJob(msg.ReceiptHandle);
        return;
    }

    if (!job.jobId || !job.repo_url || !job.subdomain || !job.framework) {
        console.error('❌ Missing fields in job:', job);
        await sqsService.deleteJob(msg.ReceiptHandle);
        return;
    }

    logStep(job.jobId, 'INIT', `🚀 Starting deployment for ${job.subdomain}`);

    try {
        // 1️⃣ Mark as "in progress"
        await dynamoService.saveDeploymentRecord({
            jobId: job.jobId,
            repo_url: job.repo_url,
            subdomain: job.subdomain,
            framework: job.framework,
            status: 'in_progress',
            createdAt: Date.now().toString()
        });
        logStep(job.jobId, 'DB', 'Deployment record saved in DynamoDB');

        // 2️⃣ Ensure folder exists
        const projectPath = await ensureUserDir(job.subdomain, job.jobId);

        // 3️⃣ Clone repo
        await execPromise(`git clone ${job.repo_url} ${projectPath}`, job.jobId, 'CLONE');
        logStep(job.jobId, 'CLONE', 'Repository cloned successfully');

        // 4️⃣ npm install with live logs
        await runWithLiveLogs('npm', ['install'], projectPath, job.jobId, 'INSTALL');

        // 5️⃣ npm run build with live logs
        await runWithLiveLogs('npm', ['run', 'build'], projectPath, job.jobId, 'BUILD');

        // 6️⃣ Mark success in DynamoDB
        await dynamoService.updateDeploymentStatus(job.jobId, 'success');
        logStep(job.jobId, 'COMPLETE', 'Deployment marked as successful ✅');
    } catch (err) {
        logStep(job.jobId, 'ERROR', `Deployment failed → ${err.message}`);
        await dynamoService.updateDeploymentStatus(job.jobId, 'failed');
    }

    // 7️⃣ Delete message from SQS
    await sqsService.deleteJob(msg.ReceiptHandle);
    logStep(job.jobId, 'CLEANUP', 'SQS message deleted');
}

// 🔁 Worker polling loop
async function startWorker() {
    try {
        const messages = await sqsService.receiveJobs(5);
        if (messages.length === 0) {
            console.log('⏳ No jobs found, waiting for next poll...');
        }

        // 🧩 Process all jobs concurrently (non-blocking)
        const jobPromises = messages.map((msg) => processJob(msg));

        await Promise.allSettled(jobPromises);
    } catch (err) {
        console.error('💥 Worker crashed:', err);
    } finally {
        setTimeout(startWorker, 3000);
    }
}

// 🚀 Start worker
startWorker();
