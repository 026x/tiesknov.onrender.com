const express=require('express'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const DIR=process.env.DATA_DIR||path.join(__dirname,'data');fs.mkdirSync(DIR,{recursive:true});
const FILE=path.join(DIR,'data.json');
let db=null;try{db=JSON.parse(fs.readFileSync(FILE))}catch(e){}
if(!db)db={secret:crypto.randomBytes(32).toString('hex'),users:[],articles:[],events:[],promos:[{id:'p1',code:'TIESKNOV08',pct:8}],site:{brand:'Tiesknov',banner:'Code TIESKNOV08 : 8 % de réduction sur ta commande'}};
const save=()=>fs.writeFileSync(FILE,JSON.stringify(db,null,1));
const hash=(p,s)=>crypto.scryptSync(p,s,32).toString('hex');
const str=(v,n)=>String(v||'').trim().slice(0,n);
function mk(email,name,pw,role,title){const salt=crypto.randomBytes(16).toString('hex');return{id:crypto.randomUUID(),email:email.toLowerCase(),name,role,title:title||'',color:'#c4c4c8',salt,hash:hash(pw,salt),banned:false}}
if(!db.users.some(u=>u.role==='founder')){
  const e=process.env.ADMIN_EMAIL,p=process.env.ADMIN_PASSWORD;
  if(!e||!p||p.length<8){console.error('Définis ADMIN_EMAIL et ADMIN_PASSWORD (8 caractères minimum) pour créer le premier fondateur.');process.exit(1)}
  db.users.push(mk(e,process.env.ADMIN_NAME||'Fondateur',p,'founder','Fondateur'));save();
}
const sign=s=>crypto.createHmac('sha256',db.secret).update(s).digest('hex');
function me(req){
  const m=/(?:^|; )s=([^;]+)/.exec(req.headers.cookie||'');if(!m)return null;
  const [id,exp,sig]=m[1].split('.');if(!sig||sig!==sign(id+'.'+exp)||+exp<Date.now())return null;
  const u=db.users.find(x=>x.id===id);return u&&!u.banned?u:null;
}
function login(req,res,u){
  const b=u.id+'.'+(Date.now()+7*864e5),https=req.secure||req.headers['x-forwarded-proto']==='https';
  res.setHeader('Set-Cookie','s='+b+'.'+sign(b)+'; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800'+(https?'; Secure':''));
}
const tries={};
function limited(req){const k=req.ip,n=Date.now();tries[k]=(tries[k]||[]).filter(t=>n-t<6e5);tries[k].push(n);return tries[k].length>15}
const app=express();app.set('trust proxy',1);app.use(express.json({limit:'50kb'}));
app.use((q,r,n)=>{if(process.env.NODE_ENV==='production'&&q.headers['x-forwarded-proto']==='http')return r.redirect(301,'https://'+q.headers.host+q.url);n()});
const pub=u=>({id:u.id,email:u.email,name:u.name,role:u.role,title:u.title,banned:u.banned});
app.get('/api/site',(q,r)=>r.json({site:db.site,articles:db.articles.slice().reverse(),events:db.events.slice().sort((a,b)=>a.date<b.date?-1:1),
  founders:db.users.filter(u=>u.role==='founder'&&!u.banned).map(u=>({name:u.name,role:u.title||'Fondateur',color:u.color}))}));
app.get('/api/me',(q,r)=>{const u=me(q);r.json(u?pub(u):null)});
app.post('/api/register',(q,r)=>{
  if(limited(q))return r.status(429).json({error:'Trop de tentatives, réessaie plus tard.'});
  const e=str(q.body.email,120).toLowerCase(),n=str(q.body.name,40),p=String(q.body.password||'');
  if(!/^\S+@\S+\.\S+$/.test(e)||!n||p.length<8)return r.status(400).json({error:'Email, nom et mot de passe (8 caractères minimum) requis.'});
  if(db.users.some(u=>u.email===e))return r.status(409).json({error:'Cet email a déjà un compte.'});
  const u=mk(e,n,p,'customer');db.users.push(u);save();login(q,r,u);r.json(pub(u));
});
app.post('/api/login',(q,r)=>{
  if(limited(q))return r.status(429).json({error:'Trop de tentatives, réessaie plus tard.'});
  const u=db.users.find(x=>x.email===str(q.body.email,120).toLowerCase());
  const ok=u&&crypto.timingSafeEqual(Buffer.from(hash(String(q.body.password||''),u.salt)),Buffer.from(u.hash));
  if(!ok)return r.status(401).json({error:'Email ou mot de passe incorrect.'});
  if(u.banned)return r.status(403).json({error:'Ce compte a été banni.'});
  login(q,r,u);r.json(pub(u));
});
app.post('/api/logout',(q,r)=>{r.setHeader('Set-Cookie','s=; HttpOnly; Path=/; Max-Age=0');r.json({ok:true})});
app.get('/api/promo',(q,r)=>{
  if(!me(q))return r.status(401).json({error:'Connecte-toi pour utiliser un code promo.'});
  const p=db.promos.find(x=>x.code===str(q.query.code,30).toUpperCase());
  p?r.json({pct:p.pct}):r.status(404).json({error:'Ce code n’est pas valide.'});
});
const adm=(q,r,n)=>{const u=me(q);if(!u||u.role!=='founder')return r.status(403).json({error:'Réservé aux fondateurs.'});q.u=u;n()};
app.get('/api/admin/data',adm,(q,r)=>r.json({site:db.site,articles:db.articles,events:db.events,promos:db.promos,users:db.users.map(pub),me:q.u.id}));
app.post('/api/admin/site',adm,(q,r)=>{db.site={brand:str(q.body.brand,30)||'Tiesknov',banner:str(q.body.banner,160)};save();r.json(db.site)});
const K={
  articles:b=>({title:str(b.title,120),body:str(b.body,5000),date:new Date().toISOString().slice(0,10)}),
  events:b=>({title:str(b.title,120),date:str(b.date,10),place:str(b.place,120),desc:str(b.desc,1000)}),
  promos:b=>({code:str(b.code,30).toUpperCase().replace(/\s/g,''),pct:Math.min(90,Math.max(1,parseInt(b.pct)||0))})};
for(const k of Object.keys(K)){
  app.post('/api/admin/'+k,adm,(q,r)=>{
    const o=K[k](q.body);if(!(o.title||o.code))return r.status(400).json({error:'Champ principal manquant.'});
    if(k==='promos'&&db.promos.some(p=>p.code===o.code))return r.status(409).json({error:'Ce code existe déjà.'});
    o.id=crypto.randomUUID();db[k].push(o);save();r.json(o)});
  app.delete('/api/admin/'+k+'/:id',adm,(q,r)=>{db[k]=db[k].filter(x=>x.id!==q.params.id);save();r.json({ok:true})});
}
app.post('/api/admin/ban',adm,(q,r)=>{
  const u=db.users.find(x=>x.id===q.body.id);
  if(!u||u.role==='founder')return r.status(400).json({error:'Impossible de bannir ce compte (retire d’abord son rôle de fondateur).'});
  u.banned=!!q.body.banned;save();r.json(pub(u));
});
app.post('/api/admin/founders',adm,(q,r)=>{
  const e=str(q.body.email,120).toLowerCase(),t=str(q.body.title,60)||'Cofondateur';let u=db.users.find(x=>x.email===e);
  if(u){u.role='founder';u.title=t;u.banned=false}
  else{const n=str(q.body.name,40),p=String(q.body.password||'');if(!/^\S+@\S+\.\S+$/.test(e)||!n||p.length<8)return r.status(400).json({error:'Email, nom et mot de passe (8 caractères minimum) requis.'});u=mk(e,n,p,'founder',t);db.users.push(u)}
  save();r.json(pub(u));
});
app.delete('/api/admin/founders/:id',adm,(q,r)=>{
  const u=db.users.find(x=>x.id===q.params.id);if(!u||u.id===q.u.id)return r.status(400).json({error:'Tu ne peux pas te retirer toi-même.'});
  u.role='customer';save();r.json({ok:true});
});
app.get('/admin',(q,r)=>r.sendFile(path.join(__dirname,'public','admin.html')));
app.use(express.static(path.join(__dirname,'public')));
app.listen(process.env.PORT||3000,()=>console.log('Tiesknov en ligne sur le port '+(process.env.PORT||3000)));
