const { getDb } = require('../db/database');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_SORT_FIELDS = new Set(['id', 'name', 'age', 'marks', 'city', 'department', 'created_at']);

function formatStudent(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    age: row.age,
    marks: row.marks,
    city: row.city,
    department: row.department,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parsePositiveIntId(rawId) {
  const num = Number(rawId);
  if (!Number.isInteger(num) || num <= 0 || String(num) !== String(rawId).trim()) {
    return null;
  }
  return num;
}

function validateStudentPayload(body, { isPartial = false } = {}) {
  const payload = body && typeof body === 'object' ? body : {};
  const errors = [];
  const data = {};

  const has = (key) => Object.prototype.hasOwnProperty.call(payload, key);

  if (!isPartial || has('name')) {
    if (typeof payload.name !== 'string' || !payload.name.trim()) {
      errors.push('name must be a non-empty string.');
    } else {
      data.name = payload.name.trim();
    }
  }

  if (!isPartial || has('email')) {
    if (typeof payload.email !== 'string' || !EMAIL_REGEX.test(payload.email.trim())) {
      errors.push('email must be a valid email address.');
    } else {
      data.email = payload.email.trim().toLowerCase();
    }
  }

  if (!isPartial || has('age')) {
    const age = Number(payload.age);
    if (payload.age === '' || payload.age === null || !Number.isInteger(age) || age <= 0 || age > 150) {
      errors.push('age must be a positive integer between 1 and 150.');
    } else {
      data.age = age;
    }
  }

  if (!isPartial || has('marks')) {
    const marks = Number(payload.marks);
    if (payload.marks === '' || payload.marks === null || typeof payload.marks === 'boolean' || !Number.isFinite(marks) || marks < 0) {
      errors.push('marks must be a non-negative number.');
    } else {
      data.marks = marks;
    }
  }

  if (!isPartial || has('city')) {
    if (typeof payload.city !== 'string' || !payload.city.trim()) {
      errors.push('city must be a non-empty string.');
    } else {
      data.city = payload.city.trim();
    }
  }

  if (!isPartial || has('department')) {
    if (typeof payload.department !== 'string' || !payload.department.trim()) {
      errors.push('department must be a non-empty string.');
    } else {
      data.department = payload.department.trim();
    }
  }

  if (isPartial && Object.keys(data).length === 0 && errors.length === 0) {
    errors.push('Provide at least one field to update (name, email, age, marks, city, department).');
  }

  return { errors, data };
}

function parseNumberParam(value, name) {
  if (value === undefined) return { provided: false };
  const num = Number(value);
  if (String(value).trim() === '' || !Number.isFinite(num)) {
    return { provided: true, error: `${name} must be a valid number.` };
  }
  return { provided: true, value: num };
}

function createStudent(req, res, next) {
  try {
    const { errors, data } = validateStudentPayload(req.body, { isPartial: false });
    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' ') });
    }

    const db = getDb();
    const existing = db.prepare('SELECT id FROM students WHERE email = ?').get(data.email);
    if (existing) {
      return res.status(409).json({ error: 'A student with this email already exists.' });
    }

    const result = db
      .prepare(
        `INSERT INTO students (name, email, age, marks, city, department, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(data.name, data.email, data.age, data.marks, data.city, data.department, req.user.id);

    const created = db.prepare('SELECT * FROM students WHERE id = ?').get(result.lastInsertRowid);

    return res.status(201).json({
      message: 'Student created successfully.',
      student: formatStudent(created),
    });
  } catch (err) {
    return next(err);
  }
}

function getAllStudents(req, res, next) {
  try {
    const {
      city,
      department,
      search,
      minMarks,
      marksGt,
      marks_gt,
      minAge,
      maxAge,
      sortBy,
      order,
      sort,
    } = req.query;

    const conditions = [];
    const params = [];

    if (city !== undefined && String(city).trim() !== '') {
      conditions.push('LOWER(city) = LOWER(?)');
      params.push(String(city).trim());
    }

    if (department !== undefined && String(department).trim() !== '') {
      conditions.push('LOWER(department) = LOWER(?)');
      params.push(String(department).trim());
    }

    if (search !== undefined && String(search).trim() !== '') {
      const pattern = `%${String(search).trim()}%`;
      conditions.push('(name LIKE ? COLLATE NOCASE OR email LIKE ? COLLATE NOCASE OR city LIKE ? COLLATE NOCASE OR department LIKE ? COLLATE NOCASE)');
      params.push(pattern, pattern, pattern, pattern);
    }

    const rawMarksGt = minMarks ?? marksGt ?? marks_gt;
    const parsedMarksGt = parseNumberParam(rawMarksGt, 'minMarks');
    if (parsedMarksGt.error) {
      return res.status(400).json({ error: parsedMarksGt.error });
    }
    if (parsedMarksGt.provided) {
      conditions.push('marks > ?');
      params.push(parsedMarksGt.value);
    }

    const parsedMinAge = parseNumberParam(minAge, 'minAge');
    if (parsedMinAge.error) {
      return res.status(400).json({ error: parsedMinAge.error });
    }
    const parsedMaxAge = parseNumberParam(maxAge, 'maxAge');
    if (parsedMaxAge.error) {
      return res.status(400).json({ error: parsedMaxAge.error });
    }

    if (parsedMinAge.provided && parsedMaxAge.provided && parsedMinAge.value > parsedMaxAge.value) {
      return res.status(400).json({ error: 'minAge cannot be greater than maxAge.' });
    }

    if (parsedMinAge.provided) {
      conditions.push('age >= ?');
      params.push(parsedMinAge.value);
    }
    if (parsedMaxAge.provided) {
      conditions.push('age <= ?');
      params.push(parsedMaxAge.value);
    }

    let orderColumn = 'id';
    let orderDirection = 'ASC';

    if (sort !== undefined && String(sort).trim() !== '') {
      const rawSort = String(sort).trim();
      if (rawSort.includes(':')) {
        const [field, dir] = rawSort.split(':');
        orderColumn = field.trim();
        orderDirection = (dir || 'asc').trim().toUpperCase();
      } else if (rawSort.toLowerCase() === 'asc' || rawSort.toLowerCase() === 'desc') {
        orderColumn = 'marks';
        orderDirection = rawSort.toUpperCase();
      } else {
        orderColumn = rawSort;
      }
    }

    if (sortBy !== undefined && String(sortBy).trim() !== '') {
      orderColumn = String(sortBy).trim();
    }

    if (order !== undefined && String(order).trim() !== '') {
      orderDirection = String(order).trim().toUpperCase();
      if (sortBy === undefined && sort === undefined) {
        orderColumn = 'marks';
      }
    }

    if (!ALLOWED_SORT_FIELDS.has(orderColumn)) {
      return res.status(400).json({
        error: `Invalid sort field '${orderColumn}'. Allowed fields: ${Array.from(ALLOWED_SORT_FIELDS).join(', ')}.`,
      });
    }

    if (orderDirection !== 'ASC' && orderDirection !== 'DESC') {
      return res.status(400).json({ error: "Sort order must be 'asc' or 'desc'." });
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `SELECT * FROM students ${whereClause} ORDER BY ${orderColumn} ${orderDirection}, id ASC`;

    const db = getDb();
    const rows = db.prepare(sql).all(...params);
    const students = rows.map(formatStudent);

    return res.status(200).json({
      count: students.length,
      students,
    });
  } catch (err) {
    return next(err);
  }
}

function getStudentById(req, res, next) {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid student ID.' });
    }

    const db = getDb();
    const student = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
    if (!student) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    return res.status(200).json({ student: formatStudent(student) });
  } catch (err) {
    return next(err);
  }
}

function updateStudent(req, res, next) {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid student ID.' });
    }

    const db = getDb();
    const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const { errors, data } = validateStudentPayload(req.body, { isPartial: true });
    if (errors.length > 0) {
      return res.status(400).json({ error: errors.join(' ') });
    }

    if (data.email && data.email !== existing.email) {
      const duplicate = db
        .prepare('SELECT id FROM students WHERE email = ? AND id != ?')
        .get(data.email, id);
      if (duplicate) {
        return res.status(409).json({ error: 'Another student with this email already exists.' });
      }
    }

    const fields = Object.keys(data);
    const setClauses = fields.map((field) => `${field} = ?`);
    setClauses.push("updated_at = datetime('now')");
    const values = fields.map((field) => data[field]);
    values.push(id);

    db.prepare(`UPDATE students SET ${setClauses.join(', ')} WHERE id = ?`).run(...values);
    const updated = db.prepare('SELECT * FROM students WHERE id = ?').get(id);

    return res.status(200).json({
      message: 'Student updated successfully.',
      student: formatStudent(updated),
    });
  } catch (err) {
    return next(err);
  }
}

function deleteStudent(req, res, next) {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: 'Invalid student ID.' });
    }

    const db = getDb();
    const existing = db.prepare('SELECT * FROM students WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Student not found.' });
    }

    db.prepare('DELETE FROM students WHERE id = ?').run(id);

    return res.status(200).json({
      message: 'Student deleted successfully.',
      student: formatStudent(existing),
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createStudent,
  getAllStudents,
  getStudentById,
  updateStudent,
  deleteStudent,
};
