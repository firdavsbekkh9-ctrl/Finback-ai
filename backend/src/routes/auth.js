import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { pool } from '../db.js';
import { config } from '../config.js';
import { authRequired } from '../middleware/auth.js';

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(255),
  password: z.string().min(8).max(100)
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1)
});

function createToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name },
    config.jwtSecret,
    { expiresIn: '7d' }
  );
}

router.post('/register', async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Ism, email yoki parol talabga mos emas.',
        errors: parsed.error.flatten().fieldErrors
      });
    }

    const { name, email, password } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const exists = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [normalizedEmail]
    );

    if (exists.rowCount) {
      return res.status(409).json({
        success: false,
        message: 'Bu email allaqachon ro‘yxatdan o‘tgan.'
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `INSERT INTO users(name, email, password_hash)
       VALUES($1, $2, $3)
       RETURNING id, name, email`,
      [name, normalizedEmail, passwordHash]
    );

    const user = result.rows[0];
    res.status(201).json({
      success: true,
      token: createToken(user),
      user
    });
  } catch (error) {
    next(error);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Email yoki parol noto‘g‘ri.'
      });
    }

    const result = await pool.query(
      'SELECT * FROM users WHERE email = $1',
      [parsed.data.email.toLowerCase()]
    );
    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(parsed.data.password, user.password_hash))) {
      return res.status(401).json({
        success: false,
        message: 'Email yoki parol noto‘g‘ri.'
      });
    }

    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email
    };

    res.json({
      success: true,
      token: createToken(safeUser),
      user: safeUser
    });
  } catch (error) {
    next(error);
  }
});

router.get('/me', authRequired, async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT id, name, email FROM users WHERE id = $1',
      [req.user.id]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        success: false,
        message: 'Foydalanuvchi topilmadi.'
      });
    }

    res.json({ success: true, user: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

export default router;
