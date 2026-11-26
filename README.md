# Student Management System API

Backend REST API for managing student records with JWT authentication, `bcrypt` password hashing, role-based access control (RBAC), and search/filtering/sorting.

## Features

- **User Authentication**
  - Register (`POST /api/auth/register`) and log in (`POST /api/auth/login`) with email and password.
  - Passwords hashed with `bcrypt`.
  - JWT generated on login and verified by authentication middleware (`Authorization: Bearer <token>`).
- **Role-Based Access Control (Authorization)**
  - `admin`: Can create, view, update, and delete student records.
  - `student`: Can view student records (`GET`), cannot create, update, or delete (`403 Forbidden`).
- **Student Management**
  - Fields: `name`, `email`, `age`, `marks`, `city`, `department`.
  - Full CRUD endpoints with input validation and duplicate email protection.
- **Search, Filtering, and Sorting** (`GET /api/students`)
  - Filter by `city` or `department` (case-insensitive).
  - Retrieve students with marks strictly greater than a value (`minMarks`, `marksGt`, or `marks_gt`).
  - Filter by age range (`minAge` and/or `maxAge`).
  - General text search (`search`).
  - Sort by marks in ascending or descending order (`sortBy=marks&order=asc|desc`).

## Setup & Running

```bash
npm install
cp .env.example .env   # Optional: customize PORT, JWT_SECRET, DB_PATH
npm run seed           # Optional: populate sample admin/student accounts and students
npm start
```

Once running:
- **Web Dashboard:** `http://localhost:3000`
- **Health Check:** `http://localhost:3000/health`

Run automated tests:

```bash
npm test
```

You can also import [postman_collection.json](./postman_collection.json) into Postman to test all endpoints interactively.

## API Endpoints

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register a user (`email`, `password`, optional `role`: `admin` \| `student`) |
| `POST` | `/api/auth/login` | Public | Log in and receive a JWT |
| `POST` | `/api/students` | Admin | Add a student |
| `GET` | `/api/students` | Admin, Student | Get all students (supports filtering & sorting) |
| `GET` | `/api/students/:id` | Admin, Student | Get a student by ID |
| `PUT` | `/api/students/:id` | Admin | Update a student |
| `DELETE` | `/api/students/:id` | Admin | Delete a student |

### Query Parameters for `GET /api/students`

- `city` — Exact match (case-insensitive), e.g. `?city=Mumbai`
- `department` — Exact match (case-insensitive), e.g. `?department=Computer%20Science`
- `minMarks` (or `marksGt` / `marks_gt`) — Students with `marks > value`, e.g. `?minMarks=80`
- `minAge` / `maxAge` — Students within inclusive age range, e.g. `?minAge=18&maxAge=22`
- `search` — Substring match across `name`, `email`, `city`, `department`
- `sortBy` & `order` — Sort field and direction, e.g. `?sortBy=marks&order=desc` or `?sortBy=marks&order=asc`

## Seeded Demo Accounts (`npm run seed`)

- **Admin:** `admin@school.edu` / `admin123`
- **Student:** `student@school.edu` / `student123`
