import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import { z } from 'zod';
import { pool } from './db.js';
import { authRequired, adminRequired } from './middleware/auth.js';
import { matchScore } from './services/matching.js';

dotenv.config();
const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploads = path.resolve(__dirname, '../uploads');
const frontendDist = path.resolve(__dirname, '../../frontend/dist');
fs.mkdirSync(uploads,{recursive:true});
app.use(cors({ origin: process.env.CORS_ORIGIN || true }));
app.use(express.json({limit:'1mb'}));
app.use('/uploads', express.static(uploads));

const storage = multer.diskStorage({
  destination: (_,__,cb)=>cb(null,uploads),
  filename: (_,file,cb)=>cb(null,`${Date.now()}-${Math.random().toString(36).slice(2)}${path.extname(file.originalname).toLowerCase()}`)
});
const upload = multer({storage, limits:{fileSize:5*1024*1024}, fileFilter:(_,f,cb)=>cb(null,['image/jpeg','image/png','image/webp'].includes(f.mimetype))});
const asyncRoute = fn => (req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);

app.get('/api/health',(_,res)=>res.json({success:true,message:'FindBack AI API ishlayapti'}));

app.post('/api/auth/register',asyncRoute(async(req,res)=>{
  const p=z.object({name:z.string().trim().min(2).max(100),email:z.string().email(),password:z.string().min(6)}).parse(req.body);
  const hash=await bcrypt.hash(p.password,12);
  const q=await pool.query('INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) RETURNING id,name,email,role',[p.name,p.email.toLowerCase(),hash]);
  const user=q.rows[0], token=jwt.sign(user,process.env.JWT_SECRET,{expiresIn:'7d'});
  res.status(201).json({success:true,user,token});
}));
app.post('/api/auth/login',asyncRoute(async(req,res)=>{
  const p=z.object({email:z.string().email(),password:z.string().min(1)}).parse(req.body);
  const q=await pool.query('SELECT * FROM users WHERE email=$1',[p.email.toLowerCase()]);
  const row=q.rows[0];
  if(!row || !(await bcrypt.compare(p.password,row.password_hash))) return res.status(401).json({success:false,message:'Email yoki parol noto‘g‘ri.'});
  const user={id:row.id,name:row.name,email:row.email,role:row.role};
  res.json({success:true,user,token:jwt.sign(user,process.env.JWT_SECRET,{expiresIn:'7d'})});
}));
app.get('/api/auth/me',authRequired,asyncRoute(async(req,res)=>{
  const q=await pool.query('SELECT id,name,email,role FROM users WHERE id=$1',[req.user.id]);
  res.json({success:true,user:q.rows[0]});
}));

app.post('/api/uploads/image',authRequired,upload.single('image'),(req,res)=>{
  if(!req.file) return res.status(400).json({success:false,message:'JPG, PNG yoki WEBP rasm tanlang.'});
  res.json({success:true,imageUrl:`/uploads/${req.file.filename}`});
});

