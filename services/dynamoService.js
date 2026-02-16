// services/dynamoService.js
const { DynamoDBClient, PutItemCommand, UpdateItemCommand, QueryCommand, DeleteItemCommand, GetItemCommand } = require('@aws-sdk/client-dynamodb');
const { fromIni } = require('@aws-sdk/credential-provider-ini');

const dotenv = require('dotenv');
dotenv.config();

const client = new DynamoDBClient({
    region: 'us-east-1',
    credentials: fromIni({ profile: 'default' }),
});

const TABLE_NAME = process.env.DEPLOYMENT_TABLE;
const TRAFFIC_TABLE = 'webify-traffic';
const DOMAIN_TABLE = 'dns-rec';
const crypto = require('crypto');

function generateProjectId() {
    return `proj_${crypto.randomBytes(6).toString('hex')}`;
}

async function saveDeploymentRecord(record) {
    const params = {
        TableName: TABLE_NAME,
        Item: {
            jobId: { S: record.jobId },
            repo_url: { S: record.repo_url },
            subdomain: { S: record.subdomain },
            framework: { S: record.framework },
            env: { S: record.env },
            status: { S: record.status },
            createdAt: { N: record.createdAt }
        }
    };

    await client.send(new PutItemCommand(params));
}

async function updateDeploymentStatus(jobId, status) {
    const params = {
        TableName: TABLE_NAME,
        Key: { jobId: { S: jobId } },
        UpdateExpression: 'SET #s = :s',
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: { ':s': { S: status } }
    };

    await client.send(new UpdateItemCommand(params));
}

async function updateEnv(subdomain, env, status) {
    const params = {
        TableName: TABLE_NAME,
        key: { subdomain: { S: subdomain } },
        UpdateExpression: 'SET #e = :e, #s = :s',
        ExpressionAttributeNames: { '#e': 'env', '#s': 'status' },
        ExpressionAttributeValues: { ':e': { S: env }, ':s': { S: status } }
    }

    await client.send(new UpdateItemCommand(params));
}

async function getSubdomainStatus(subdomain){
    const params = {
        TableName: TABLE_NAME,
        IndexName: "subdomain-index",
        KeyConditionExpression: "subdomain = :sd",
        ExpressionAttributeValues: { ":sd": { S: subdomain } },
    };
    console.log("getting status...");
    const data = await client.send(new QueryCommand(params));
    console.log(data.Items);
    return data.Items;
}

async function getTrafficBySubdomain(subdomain) {
  const params = {
    TableName: TRAFFIC_TABLE,
    KeyConditionExpression: 'subdomain = :sub',
    ExpressionAttributeValues: {
      ':sub': { S: `${subdomain}.webifyapi.in` },
    },
  };

  const data = await client.send(new QueryCommand(params));
  return data.Items || [];
}

async function deleteRecordsBySubdomain(subdomain) {
  try {
    // Step 1: Query all matching items using the subdomain-index
    const queryParams = {
      TableName: TABLE_NAME,
      IndexName: "subdomain-index",
      KeyConditionExpression: "subdomain = :sd",
      ExpressionAttributeValues: {
        ":sd": { S: subdomain },
      },
    };

    const queryResult = await client.send(new QueryCommand(queryParams));

    if (!queryResult.Items || queryResult.Items.length === 0) {
      console.log(`No records found for subdomain: ${subdomain}`);
      return;
    }

    console.log(`Found ${queryResult.Items.length} records for deletion.`);

    // Step 2: Delete each record (assuming jobId is the primary key)
    for (const item of queryResult.Items) {
      const deleteParams = {
        TableName: TABLE_NAME,
        Key: {
          jobId: { S: item.jobId.S },
        },
      };

      await client.send(new DeleteItemCommand(deleteParams));
      console.log(`Deleted record with jobId: ${item.jobId.S}`);
    }

    console.log(`✅ All records deleted for subdomain: ${subdomain}`);
  } catch (err) {
    console.error("❌ Error deleting records by subdomain:", err);
    throw err;
  }
}

async function createDomainRecord({ domain, expected_target, verification_type }) {
    const project_id = generateProjectId();
    const timestamp = Date.now();

    const params = {
        TableName: process.env.DOMAIN_TABLE,
        Item: {
            domain: { S: domain },                         // PK
            project_id: { S: project_id },
            expected_target: { S: expected_target },
            verification_type: { S: verification_type },   // CNAME | TXT | A
            status: { S: 'PENDING' },
            retry_count: { N: '0' },
            created_at: { N: timestamp.toString() },
            last_checked_at: { N: timestamp.toString() }
        },
        ConditionExpression: 'attribute_not_exists(#d)',
	ExpressionAttributeNames:{
		'#d': 'domain'
	}
    };

    await client.send(new PutItemCommand(params));

    return {
        domain,
        project_id,
        status: 'PENDING'
    };
}


async function updateDomainRecord({
    domain,
    expected_target,
    verification_type,
    status,
    incrementRetry = false
}) {
    const now = Date.now();

    let updateExpression = `
        SET expected_target = :et,
            verification_type = :vt,
            #s = :s,
            last_checked_at = :lc
    `;

    const expressionAttributeNames = {
        '#s': 'status'
    };

    const expressionAttributeValues = {
        ':et': { S: expected_target },
        ':vt': { S: verification_type },
        ':s': { S: status },
        ':lc': { N: now.toString() }
    };

    if (incrementRetry) {
        updateExpression += ', retry_count = retry_count + :r';
        expressionAttributeValues[':r'] = { N: '1' };
    }

    if (status === 'VERIFIED' || status === 'ACTIVE') {
        updateExpression += ', verified_at = :va';
        expressionAttributeValues[':va'] = { N: now.toString() };
    }

    const params = {
        TableName: process.env.DOMAIN_TABLE,
        Key: {
            domain: { S: domain }
        },
        UpdateExpression: updateExpression,
        ExpressionAttributeNames: expressionAttributeNames,
        ExpressionAttributeValues: expressionAttributeValues
    };

    await client.send(new UpdateItemCommand(params));
}

async function getDomainRecord(domain) {
    const params = {
        TableName: process.env.DOMAIN_TABLE,
        KeyConditionExpression: '#d = :domain',
        ExpressionAttributeNames: {
            '#d': 'domain'
        },
        ExpressionAttributeValues: {
            ':domain': { S: domain }
        }
    };

    const data = await client.send(new QueryCommand(params));

    if (!data.Items || data.Items.length === 0) {
        return null;
    }

    // If you expect ONE domain → ONE project, return first item
    const item = data.Items[0];

    return {
        domain: item.domain.S,
        project_id: item.project_id.S,
        expected_target: item.expected_target.S,
        verification_type: item.verification_type.S,
        status: item.status.S,
        retry_count: Number(item.retry_count.N),
        created_at: Number(item.created_at.N),
        last_checked_at: Number(item.last_checked_at.N),
        verified_at: item.verified_at ? Number(item.verified_at.N) : null
    };
}

async function deleteDomainRecord(domain) {
    const params = {
        TableName: process.env.DOMAIN_TABLE,
        Key: {
            domain: { S: domain }
        },
        ConditionExpression: 'attribute_exists(#d)',
        ExpressionAttributeNames: {
            '#d': 'domain'
        }
    };

    await client.send(new DeleteItemCommand(params));
}


module.exports = { saveDeploymentRecord, updateDeploymentStatus, updateEnv, getSubdomainStatus, getTrafficBySubdomain, deleteRecordsBySubdomain, createDomainRecord, updateDomainRecord, getDomainRecord, deleteDomainRecord };
