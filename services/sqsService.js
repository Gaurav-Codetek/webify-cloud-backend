// services/sqsService.js
const { SQSClient, SendMessageCommand, ReceiveMessageCommand, DeleteMessageCommand } = require('@aws-sdk/client-sqs');
const { fromIni } = require('@aws-sdk/credential-provider-ini');
const dotenv = require('dotenv');
dotenv.config();

const sqsClient = new SQSClient({
  region: process.env.AWS_REGION,
  credentials: fromIni({profile:'default'}),
});

const QUEUE_URL = process.env.SQS_QUEUE_URL;

// Send a job to SQS queue
async function sendJobToQueue(messageBody) {
  const jobId = `job-${Date.now()}`; // unique job ID
  const payload = { jobId, ...messageBody };

  const params = {
    QueueUrl: QUEUE_URL,
    MessageBody: JSON.stringify(payload)
  };

  await sqsClient.send(new SendMessageCommand(params));
  return jobId; // return so we can save in DB
}

// Receive messages from SQS (worker)
async function receiveJobs(maxMessages = 5) {
  const params = {
    QueueUrl: QUEUE_URL,
    MaxNumberOfMessages: maxMessages,
    WaitTimeSeconds: 5
  };
  const command = new ReceiveMessageCommand(params);
  const response = await sqsClient.send(command);
  return response.Messages || [];
}

// Delete message from SQS after processing
async function deleteJob(receiptHandle) {
  const params = {
    QueueUrl: QUEUE_URL,
    ReceiptHandle: receiptHandle
  };
  const command = new DeleteMessageCommand(params);
  return sqsClient.send(command);
}

module.exports = { sendJobToQueue, receiveJobs, deleteJob };
