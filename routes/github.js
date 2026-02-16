const express = require('express');
const router = express.Router();
const githubController = require('../controllers/githubController');

router.post('/events', githubController.handleWebhook);

module.exports = router;
