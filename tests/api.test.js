const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { initDb, getDb, closeDb } = require('../src/db/database');
const createApp = require('../src/createApp');

let server;
let baseUrl;

async function request(method, path, { body, token } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json();
  return { status: res.status, data };
}

describe('Student Management System API', () => {
  before(async () => {
    initDb(':memory:');
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    closeDb();
  });

  beforeEach(() => {
    const db = getDb();
    db.exec('DELETE FROM students; DELETE FROM users;');
  });

  describe('Frontend Dashboard & Health', () => {
    it('serves the web dashboard at / and health status at /health', async () => {
      const rootRes = await fetch(`${baseUrl}/`);
      assert.equal(rootRes.status, 200);
      const html = await rootRes.text();
      assert.ok(html.includes('Student Management System'));

      const healthRes = await request('GET', '/health');
      assert.equal(healthRes.status, 200);
      assert.equal(healthRes.data.status, 'ok');
    });
  });

  describe('Authentication & Password Hashing', () => {
    it('registers users with bcrypt-hashed passwords and logs in with JWT', async () => {
      const regAdmin = await request('POST', '/api/auth/register', {
        body: { email: 'admin@test.com', password: 'password123', role: 'admin' },
      });
      assert.equal(regAdmin.status, 201);
      assert.equal(regAdmin.data.user.email, 'admin@test.com');
      assert.equal(regAdmin.data.user.role, 'admin');
      assert.equal(regAdmin.data.user.password_hash, undefined);

      // Verify password stored in DB is hashed with bcrypt
      const dbUser = getDb()
        .prepare('SELECT password_hash FROM users WHERE email = ?')
        .get('admin@test.com');
      assert.ok(dbUser.password_hash.startsWith('$2'));
      assert.notEqual(dbUser.password_hash, 'password123');
      assert.equal(await bcrypt.compare('password123', dbUser.password_hash), true);

      // Duplicate registration returns 409
      const dup = await request('POST', '/api/auth/register', {
        body: { email: 'admin@test.com', password: 'password123', role: 'admin' },
      });
      assert.equal(dup.status, 409);

      // Login succeeds and returns JWT
      const loginRes = await request('POST', '/api/auth/login', {
        body: { email: 'admin@test.com', password: 'password123' },
      });
      assert.equal(loginRes.status, 200);
      assert.ok(loginRes.data.token);
      assert.equal(loginRes.data.user.role, 'admin');

      // Wrong password fails with 401
      const badLogin = await request('POST', '/api/auth/login', {
        body: { email: 'admin@test.com', password: 'wrongpassword' },
      });
      assert.equal(badLogin.status, 401);
    });

    it('protects student routes with JWT authentication middleware', async () => {
      const noToken = await request('GET', '/api/students');
      assert.equal(noToken.status, 401);

      const badToken = await request('GET', '/api/students', { token: 'invalid.jwt.token' });
      assert.equal(badToken.status, 401);
    });
  });

  describe('Role-Based Access Control (Admin vs Student)', () => {
    let adminToken;
    let studentToken;

    beforeEach(async () => {
      await request('POST', '/api/auth/register', {
        body: { email: 'admin@test.com', password: 'password123', role: 'admin' },
      });
      await request('POST', '/api/auth/register', {
        body: { email: 'student@test.com', password: 'password123', role: 'student' },
      });

      const adminLogin = await request('POST', '/api/auth/login', {
        body: { email: 'admin@test.com', password: 'password123' },
      });
      const studentLogin = await request('POST', '/api/auth/login', {
        body: { email: 'student@test.com', password: 'password123' },
      });

      adminToken = adminLogin.data.token;
      studentToken = studentLogin.data.token;
    });

    it('allows admin to create, read, update, and delete student records', async () => {
      const createRes = await request('POST', '/api/students', {
        token: adminToken,
        body: {
          name: 'Alice',
          email: 'alice@school.edu',
          age: 20,
          marks: 91,
          city: 'Mumbai',
          department: 'CS',
        },
      });
      assert.equal(createRes.status, 201);
      const studentId = createRes.data.student.id;
      assert.equal(createRes.data.student.name, 'Alice');

      const listRes = await request('GET', '/api/students', { token: adminToken });
      assert.equal(listRes.status, 200);
      assert.equal(listRes.data.count, 1);

      const getOneRes = await request('GET', `/api/students/${studentId}`, { token: adminToken });
      assert.equal(getOneRes.status, 200);
      assert.equal(getOneRes.data.student.email, 'alice@school.edu');

      const updateRes = await request('PUT', `/api/students/${studentId}`, {
        token: adminToken,
        body: { marks: 95.5, city: 'Pune' },
      });
      assert.equal(updateRes.status, 200);
      assert.equal(updateRes.data.student.marks, 95.5);
      assert.equal(updateRes.data.student.city, 'Pune');

      const deleteRes = await request('DELETE', `/api/students/${studentId}`, { token: adminToken });
      assert.equal(deleteRes.status, 200);

      const afterDelete = await request('GET', `/api/students/${studentId}`, { token: adminToken });
      assert.equal(afterDelete.status, 404);
    });

    it('allows student to view records but forbids create, update, and delete', async () => {
      const created = await request('POST', '/api/students', {
        token: adminToken,
        body: {
          name: 'Bob',
          email: 'bob@school.edu',
          age: 21,
          marks: 80,
          city: 'Delhi',
          department: 'IT',
        },
      });
      const studentId = created.data.student.id;

      // Student CAN view all and view by ID
      const listRes = await request('GET', '/api/students', { token: studentToken });
      assert.equal(listRes.status, 200);
      assert.equal(listRes.data.count, 1);

      const getOneRes = await request('GET', `/api/students/${studentId}`, { token: studentToken });
      assert.equal(getOneRes.status, 200);
      assert.equal(getOneRes.data.student.name, 'Bob');

      // Student CANNOT create, update, or delete
      const forbiddenCreate = await request('POST', '/api/students', {
        token: studentToken,
        body: {
          name: 'Eve',
          email: 'eve@school.edu',
          age: 22,
          marks: 70,
          city: 'Delhi',
          department: 'IT',
        },
      });
      assert.equal(forbiddenCreate.status, 403);

      const forbiddenUpdate = await request('PUT', `/api/students/${studentId}`, {
        token: studentToken,
        body: { marks: 100 },
      });
      assert.equal(forbiddenUpdate.status, 403);

      const forbiddenDelete = await request('DELETE', `/api/students/${studentId}`, {
        token: studentToken,
      });
      assert.equal(forbiddenDelete.status, 403);
    });
  });

  describe('Search, Filtering, and Sorting', () => {
    let studentToken;

    beforeEach(async () => {
      await request('POST', '/api/auth/register', {
        body: { email: 'admin@test.com', password: 'password123', role: 'admin' },
      });
      await request('POST', '/api/auth/register', {
        body: { email: 'viewer@test.com', password: 'password123', role: 'student' },
      });

      const adminLogin = await request('POST', '/api/auth/login', {
        body: { email: 'admin@test.com', password: 'password123' },
      });
      const studentLogin = await request('POST', '/api/auth/login', {
        body: { email: 'viewer@test.com', password: 'password123' },
      });

      const adminToken = adminLogin.data.token;
      studentToken = studentLogin.data.token;

      const seedStudents = [
        { name: 'Aaron', email: 'aaron@school.edu', age: 19, marks: 85, city: 'Mumbai', department: 'CS' },
        { name: 'Ajeet', email: 'ajeet@school.edu', age: 21, marks: 72, city: 'Delhi', department: 'Mechanical' },
        { name: 'Aleck', email: 'aleck@school.edu', age: 22, marks: 95, city: 'Mumbai', department: 'CS' },
        { name: 'Aman', email: 'aman@school.edu', age: 24, marks: 60, city: 'Pune', department: 'Electrical' },
        { name: 'Anjali', email: 'anjali@school.edu', age: 20, marks: 78, city: 'Delhi', department: 'CS' },
      ];

      for (const s of seedStudents) {
        await request('POST', '/api/students', { token: adminToken, body: s });
      }
    });

    it('filters students by city or department', async () => {
      const byCity = await request('GET', '/api/students?city=mumbai', { token: studentToken });
      assert.equal(byCity.status, 200);
      assert.deepEqual(byCity.data.students.map((s) => s.name), ['Aaron', 'Aleck']);

      const byDept = await request('GET', '/api/students?department=cs', { token: studentToken });
      assert.equal(byDept.status, 200);
      assert.deepEqual(byDept.data.students.map((s) => s.name), ['Aaron', 'Aleck', 'Anjali']);
    });

    it('retrieves students whose marks are greater than a specified value', async () => {
      const res = await request('GET', '/api/students?minMarks=78', { token: studentToken });
      assert.equal(res.status, 200);
      assert.deepEqual(res.data.students.map((s) => s.name), ['Aaron', 'Aleck']);
    });

    it('finds students within a given age range', async () => {
      const res = await request('GET', '/api/students?minAge=20&maxAge=22', { token: studentToken });
      assert.equal(res.status, 200);
      assert.deepEqual(res.data.students.map((s) => s.name), ['Ajeet', 'Aleck', 'Anjali']);
    });

    it('sorts students by marks in ascending and descending order', async () => {
      const asc = await request('GET', '/api/students?sortBy=marks&order=asc', { token: studentToken });
      assert.equal(asc.status, 200);
      assert.deepEqual(asc.data.students.map((s) => s.marks), [60, 72, 78, 85, 95]);

      const desc = await request('GET', '/api/students?sortBy=marks&order=desc', { token: studentToken });
      assert.equal(desc.status, 200);
      assert.deepEqual(desc.data.students.map((s) => s.marks), [95, 85, 78, 72, 60]);
    });

    it('combines filters and sorting cleanly and validates bad query params', async () => {
      const combined = await request(
        'GET',
        '/api/students?department=CS&minMarks=75&minAge=19&maxAge=22&sortBy=marks&order=desc',
        { token: studentToken }
      );
      assert.equal(combined.status, 200);
      assert.deepEqual(combined.data.students.map((s) => s.name), ['Aleck', 'Aaron', 'Anjali']);

      const badRange = await request('GET', '/api/students?minAge=25&maxAge=18', { token: studentToken });
      assert.equal(badRange.status, 400);
    });
  });

  describe('Validation & Error Handling', () => {
    let adminToken;

    beforeEach(async () => {
      await request('POST', '/api/auth/register', {
        body: { email: 'admin@test.com', password: 'password123', role: 'admin' },
      });
      const login = await request('POST', '/api/auth/login', {
        body: { email: 'admin@test.com', password: 'password123' },
      });
      adminToken = login.data.token;
    });

    it('rejects missing fields and duplicate student emails', async () => {
      const invalid = await request('POST', '/api/students', {
        token: adminToken,
        body: { name: 'Incomplete' },
      });
      assert.equal(invalid.status, 400);

      const first = await request('POST', '/api/students', {
        token: adminToken,
        body: {
          name: 'Sam',
          email: 'sam@school.edu',
          age: 20,
          marks: 80,
          city: 'Mumbai',
          department: 'CS',
        },
      });
      assert.equal(first.status, 201);

      const duplicate = await request('POST', '/api/students', {
        token: adminToken,
        body: {
          name: 'Sam 2',
          email: 'sam@school.edu',
          age: 21,
          marks: 85,
          city: 'Delhi',
          department: 'IT',
        },
      });
      assert.equal(duplicate.status, 409);
    });
  });
});
