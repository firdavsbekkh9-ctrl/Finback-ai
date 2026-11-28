# FindBack AI

Lost & Found platform built with React, Vite, Express and PostgreSQL.

## Requirements
- Node.js 20+
- PostgreSQL 15+

## Setup
1. Create a PostgreSQL database named `findback_ai`.
2. Run `backend/sql/schema.sql` in that database.
3. Copy `backend/.env.example` to `backend/.env` and update `DATABASE_URL` and `JWT_SECRET`.
4. In a terminal:
   - `cd backend`
   - `npm install`
   - `npm run dev`
5. In another terminal:
   - `cd frontend`
   - `npm install`
   - `npm run dev`
6. Open http://localhost:5173

## Create an admin
Register a normal account first. Then, using pgAdmin Query Tool while connected to `findback_ai`, run:
`UPDATE users SET role = 'admin' WHERE email = 'your-email@example.com';`

## Notes
Smart Match is a transparent text-similarity algorithm, not a generative AI model.
Images are uploaded to `backend/uploads`. Keep `.env` private.
