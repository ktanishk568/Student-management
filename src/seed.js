const env = require('./config/env');
const { initDb, closeDb, seedDemoDataIfEmpty } = require('./db/database');

function seed() {
  const db = initDb(env.dbPath);
  seedDemoDataIfEmpty(db);
  console.log('Database seeded successfully.');
  console.log('Sample users:');
  console.log('  Admin:   admin@school.edu / admin123');
  console.log('  Student: student@school.edu / student123');
  closeDb();
}

seed();
