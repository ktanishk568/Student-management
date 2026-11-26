const bcrypt = require('bcrypt');
const env = require('./config/env');
const { initDb, closeDb } = require('./db/database');

async function seed() {
  const db = initDb(env.dbPath);

  const adminPasswordHash = await bcrypt.hash('admin123', env.bcryptSaltRounds);
  const studentPasswordHash = await bcrypt.hash('student123', env.bcryptSaltRounds);

  db.prepare(
    `INSERT OR IGNORE INTO users (email, password_hash, role) VALUES (?, ?, ?)`
  ).run('admin@school.edu', adminPasswordHash, 'admin');

  db.prepare(
    `INSERT OR IGNORE INTO users (email, password_hash, role) VALUES (?, ?, ?)`
  ).run('student@school.edu', studentPasswordHash, 'student');

  const adminUser = db.prepare('SELECT id FROM users WHERE email = ?').get('admin@school.edu');

  const sampleStudents = [
    { name: 'Aaron', email: 'aaron@school.edu', age: 20, marks: 88.5, city: 'Mumbai', department: 'Computer Science' },
    { name: 'Ajeet', email: 'ajeet@school.edu', age: 22, marks: 74.0, city: 'Delhi', department: 'Mechanical' },
    { name: 'Aleck', email: 'aleck@school.edu', age: 19, marks: 93.0, city: 'Bangalore', department: 'Computer Science' },
    { name: 'Aman', email: 'aman@school.edu', age: 21, marks: 65.5, city: 'Mumbai', department: 'Electrical' },
    { name: 'Anjali', email: 'anjali@school.edu', age: 23, marks: 81.0, city: 'Pune', department: 'Civil' },
  ];

  const insertStudent = db.prepare(
    `INSERT OR IGNORE INTO students (name, email, age, marks, city, department, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  for (const s of sampleStudents) {
    insertStudent.run(s.name, s.email, s.age, s.marks, s.city, s.department, adminUser.id);
  }

  console.log('Database seeded successfully.');
  console.log('Sample users:');
  console.log('  Admin:   admin@school.edu / admin123');
  console.log('  Student: student@school.edu / student123');
  closeDb();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
