const express = require("express");
const {
  CloudWatchLogsClient,
  GetLogEventsCommand
} = require("@aws-sdk/client-cloudwatch-logs");

const router = express.Router();

const logsClient = new CloudWatchLogsClient({ region: "us-east-1" });
const LOG_GROUP = "/webify/build-logs";

// GET /logs/:subdomain
router.get("/:subdomain", async (req, res) => {
  const { subdomain } = req.params;

  try {
    const data = await logsClient.send(
      new GetLogEventsCommand({
        logGroupName: LOG_GROUP,
        logStreamName: subdomain, // stream = subdomain
        startFromHead: false // latest first
      })
    );

    const logs = data.events.map(e => e.message);
    res.json({ success: true, logs });
  } catch (err) {
    console.error("Fetch logs error:", err);
    res.status(500).json({
      message: "Failed to fetch logs",
      error: err.message
    });
  }
});

module.exports = router;
