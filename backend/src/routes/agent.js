import { Router } from 'express';
import { z } from 'zod';
import { authRequired } from '../middleware/auth.js';
import { pool } from '../db.js';
import { runAgent } from '../services/agent.js';

const router = Router();
router.use(authRequired);

router.post('/chat', async (req, res, next) => {
  try {
    const parsed = z.object({
      message: z.string().trim().min(1).max(6000)
    }).safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Xabar 1–6000 belgi oralig‘ida bo‘lishi kerak.'
      });
    }

    const result = await runAgent(req.user.id, parsed.data.message);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
});

router.get('/history', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, role, content, created_at AS "createdAt"
       FROM messages WHERE user_id = $1
       ORDER BY created_at ASC LIMIT 100`,
      [req.user.id]
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    next(error);
  }
});

router.delete('/history', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM messages WHERE user_id = $1', [req.user.id]);
    res.json({ success: true, message: 'Suhbat tarixi tozalandi.' });
  } catch (error) {
    next(error);
  }
});

export default router;
