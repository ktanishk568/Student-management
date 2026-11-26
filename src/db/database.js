const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const env = require('../config/env');

let dbInstance = null;

function createSchema(db) {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'student')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      age INTEGER NOT NULL,
      marks REAL NOT NULL,
      city TEXT NOT NULL,
      department TEXT NOT NULL,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
    );
  `);
}

function seedDemoDataIfEmpty(db) {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (count > 0) return;

  const adminPasswordHash = bcrypt.hashSync('admin123', env.bcryptSaltRounds);
  const studentPasswordHash = bcrypt.hashSync('student123', env.bcryptSaltRounds);

  db.prepare('INSERT OR IGNORE INTO users (email, password_hash, role) VALUES (?, ?, ?)').run(
    'admin@school.edu',
    adminPasswordHash,
    'admin'
  );
  db.prepare('INSERT OR IGNORE INTO users (email, password_hash, role) VALUES (?, ?, ?)').run(
    'student@school.edu',
    studentPasswordHash,
    'student'
  );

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
}

function initDb(dbPath = env.dbPath) {
  if (dbInstance) {
    return dbInstance;
  }

  if (dbPath !== ':memory:') {
    const resolved = path.resolve(dbPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    dbInstance = new DatabaseSync(resolved);
  } else {
    dbInstance = new DatabaseSync(':memory:');
  }

  createSchema(dbInstance);

  if (process.env.VERCEL) {
    seedDemoDataIfEmpty(dbInstance);
  }

  return dbInstance;
}

function getDb() {
  if (!dbInstance) {
    return initDb();
  }
  return dbInstance;
}

function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

module.exports = {
  initDb,
  getDb,
  closeDb,
  seedDemoDataIfEmpty,
};
