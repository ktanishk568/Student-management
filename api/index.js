const env = require('../src/config/env');
const { initDb } = require('../src/db/database');
const createApp = require('../src/app');

initDb(env.dbPath);

const app = createApp();

module.exports = app;
