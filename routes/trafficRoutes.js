const express = require('express');
const router = express.Router();
const { getTrafficBySubdomain } = require('../services/dynamoService.js');

// GET /traffic/:subdomain
router.get('/:subdomain', async (req, res) => {
  try {
    const { subdomain } = req.params;
    const records = await getTrafficBySubdomain(subdomain);

    res.status(200).json({
      success: true,
      subdomain,
      count: records.length,
      records,
    });
  } catch (error) {
    console.error('❌ Error fetching traffic data:', error);
    res.status(500).json({ success: false, message: 'Internal Server Error' });
  }
});

module.exports = router;
