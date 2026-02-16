// routes/deployRoutes.js
const express = require('express');
const router = express.Router();
const { deployProject } = require('../controllers/deployController');

router.post('/', deployProject);

module.exports = router;
