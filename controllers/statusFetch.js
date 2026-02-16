const { getSubdomainStatus } = require('../services/dynamoService');

exports.statusFetch = async (req, res) => {
  try {
    const { subdomain } = req.body;

    if (!subdomain) {
      return res.status(400).json({ error: "Missing fields: subdomain" });
    }
    const result = await getSubdomainStatus(subdomain);
console.log(result[0].status)
    return res.status(200).json(result[0].status);
  } catch (error) {
    console.error("Deployment request failed:", error);
    res.status(500).json({ error: "Deployment request failed", details: error.message });
  }
};
