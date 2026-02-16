require('dotenv').config();
const { SQSClient, SendMessageCommand, ReceiveMessageCommand } = require('@aws-sdk/client-sqs');

const sqsClient = new SQSClient({
  region: process.env.AWS_REGION, // just the region
  // no credentials here — EC2 role will be used automatically
});

const QUEUE_URL = process.env.SQS_QUEUE_URL;

async function testSQS() {
  try {
    // Send a test message
    const sendCommand = new SendMessageCommand({
      QueueUrl: QUEUE_URL,
      MessageBody: JSON.stringify({ test: 'hello from EC2' }),
    });
    const sendRes = await sqsClient.send(sendCommand);
    console.log('Message sent:', sendRes.MessageId);

    // Receive messages
    const receiveCommand = new ReceiveMessageCommand({
      QueueUrl: QUEUE_URL,
      MaxNumberOfMessages: 1,
      WaitTimeSeconds: 5,
    });
    const receiveRes = await sqsClient.send(receiveCommand);
    console.log('Messages received:', receiveRes.Messages);
  } catch (err) {
    console.error('Error:', err);
  }
}

testSQS();

