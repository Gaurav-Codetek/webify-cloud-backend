const fetch = require("node-fetch");

const CLOUDFLARE_API_TOKEN = process.env.CLOUDFLARE_API_TOKEN; // API token with DNS edit rights
const ZONE_ID = process.env.CLOUDFLARE_ZONE_ID; // Your domain zone ID, e.g., "webifyapi.in"

/**
 * Delete a DNS A record for a specific subdomain from Cloudflare
 * @param {string} subdomain - The subdomain, e.g., 'user1'
 */
async function deleteARecord(subdomain) {
  const recordName = `${subdomain}.webifyapi.in`;

  // Step 1: Find the record by name
  const listRes = await fetch(
    `https://api.cloudflare.com/client/v4/zones/${ZONE_ID}/dns_records?type=A&name=${recordName}`,
    {
      headers: {
        Authorization: `Bearer ${CLOUDFLARE_API_TOKEN}`,
        "Content-Type": "application/json",
      },
    }
  );

  const listData = await listRes.json();

  if (!listData.success) {
    throw new Error("❌ Failed to list DNS records: " + JSON.stringify(listData.errors));
  }

  if (listData.result.length === 0) {
    console.log(`⚠️ No A record found for ${recordName}`);
    return { success: false, message: `Record not found for ${recordName}` };
  }

  // Step 2: Delete the record
  const recordId = listData.result[0].id;

  const deleteRes = await fetch(
    `https://api.cloudflare.com/client/v4/zones/${ZONE_ID}/dns_records/${recordId}`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${CLOUDFLARE_API_TOKEN}`,
        "Content-Type": "application/json",
      },
    }
  );

  const deleteData = await deleteRes.json();

  if (!deleteData.success) {
    throw new Error("❌ Failed to delete DNS record: " + JSON.stringify(deleteData.errors));
  }

  console.log(`🗑️ Deleted A record for ${recordName}`);
  return { success: true, message: `Deleted A record for ${recordName}` };
}

module.exports = { deleteARecord };