app.get('/api/items',asyncRoute(async(req,res)=>{
  const {q='',type='',category='',from='',to=''}=req.query;
  const vals=[], where=["i.status <> 'hidden'"];
  const add=(sql,v)=>{vals.push(v);where.push(sql.replace('?',`$${vals.length}`));};
  if(type) add('i.type = ?',type);
  if(category) add('i.category = ?',category);
  if(q) {
    vals.push(`%${q}%`);
    const n=vals.length;
    where.push(`(i.title ILIKE $${n} OR i.description ILIKE $${n} OR i.location ILIKE $${n})`);
  }
  if(from) add('i.event_date >= ?',from);
  if(to) add('i.event_date <= ?',to);
  const sql=`SELECT i.*,u.name AS owner_name FROM items i JOIN users u ON u.id=i.user_id WHERE ${where.join(' AND ')} ORDER BY i.created_at DESC`;
  const r=await pool.query(sql,vals);
  res.json({success:true,data:r.rows});
}));
app.get('/api/items/mine',authRequired,asyncRoute(async(req,res)=>{
  const r=await pool.query('SELECT i.*,u.name AS owner_name FROM items i JOIN users u ON u.id=i.user_id WHERE i.user_id=$1 ORDER BY i.created_at DESC',[req.user.id]);
  res.json({success:true,data:r.rows});
}));
app.post('/api/items',authRequired,asyncRoute(async(req,res)=>{
  const p=z.object({type:z.enum(['lost','found']),title:z.string().trim().min(2).max(160),category:z.string().min(2),description:z.string().min(3),location:z.string().min(2),eventDate:z.string().optional().nullable(),imageUrl:z.string().optional().nullable()}).parse(req.body);
  const r=await pool.query(`INSERT INTO items(user_id,type,title,category,description,location,event_date,image_url) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [req.user.id,p.type,p.title,p.category,p.description,p.location,p.eventDate||null,p.imageUrl||null]);
  res.status(201).json({success:true,data:r.rows[0]});
}));
app.patch('/api/items/:id',authRequired,asyncRoute(async(req,res)=>{
  const id=Number(req.params.id);
  const p=z.object({title:z.string().optional(),description:z.string().optional(),location:z.string().optional(),status:z.enum(['active','resolved']).optional()}).parse(req.body);
  const check=await pool.query('SELECT user_id FROM items WHERE id=$1',[id]);
  if(!check.rowCount) return res.status(404).json({success:false,message:'E’lon topilmadi.'});
  if(check.rows[0].user_id!==req.user.id && req.user.role!=='admin') return res.sendStatus(403);
  const allowed=['title','description','location','status'];
  const sets=[],vals=[];
  for(const key of allowed) if(p[key]!==undefined){vals.push(p[key]);sets.push(`${key}=$${vals.length}`);}
  if(!sets.length) return res.status(400).json({success:false,message:'O‘zgarish yuborilmadi.'});
  vals.push(id);
  const r=await pool.query(`UPDATE items SET ${sets.join(',')} WHERE id=$${vals.length} RETURNING *`,vals);
  res.json({success:true,data:r.rows[0]});
}));
app.delete('/api/items/:id',authRequired,asyncRoute(async(req,res)=>{
  const r=await pool.query('DELETE FROM items WHERE id=$1 AND (user_id=$2 OR $3=true) RETURNING id',[req.params.id,req.user.id,req.user.role==='admin']);
  if(!r.rowCount) return res.status(404).json({success:false,message:'E’lon topilmadi yoki ruxsat yo‘q.'});
  res.json({success:true});
}));
app.get('/api/items/matches',authRequired,asyncRoute(async(req,res)=>{
  const mine=await pool.query("SELECT * FROM items WHERE user_id=$1 AND type='lost' AND status='active'",[req.user.id]);
  const others=await pool.query("SELECT * FROM items WHERE user_id<>$1 AND type='found' AND status='active'",[req.user.id]);
  const results=[];
  for(const a of mine.rows) for(const b of others.rows){const score=matchScore(a,b);if(score>=20) results.push({item:b,score});}
  results.sort((a,b)=>b.score-a.score);
  res.json({success:true,data:results.slice(0,30)});
}));
app.get('/api/notifications',authRequired,asyncRoute(async(req,res)=>{
  const r=await pool.query('SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50',[req.user.id]);
  res.json({success:true,data:r.rows});
}));
app.patch('/api/notifications/:id/read',authRequired,asyncRoute(async(req,res)=>{
  await pool.query('UPDATE notifications SET is_read=true WHERE id=$1 AND user_id=$2',[req.params.id,req.user.id]);
  res.json({success:true});
}));
app.delete('/api/notifications/:id',authRequired,asyncRoute(async(req,res)=>{
  await pool.query('DELETE FROM notifications WHERE id=$1 AND user_id=$2',[req.params.id,req.user.id]);
  res.json({success:true});
}));
app.post('/api/reports',authRequired,asyncRoute(async(req,res)=>{
  const p=z.object({itemId:z.number(),reason:z.string().min(3).max(500)}).parse(req.body);
  await pool.query('INSERT INTO reports(item_id,reporter_id,reason) VALUES($1,$2,$3)',[p.itemId,req.user.id,p.reason]);
  res.status(201).json({success:true});
}));
app.get('/api/admin/stats',authRequired,adminRequired,asyncRoute(async(req,res)=>{
  const r=await pool.query(`SELECT (SELECT COUNT(*) FROM users)::int users,
    (SELECT COUNT(*) FROM items)::int items,
    (SELECT COUNT(*) FROM items WHERE type='lost')::int lost,
    (SELECT COUNT(*) FROM items WHERE type='found')::int found,
    (SELECT COUNT(*) FROM reports WHERE status='pending')::int pending_reports`);
  res.json({success:true,data:r.rows[0]});
}));
app.get('/api/admin/reports',authRequired,adminRequired,asyncRoute(async(req,res)=>{
  const r=await pool.query(`SELECT r.*,i.title,u.name reporter_name FROM reports r JOIN items i ON i.id=r.item_id JOIN users u ON u.id=r.reporter_id ORDER BY r.created_at DESC`);
  res.json({success:true,data:r.rows});
}));
app.patch('/api/admin/reports/:id',authRequired,adminRequired,asyncRoute(async(req,res)=>{
  const status=z.enum(['reviewed','dismissed']).parse(req.body.status);
  await pool.query('UPDATE reports SET status=$1 WHERE id=$2',[status,req.params.id]);
  res.json({success:true});
}));
app.get('/api/admin/items',authRequired,adminRequired,asyncRoute(async(req,res)=>{
  const r=await pool.query('SELECT i.*,u.name owner_name FROM items i JOIN users u ON u.id=i.user_id ORDER BY i.created_at DESC');
  res.json({success:true,data:r.rows});
}));
app.get('/api/admin/users',authRequired,adminRequired,asyncRoute(async(req,res)=>{
  const r=await pool.query('SELECT id,name,email,role,created_at FROM users ORDER BY created_at DESC');
  res.json({success:true,data:r.rows});
}));

if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*',(req,res)=>{
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
      return res.status(404).json({success:false,message:'Yo‘l topilmadi.'});
    }
    res.sendFile(path.join(frontendDist,'index.html'));
  });
}

app.use((err,req,res,next)=>{
  console.error(err);
  if(err instanceof z.ZodError) return res.status(400).json({success:false,message:err.issues[0]?.message||'Ma’lumot noto‘g‘ri.'});
  if(err.code==='23505') return res.status(409).json({success:false,message:'Bu email avval ro‘yxatdan o‘tgan.'});
  res.status(500).json({success:false,message:err.message||'Server xatosi.'});
});
const port=process.env.PORT||4000;
app.listen(port,()=>console.log(`FindBack AI: http://localhost:${port}`));
