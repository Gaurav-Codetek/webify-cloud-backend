// routes/statusRoutes.js
const express = require('express');
const router = express.Router();
const { statusFetch } = require('../controllers/statusFetch.js');

router.post('/', statusFetch);

module.exports = router;
