import {useEffect,useMemo,useState} from 'react';
import {LayoutDashboard,Search,Package,Plus,LogOut,Sparkles,Bell,ShieldCheck,MapPin,X,Filter,Trash2,CheckCircle2,Menu,AlertCircle} from 'lucide-react';

const categories=['Elektronika','Sumka va hamyon','Kalitlar','Hujjatlar','Kiyim','Aksessuar','Kitob va daftar','Boshqa'];
const api=async(path,token,options={})=>{
 const headers={...(options.body instanceof FormData?{}:{'Content-Type':'application/json'}),...(token?{Authorization:`Bearer ${token}`}:{})};
 const r=await fetch(`/api${path}`,{...options,headers});
 const data=await r.json().catch(()=>({message:'Server javobi noto‘g‘ri'}));
 if(!r.ok) throw new Error(data.message||'Xatolik yuz berdi');
 return data;
};
const dateText=d=>d?new Date(d).toLocaleDateString('uz-UZ'):'Sana ko‘rsatilmagan';
function App(){
 const [token,setToken]=useState(localStorage.getItem('findback_token')||'');
 const [user,setUser]=useState(null),[page,setPage]=useState('dashboard'),[items,setItems]=useState([]),[mine,setMine]=useState([]),[matches,setMatches]=useState([]),[notifications,setNotifications]=useState([]);
 const [query,setQuery]=useState(''),[type,setType]=useState(''),[category,setCategory]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState('');
 const [modal,setModal]=useState(false),[detail,setDetail]=useState(null),[authMode,setAuthMode]=useState('login'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [form,setForm]=useState({type:'lost',title:'',category:categories[0],description:'',location:'',eventDate:'',imageUrl:''});
 const [auth,setAuth]=useState({name:'',email:'',password:''});
 const [adminStats,setAdminStats]=useState(null),[adminItems,setAdminItems]=useState([]),[adminReports,setAdminReports]=useState([]);
 const [mobile,setMobile]=useState(false);
 async function load(){
  if(!token)return;
  try{
   const [all,m,mx,n]=await Promise.all([api('/items',token),api('/items/mine',token),api('/items/matches',token),api('/notifications',token)]);
   setItems(all.data);setMine(m.data);setMatches(mx.data);setNotifications(n.data);
  }catch(e){setError(e.message);}
 }
 useEffect(()=>{if(token){api('/auth/me',token).then(x=>setUser(x.user)).catch(()=>logout());}},[]);
 useEffect(()=>{if(token)load();},[token]);
 function logout(){localStorage.removeItem('findback_token');setToken('');setUser(null);setItems([]);setMine([]);}
 async function submitAuth(e){
  e.preventDefault();setBusy(true);setError('');
  try{const d=await api(`/auth/${authMode}`, '',{method:'POST',body:JSON.stringify(auth)});localStorage.setItem('findback_token',d.token);setToken(d.token);setUser(d.user);}
  catch(e){setError(e.message);}finally{setBusy(false);}
 }
 async function createItem(e){
  e.preventDefault();setBusy(true);setError('');
  try{await api('/items',token,{method:'POST',body:JSON.stringify(form)});setModal(false);setForm({type:'lost',title:'',category:categories[0],description:'',location:'',eventDate:'',imageUrl:''});setNotice('E’lon muvaffaqiyatli joylandi!');load();}
  catch(e){setError(e.message);}finally{setBusy(false);}
 }
 async function upload(e){
  const file=e.target.files?.[0];if(!file)return;
  const fd=new FormData();fd.append('image',file);
  try{const d=await api('/uploads/image',token,{method:'POST',body:fd});setForm(f=>({...f,imageUrl:d.imageUrl}));}
  catch(e){setError(e.message);}
 }
 async function removeItem(id){if(!confirm('E’lonni o‘chirmoqchimisiz?'))return;try{await api(`/items/${id}`,token,{method:'DELETE'});load();}catch(e){setError(e.message);}}
 async function resolveItem(id){try{await api(`/items/${id}`,token,{method:'PATCH',body:JSON.stringify({status:'resolved'})});load();}catch(e){setError(e.message);}}
 async function markRead(id){await api(`/notifications/${id}/read`,token,{method:'PATCH'});load();}
 async function openAdmin(){
  setPage('admin');
  try{const [s,i,r]=await Promise.all([api('/admin/stats',token),api('/admin/items',token),api('/admin/reports',token)]);setAdminStats(s.data);setAdminItems(i.data);setAdminReports(r.data);}
  catch(e){setError(e.message);}
 }
 const visible=useMemo(()=>items.filter(i=>(!type||i.type===type)&&(!category||i.category===category)&&(!from||String(i.event_date||'')>=from)&&(!to||String(i.event_date||'')<=to)&&(!query||`${i.title} ${i.description} ${i.location}`.toLowerCase().includes(query.toLowerCase()))),[items,type,category,from,to,query]);
 const lost=items.filter(i=>i.type==='lost').length,found=items.filter(i=>i.type==='found').length;
 if(!token||!user)return <div className="auth"><div className="auth-card"><div className="logo big">F<span>✦</span></div><p className="eyebrow">LOST & FOUND PLATFORM</p><h1>FindBack <em>AI</em></h1><p className="muted">Yo‘qolgan narsalar o‘z egasini topsin.</p><form onSubmit={submitAuth}>{authMode==='register'&&<input placeholder="Ismingiz" value={auth.name} onChange={e=>setAuth({...auth,name:e.target.value})} required/>}<input type="email" placeholder="Email" value={auth.email} onChange={e=>setAuth({...auth,email:e.target.value})} required/><input type="password" placeholder="Parol (kamida 6 belgi)" value={auth.password} onChange={e=>setAuth({...auth,password:e.target.value})} required/><button className="primary full" disabled={busy}>{busy?'Kuting...':authMode==='login'?'Kirish':'Ro‘yxatdan o‘tish'}</button></form>{error&&<p className="error">{error}</p>}<button className="link" onClick={()=>setAuthMode(authMode==='login'?'register':'login')}>{authMode==='login'?'Hisobingiz yo‘qmi? Ro‘yxatdan o‘ting':'Hisobingiz bormi? Kiring'}</button></div></div>;
 return <div className="shell">
  <aside className={`sidebar ${mobile?'show':''}`}><div className="brand"><div className="logo">F<span>✦</span></div><div><b>FindBack <em>AI</em></b><small>LOST & FOUND</small></div></div>
   <div className="navlabel">ASOSIY</div>
   {[['dashboard','Umumiy ko‘rinish',LayoutDashboard],['items','Barcha e’lonlar',Package],['matches','Smart Match',Sparkles],['mine','Mening e’lonlarim',Search],['notifications','Bildirishnomalar',Bell]].map(([id,label,Icon])=><button key={id} className={`nav ${page===id?'active':''}`} onClick={()=>{setPage(id);setMobile(false)}}><Icon size={18}/>{label}{id==='notifications'&&notifications.filter(n=>!n.is_read).length>0&&<i>{notifications.filter(n=>!n.is_read).length}</i>}</button>)}
   {user.role==='admin'&&<><div className="navlabel">BOSHQARUV</div><button className={`nav ${page==='admin'?'active':''}`} onClick={openAdmin}><ShieldCheck size={18}/>Admin panel</button></>}
   <div className="sidebottom"><div className="userbox"><div className="avatar">{user.name?.[0]?.toUpperCase()}</div><div><b>{user.name}</b><small>{user.role==='admin'?'Administrator':'Foydalanuvchi'}</small></div></div><button className="nav" onClick={logout}><LogOut size={18}/>Chiqish</button></div>
  </aside>
  <main className="main"><header><button className="iconbtn mobilemenu" onClick={()=>setMobile(!mobile)}><Menu/></button><div><p className="eyebrow">XUSH KELIBSIZ</p><h2>{({dashboard:'Umumiy ko‘rinish',items:'Barcha e’lonlar',matches:'Smart Match',mine:'Mening e’lonlarim',notifications:'Bildirishnomalar',admin:'Admin panel'})[page]}</h2></div><button className="primary" onClick={()=>setModal(true)}><Plus size={18}/> E’lon qo‘shish</button></header>
  {error&&<div className="alert"><AlertCircle size={17}/>{error}<button onClick={()=>setError('')}><X size={16}/></button></div>}
  {notice&&<div className="success">{notice}<button onClick={()=>setNotice('')}><X size={16}/></button></div>}
  {page==='dashboard'&&<><section className="hero"><div><span className="pill"><Sparkles size={14}/> AQILLI QIDIRUV PLATFORMASI</span><h1>Yo‘qolgan narsalar<br/><em>o‘z egasini topsin.</em></h1><p>Buyumingizni qidiring yoki topib olgan narsangiz haqida e’lon joylashtiring.</p><button className="primary" onClick={()=>setModal(true)}><Plus size={18}/> E’lon joylashtirish</button></div><div className="hero-art"><div className="orbit o1"></div><div className="orbit o2"></div><div className="floating"><Package size={48}/></div><Sparkles className="spark s1"/><Search className="spark s2"/></div></section>
  <section className="stats">{[['Jami e’lonlar',items.length,Package],['Yo‘qolgan',lost,Search],['Topilgan',found,CheckCircle2],['Mosliklar',matches.length,Sparkles]].map(([l,n,I])=><div className="stat" key={l}><div className="stat-icon"><I size={20}/></div><small>{l}</small><strong>{n}</strong></div>)}</section>
  <Section title="So‘nggi e’lonlar" action={()=>setPage('items')}/><div className="cards">{items.slice(0,4).map(i=><ItemCard key={i.id} item={i} onClick={()=>setDetail(i)}/>)}</div></>}
  {page==='items'&&<><div className="filters"><div className="searchbox"><Search size={18}/><input placeholder="Buyum yoki joylashuvni qidiring..." value={query} onChange={e=>setQuery(e.target.value)}/></div><select value={type} onChange={e=>setType(e.target.value)}><option value="">Barcha turlar</option><option value="lost">Yo‘qolgan</option><option value="found">Topilgan</option></select><select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Barcha kategoriyalar</option>{categories.map(c=><option>{c}</option>)}</select><input type="date" value={from} onChange={e=>setFrom(e.target.value)}/><input type="date" value={to} onChange={e=>setTo(e.target.value)}/><button className="secondary" onClick={()=>{setQuery('');setType('');setCategory('');setFrom('');setTo('')}}><Filter size={16}/> Tozalash</button></div><div className="cards">{visible.map(i=><ItemCard key={i.id} item={i} onClick={()=>setDetail(i)}/>)}</div>{!visible.length&&<Empty/>}</>}
  {page==='mine'&&<div className="cards">{mine.map(i=><ItemCard key={i.id} item={i} onClick={()=>setDetail(i)} mine onDelete={()=>removeItem(i.id)} onResolve={()=>resolveItem(i.id)}/>)}</div>}
  {page==='matches'&&<><div className="callout"><Sparkles/> Smart Match yo‘qolgan va topilgan e’lonlarni nom, tavsif va joylashuv bo‘yicha solishtiradi.</div>{matches.map(m=><div className="matchrow" key={m.item.id} onClick={()=>setDetail(m.item)}><div className="matchicon"><Sparkles/></div><div className="grow"><b>{m.item.title}</b><p>{m.item.category} · {m.item.location}</p></div><strong>{m.score}% moslik</strong><button className="secondary">Ko‘rish</button></div>)}{!matches.length&&<Empty text="Hozircha mos e’lon topilmadi. Yo‘qolgan e’loningizni joylashtiring."/>}</>}
  {page==='notifications'&&notifications.map(n=><div className={`notice ${n.is_read?'read':''}`} key={n.id}><Bell/><div className="grow"><b>{n.title}</b><p>{n.body}</p><small>{dateText(n.created_at)}</small></div>{!n.is_read&&<button className="secondary" onClick={()=>markRead(n.id)}>O‘qildi</button>}</div>)}
  {page==='admin'&&<><section className="stats">{Object.entries(adminStats||{}).map(([k,v])=><div className="stat"><small>{k}</small><strong>{v}</strong></div>)}</section><Section title="Barcha e’lonlar"/>{adminItems.map(i=><div className="matchrow"><div className="grow"><b>{i.title}</b><p>{i.owner_name} · {i.category}</p></div><button className="danger" onClick={()=>removeItem(i.id)}><Trash2 size={16}/></button></div>)}<Section title="Shikoyatlar"/>{adminReports.map(r=><div className="matchrow"><div className="grow"><b>{r.title}</b><p>{r.reason}</p></div><span>{r.status}</span></div>)}</>}
  </main>
  {detail&&<div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setDetail(null)}}><div className="dialog"><button className="close" onClick={()=>setDetail(null)}><X/></button>{detail.image_url&&<img className="detailimg" src={detail.image_url.startsWith('http')?detail.image_url:detail.image_url} /> }<span className={`tag ${detail.type}`}>{detail.type==='lost'?'YO‘QOLGAN':'TOPILGAN'}</span><h2>{detail.title}</h2><p>{detail.description}</p><p><b>Kategoriya:</b> {detail.category}</p><p><MapPin size={16}/> {detail.location}</p><p><b>Sana:</b> {dateText(detail.event_date)}</p><p><b>E’lon egasi:</b> {detail.owner_name||'Foydalanuvchi'}</p><button className="primary full" onClick={()=>setDetail(null)}>Yopish</button></div></div>}
  {modal&&<div className="overlay"><form className="dialog" onSubmit={createItem}><button type="button" className="close" onClick={()=>setModal(false)}><X/></button><p className="eyebrow">YANGI E’LON</p><h2>Buyum haqida ma’lumot</h2><label>E’lon turi<select value={form.type} onChange={e=>setForm({...form,type:e.target.value})}><option value="lost">Yo‘qotdim</option><option value="found">Topib oldim</option></select></label><label>Buyum nomi<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="Masalan: Qora hamyon"/></label><label>Kategoriya<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{categories.map(c=><option>{c}</option>)}</select></label><label>Tavsif<textarea required value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label><label>Joylashuv<input required value={form.location} onChange={e=>setForm({...form,location:e.target.value})} placeholder="Masalan: Guliston, markaz"/></label><label>Sana<input type="date" value={form.eventDate} onChange={e=>setForm({...form,eventDate:e.target.value})}/></label><label>Rasm<input type="file" accept="image/png,image/jpeg,image/webp" onChange={upload}/></label>{form.imageUrl&&<small>Rasm yuklandi ✓</small>}<button className="primary full" disabled={busy}>{busy?'Saqlanmoqda...':'E’lonni joylashtirish'}</button></form></div>}
 </div>;
}
function Section({title,action}){return <div className="sectionhead"><h3>{title}</h3>{action&&<button className="link" onClick={action}>Barchasini ko‘rish →</button>}</div>}
function ItemCard({item,onClick,mine,onDelete,onResolve}){return <article className="itemcard" onClick={onClick}><div className="itemvisual">{item.image_url?<img src={item.image_url}/>:<Package size={34}/>}<span className={`tag ${item.type}`}>{item.type==='lost'?'YO‘QOLGAN':'TOPILGAN'}</span></div><div className="itembody"><small>{item.category}</small><h3>{item.title}</h3><p>{item.description}</p><div className="location"><MapPin size={15}/>{item.location}</div><small>{dateText(item.event_date)}</small>{mine&&<div className="actions"><button className="secondary" onClick={e=>{e.stopPropagation();onResolve()}}>Hal qilindi</button><button className="danger" onClick={e=>{e.stopPropagation();onDelete()}}><Trash2 size={15}/></button></div>}</div></article>}
function Empty({text='Hozircha e’lonlar mavjud emas.'}){return <div className="empty"><Package size={32}/><b>{text}</b></div>}
export default App;
