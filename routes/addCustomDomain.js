const express = require('express');
const router = express.Router();

const {
  createDomainRecord,
  updateDomainRecord, getDomainRecord, deleteDomainRecord
} = require('../services/dynamoService');

/**
 * CREATE DOMAIN
 * --------------------
 * Used when user adds a custom domain in Webify
 *
 * Body:
 * {
 *   "domain": "www.myapp.com",
 *   "expected_target": "app.webifyapi.in",
 *   "verification_type": "CNAME"
 * }
 */
router.post('/domain', async (req, res) => {
  try {
    const { domain, expected_target, verification_type } = req.body;

    if (!domain || !expected_target || !verification_type) {
      return res.status(400).json({
        error: 'domain, expected_target, and verification_type are required'
      });
    }

    const result = await createDomainRecord({
      domain,
      expected_target,
      verification_type
    });

    return res.status(200).json({
      message: 'Domain added successfully',
      data: result
    });

  } catch (err) {
    if (err.name === 'ConditionalCheckFailedException') {
      return res.status(409).json({
        error: 'Domain already exists'
      });
    }

    console.error('Create domain error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * UPDATE DOMAIN STATUS / VERIFICATION
 * ----------------------------------
 * Used by DNS verification worker
 *
 * Body:
 * {
 *   "domain": "www.myapp.com",
 *   "expected_target": "app.webifyapi.in",
 *   "verification_type": "CNAME",
 *   "status": "VERIFIED",
 *   "incrementRetry": true
 * }
 */
router.put('/domain', async (req, res) => {
  try {
    const {
      domain,
      expected_target,
      verification_type,
      status,
      incrementRetry = false
    } = req.body;

    if (!domain || !expected_target || !verification_type || !status) {
      return res.status(400).json({
        error: 'domain, expected_target, verification_type, and status are required'
      });
    }

    await updateDomainRecord({
      domain,
      expected_target,
      verification_type,
      status,
      incrementRetry
    });

    return res.status(200).json({
      message: 'Domain updated successfully'
    });

  } catch (err) {
    console.error('Update domain error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/domain/:domain', async (req, res) => {
    try {
        const domain = req.params.domain;

        const record = await getDomainRecord(domain);

        if (!record) {
            return res.status(404).json({
                error: 'Domain not found'
            });
        }

        return res.status(200).json(record);

    } catch (err) {
        console.error('Get domain error:', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * DELETE DOMAIN
 */
router.delete('/domain/:domain', async (req, res) => {
    try {
        const domain = req.params.domain;

        await deleteDomainRecord(domain);

        return res.status(200).json({
            message: 'Domain deleted successfully'
        });

    } catch (err) {
        if (err.name === 'ConditionalCheckFailedException') {
            return res.status(404).json({
                error: 'Domain not found'
            });
        }

        console.error('Delete domain error:', err);
        return res.status(500).json({ error: 'Internal server error' });
    }
});



module.exports = router;
