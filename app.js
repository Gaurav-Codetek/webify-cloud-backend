// app.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');

const deployRoutes = require('./routes/deployRoutes');
const statusRoutes = require('./routes/statusRoutes');
const trafficRoutes = require('./routes/trafficRoutes.js')
const deploymentCleanupRoute = require('./routes/deploymentCleanupRoute.js');
const {getSubdomainStatus} = require('./services/dynamoService.js');
const logsRouter = require("./routes/logs.js");
//const authRoutes = require('./routes/authRoutes');
//const webhookRoutes = require('./routes/webhookRoutes');
const domainRoutes = require('./routes/addCustomDomain.js')
const app = express();

//app.use(cors());
app.use(cors({ origin: "*" }));
app.use(express.json());

// Register routes
app.use('/deploy', deployRoutes);
//app.use('/auth', authRoutes);
//app.use('/webhook', webhookRoutes);
app.use('/traffic', trafficRoutes);
app.use('/delete', deploymentCleanupRoute);
app.use('/status', statusRoutes);
app.use("/logs", logsRouter);
// Add custom domain routes
app.use('/add', domainRoutes);
// Health check route

app.get('/', (req, res) => {
  res.send('✅ Webify Backend Running...');
});
module.exports = app;
