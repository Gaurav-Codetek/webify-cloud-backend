const sqsService = require('./services/sqsService');
require('dotenv').config();

async function testJob() {
    await sqsService.sendJobToQueue({
        user: 'your-github-username',
        repo: 'test-repo',
        installationId: 123456 // GitHub App installation ID for this repo
    });
    console.log('Test job queued');
}

testJob();
