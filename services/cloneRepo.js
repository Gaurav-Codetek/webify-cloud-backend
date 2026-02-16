const simpleGit = require('simple-git');
const axios = require('axios');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');

async function getInstallationToken(appId, privateKey, installationId) {
    const payload = {
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + (10 * 60),
        iss: appId
    };
    const token = jwt.sign(payload, privateKey, { algorithm: 'RS256' });
    const url = `https://api.github.com/app/installations/${installationId}/access_tokens`;
    const res = await axios.post(url, {}, {
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json'
        }
    });
    return res.data.token;
}

module.exports = async function cloneRepo(repoFullName, installationId, username) {
    const privateKey = fs.readFileSync('/home/ubuntu/webify/backend/webify-deployer.pem', 'utf8');
    const installationToken = await getInstallationToken(process.env.GITHUB_APP_ID, privateKey, installationId);

    const cloneUrl = `https://x-access-token:${installationToken}@github.com/${repoFullName}.git`;
    const clonePath = path.join('/home/webify/users', username, repoFullName.split('/')[1]);

    fs.mkdirSync(clonePath, { recursive: true });
    const git = simpleGit();
    await git.clone(cloneUrl, clonePath);

    console.log(`Cloned repo ${repoFullName} for user ${username}`);
};
