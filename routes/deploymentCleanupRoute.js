const express = require("express");
const { deleteARecord } = require("../services/cloudflareService");
const { deleteRecordsBySubdomain } = require("../services/dynamoService");
const {
  CloudWatchLogsClient,
  DeleteLogStreamCommand
} = require("@aws-sdk/client-cloudwatch-logs");

const router = express.Router();

const logsClient = new CloudWatchLogsClient({ region: "us-east-1" });
const LOG_GROUP = "/webify/build-logs";

/**
 * DELETE /api/cleanup/:subdomain
 * Deletes:
 *   - all DynamoDB records matching the subdomain
 *   - DNS A record from Cloudflare
 *   - CloudWatch log stream for that subdomain
 */
router.get("/:subdomain", async (req, res) => {
  const { subdomain } = req.params;

  try {
    console.log(`🧹 Starting cleanup for subdomain: ${subdomain}`);

    // Step 1: Delete from DynamoDB
    await deleteRecordsBySubdomain(subdomain);
    console.log(`✅ Deleted records from DynamoDB for ${subdomain}`);

    // Step 2: Delete Cloudflare DNS record
    const cloudflareResult = await deleteARecord(subdomain);
    console.log(`✅ Cloudflare deletion complete for ${subdomain}`);

    // Step 3: Delete CloudWatch Log Stream
    try {
      await logsClient.send(
        new DeleteLogStreamCommand({
          logGroupName: LOG_GROUP,
          logStreamName: subdomain
        })
      );
      console.log(`✅ CloudWatch log stream deleted for ${subdomain}`);
    } catch (cwErr) {
      if (cwErr.name === "ResourceNotFoundException") {
        console.log(`⚠️ No CloudWatch log stream found for ${subdomain}`);
      } else {
        console.error("❌ CloudWatch deletion error:", cwErr.message);
      }
    }

    res.status(200).json({
      message: `Cleanup completed for ${subdomain}`,
      cloudflare: cloudflareResult.message,
      cloudwatch: "Log stream deleted (if existed)"
    });
  } catch (err) {
    console.error("❌ Cleanup error:", err.message);
    res.status(500).json({
      error: "Cleanup failed",
      details: err.message
    });
  }
});

module.exports = router;
