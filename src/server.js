const env = require('./config/env');
const { initDb } = require('./db/database');
const createApp = require('./app');

initDb(env.dbPath);

const app = createApp();

app.listen(env.port, () => {
  console.log(`Student Management System API running on http://localhost:${env.port}`);
});
