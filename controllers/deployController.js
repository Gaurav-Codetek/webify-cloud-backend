// controllers/deployController.js
const { sendJobToQueue } = require('../services/sqsService');
const { saveDeploymentRecord } = require('../services/dynamoService');
const { v4: uuidv4 } = require('uuid');
const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");

const s3 = new S3Client({ region: "us-east-1" });

async function sendStartSignalToS3(subdomain) {
  const timestamp = new Date().toISOString();
  const key = `start-heartbeats/${timestamp.replace(/[:.]/g, "-")}.json`;

  const body = {
    timestamp,
    trigger: "deployment-requested",
    subdomain
  };

  try {
    await s3.send(
      new PutObjectCommand({
        Bucket: "webify-dep",
        Key: key,
        Body: JSON.stringify(body, null, 2),
        ContentType: "application/json"
      })
    );

    console.log(`📤 Start heartbeat uploaded → s3://webify-dep/${key}`);
  } catch (err) {
    console.error("❌ Failed to send start-heartbeat:", err.message);
  }
}

exports.deployProject = async (req, res) => {
  try {
    const { repo_url, subdomain, framework, env } = req.body;

    if (!repo_url || !subdomain || !framework) {
      return res.status(400).json({ error: "Missing fields: repo_url, subdomain, framework or env" });
  }
    // Create a new job in SQS
    const jobId = await sendJobToQueue({repo_url, subdomain, framework, env});

    // Save initial deployment record
    await saveDeploymentRecord({
      jobId,
      repo_url,
      subdomain,
      framework,
      env,
      status: 'queued',
      createdAt: Date.now().toString()
    });
    await sendStartSignalToS3(subdomain);

    return res.status(200).json({ message: "Deployment request queued", jobId });
  } catch (error) {
    console.error("Deployment request failed:", error);
    res.status(500).json({ error: "Deployment request failed", details: error.message });
  }
};
