const verifySignature = require('../utils/verifySignature');
const cloneRepo = require('../services/cloneRepo');
const dynamoService = require('../services/dynamoService');

exports.handleWebhook = async (req, res) => {
    if (!verifySignature(req, process.env.GITHUB_SECRET)) {
        return res.status(401).send('Invalid signature');
    }

    const event = req.headers['x-github-event'];
    if (event === 'push') {
        const { repository, installation, pusher } = req.body;
        const repoFullName = repository.full_name;
        const installationId = installation.id;
        const username = pusher.name;

        // Store metadata in DynamoDB
        await dynamoService.saveDeployment({
            user: username,
            repo: repoFullName,
            installationId,
            status: 'queued',
            timestamp: Date.now()
        });

        // Clone the repo (Phase 2)
        await cloneRepo(repoFullName, installationId, username);

        return res.status(200).send('Webhook processed');
    }

    res.status(200).send('Event ignored');
};
