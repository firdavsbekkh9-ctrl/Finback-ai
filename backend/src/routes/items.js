
import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { authRequired } from '../middleware/auth.js';
import { publicItemColumns } from '../utils/items.js';
import {
  findMatchesForItem,
  getCurrentUserMatches
} from '../services/matching.js';

const router = Router();

router.use(authRequired);

// Rasm manzilini tekshirish
const imageUrlSchema = z.string()
  .max(200)
  .regex(/^\/uploads\/[a-zA-Z0-9-]+\.(jpg|jpeg|png|webp)$/i)
  .nullable()
  .optional()
  .or(z.literal(''));

const createSchema = z.object({
  type: z.enum(['lost', 'found']),
  title: z.string().trim().min(3).max(160),
  category: z.string().trim().min(2).max(80),
  description: z.string().trim().min(8).max(2500),
  location: z.string().trim().min(2).max(180),
  eventDate: z.string().date().nullable().optional(),
  imageUrl: imageUrlSchema
});

// Mos e'lonlar
router.get('/matches', async (req, res, next) => {
  try {
    const data = await getCurrentUserMatches(req.user.id);

    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// Foydalanuvchining e'lonlari
router.get('/mine', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT ${publicItemColumns}
       FROM items i
       JOIN users u ON u.id = i.user_id
       WHERE i.user_id = $1
       ORDER BY i.created_at DESC`,
      [req.user.id]
    );

    res.json({ success: true, data: result.rows });
  } catch (error) {
    next(error);
  }
});

// Barcha e'lonlar va qidiruv
router.get('/', async (req, res, next) => {
  try {
    const type = req.query.type;
    const search = String(req.query.q || '').trim().slice(0, 100);

    if (type && !['lost', 'found'].includes(type)) {
      return res.status(400).json({
        success: false,
        message: 'type lost yoki found bo‘lishi kerak.'
      });
    }

    const values = [];
    const where = [`i.status = 'open'`];

    if (type) {
      values.push(type);
      where.push(`i.type = $${values.length}`);
    }

    if (search) {
      values.push(`%${search}%`);
      const n = values.length;

      where.push(`(
        i.title ILIKE $${n}
        OR i.category ILIKE $${n}
        OR i.description ILIKE $${n}
        OR i.location ILIKE $${n}
      )`);
    }

    const result = await pool.query(
      `SELECT ${publicItemColumns}
       FROM items i
       JOIN users u ON u.id = i.user_id
       WHERE ${where.join(' AND ')}
       ORDER BY i.created_at DESC
       LIMIT 100`,
      values
    );

    res.json({ success: true, data: result.rows });
  } catch (error) {
    next(error);
  }
});

// Yangi e'lon yaratish
router.post('/', async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'E’lon ma’lumotlarini tekshiring.',
        errors: parsed.error.flatten().fieldErrors
      });
    }

    const value = parsed.data;

    const result = await pool.query(
      `INSERT INTO items (
        user_id,
        type,
        title,
        category,
        description,
        location,
        event_date,
        image_url
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      RETURNING
        id,
        user_id AS "userId",
        type,
        title,
        category,
        description,
        location,
        event_date AS "eventDate",
        image_url AS "imageUrl",
        status,
        created_at AS "createdAt"`,
      [
        req.user.id,
        value.type,
        value.title,
        value.category,
        value.description,
        value.location,
        value.eventDate || null,
        value.imageUrl || null
      ]
    );

    res.status(201).json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
});

// Bitta e'longa mos buyumlar
router.get('/:id/matches', async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        message: 'ID noto‘g‘ri.'
      });
    }

    const result = await pool.query(
      `SELECT
        id,
        user_id AS "userId",
        type,
        title,
        category,
        description,
        location,
        event_date AS "eventDate",
        status
       FROM items
       WHERE id = $1`,
      [id]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        success: false,
        message: 'E’lon topilmadi.'
      });
    }

    const matches = await findMatchesForItem(result.rows[0]);

    res.json({ success: true, data: matches });
  } catch (error) {
    next(error);
  }
});

// E'lonni tahrirlash
router.patch('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        message: 'ID noto‘g‘ri.'
      });
    }

    const updateSchema = z.object({
      title: z.string().trim().min(3).max(160).optional(),
      category: z.string().trim().min(2).max(80).optional(),
      description: z.string().trim().min(8).max(2500).optional(),
      location: z.string().trim().min(2).max(180).optional(),
      eventDate: z.string().date().nullable().optional(),
      imageUrl: imageUrlSchema,
      status: z.enum(['open', 'resolved']).optional()
    });

    const parsed = updateSchema.safeParse(req.body);

    if (!parsed.success || !Object.keys(parsed.data || {}).length) {
      return res.status(400).json({
        success: false,
        message: 'Yangilash uchun ma’lumot noto‘g‘ri.',
        errors: parsed.error?.flatten().fieldErrors
      });
    }

    const columnMap = {
      title: 'title',
      category: 'category',
      description: 'description',
      location: 'location',
      eventDate: 'event_date',
      imageUrl: 'image_url',
      status: 'status'
    };

    const values = [req.user.id, id];
    const sets = [];

    for (const [key, value] of Object.entries(parsed.data)) {
      values.push(value);
      sets.push(`${columnMap[key]} = $${values.length}`);
    }

    sets.push('updated_at = NOW()');

    const result = await pool.query(
      `UPDATE items
       SET ${sets.join(', ')}
       WHERE user_id = $1 AND id = $2
       RETURNING
         id,
         type,
         title,
         category,
         description,
         location,
         event_date AS "eventDate",
         image_url AS "imageUrl",
         status,
         created_at AS "createdAt"`,
      values
    );

    if (!result.rowCount) {
      return res.status(404).json({
        success: false,
        message: 'E’lon topilmadi yoki sizga tegishli emas.'
      });
    }

    res.json({
      success: true,
      data: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
});

// E'lonni o'chirish
router.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        message: 'ID noto‘g‘ri.'
      });
    }

    const result = await pool.query(
      `DELETE FROM items
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [id, req.user.id]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        success: false,
        message: 'E’lon topilmadi yoki sizga tegishli emas.'
      });
    }

    res.json({
      success: true,
      message: 'E’lon o‘chirildi.'
    });
  } catch (error) {
    next(error);
  }
});

export default router;
