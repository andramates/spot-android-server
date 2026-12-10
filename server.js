const express=require("express");
const jwt=require("jsonwebtoken");
const fs=require("node:fs");
const path=require("node:path");
const crypto=require("node:crypto");
const app=express();
const dir=process.env.SPOT_DATA_DIR||__dirname;
fs.mkdirSync(dir,{recursive:true});
const usersFile=path.join(dir,"users.json"), spotsFile=path.join(dir,"spots.json"), secretFile=path.join(dir,".jwt-secret");
function read(file){return JSON.parse(fs.readFileSync(file,"utf8"));}
function write(file,data){fs.writeFileSync(file+".tmp",JSON.stringify(data,null,2),{mode:0o600});fs.renameSync(file+".tmp",file);}
if(!fs.existsSync(usersFile))write(usersFile,[]);
if(!fs.existsSync(spotsFile))write(spotsFile,read(path.join(__dirname,"spots.json")));
if(!process.env.JWT_SECRET&&!fs.existsSync(secretFile))fs.writeFileSync(secretFile,crypto.randomBytes(32).toString("hex"),{mode:0o600});
const secret=process.env.JWT_SECRET||fs.readFileSync(secretFile,"utf8");
app.use(express.json({limit:"64kb"}));
const publicUser=({_id,name,email,createdAt})=>({_id,name,email,createdAt});
const issue=user=>({user:publicUser(user),token:jwt.sign({},secret,{algorithm:"HS256",subject:user._id,expiresIn:"1h"})});
const hash=(password,salt)=>crypto.scryptSync(password,salt,64).toString("hex");
function authenticate(req,res,next){try{const token=req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];const decoded=jwt.verify(token,secret,{algorithms:["HS256"]});const user=read(usersFile).find(u=>u._id===decoded.sub);if(!user)throw Error();req.user=publicUser(user);next();}catch{return res.status(401).json({message:"Invalid or expired token"});}}
app.get("/api/health",(_req,res)=>res.json({status:"UP",application:"Spot Backend"}));
app.get("/",(_req,res)=>res.json({message:"Spot Android server is running"}));
app.post("/api/auth/register",(req,res)=>{
 const {name,email,password}=req.body||{};
 if(typeof name!=="string"||name.trim().length<2||name.trim().length>100||typeof email!=="string"||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof password!=="string"||password.length<8||password.length>72)return res.status(400).json({message:"Invalid registration data"});
 const users=read(usersFile), normalized=email.toLowerCase();if(users.some(u=>u.email===normalized))return res.status(409).json({message:"Email already registered"});
 const salt=crypto.randomBytes(16).toString("hex");const user={_id:crypto.randomUUID(),name:name.trim(),email:normalized,createdAt:new Date().toISOString(),salt,passwordHash:hash(password,salt)};
 write(usersFile,[...users,user]);res.status(201).json(issue(user));
});
app.post("/api/auth/login",(req,res)=>{
 const {email,password}=req.body||{};if(typeof email!=="string"||typeof password!=="string"||password.length>72)return res.status(400).json({message:"Invalid login data"});
 const user=read(usersFile).find(u=>u.email===email.toLowerCase());if(!user||!crypto.timingSafeEqual(Buffer.from(user.passwordHash,"hex"),Buffer.from(hash(password,user.salt),"hex")))return res.status(401).json({message:"Invalid email or password"});
 res.json(issue(user));
});
app.get("/api/auth/me",authenticate,(req,res)=>res.json(req.user));
function validate(body){return body&&typeof body.name==="string"&&body.name.trim().length>=1&&body.name.trim().length<=100&&typeof body.description==="string"&&body.description.trim().length>=1&&body.description.trim().length<=1000&&typeof body.category==="string"&&body.category.trim().length>0&&Number.isFinite(body.latitude)&&Math.abs(body.latitude)<=90&&Number.isFinite(body.longitude)&&Math.abs(body.longitude)<=180&&typeof body.isFavorite==="boolean";}
function fields(x){return {name:x.name.trim(),description:x.description.trim(),category:x.category.trim(),latitude:x.latitude,longitude:x.longitude,isFavorite:x.isFavorite};}
app.use("/api/spots",authenticate);
app.get("/api/spots",(_req,res)=>res.json(read(spotsFile)));
app.get("/api/spots/:id",(req,res)=>{const spot=read(spotsFile).find(s=>s._id===req.params.id);if(!spot)return res.status(404).json({message:"Spot not found"});res.json(spot);});
app.post("/api/spots",(req,res)=>{const x=req.body;if(!validate(x))return res.status(400).json({message:"Invalid spot data"});const spots=read(spotsFile);
 const clientId=x.clientId;
 if(clientId!=null&&(typeof clientId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clientId)))return res.status(400).json({message:"Invalid client ID"});
 const existing=clientId&&spots.find(s=>s._id===clientId);
 if(existing){
   if(existing._createdBy!==req.user._id)return res.status(409).json({message:"ID conflict"});
   const updated={...existing,...fields(x)};
   write(spotsFile,spots.map(s=>s._id===clientId?updated:s));
   return res.json(updated);
 }
 const spot={_id:clientId||crypto.randomUUID(),...fields(x),createdAt:new Date().toISOString(),_createdBy:req.user._id};
 write(spotsFile,[...spots,spot]);res.status(201).json(spot);});
app.put("/api/spots/:id",(req,res)=>{const spots=read(spotsFile),index=spots.findIndex(s=>s._id===req.params.id);if(index<0)return res.status(404).json({message:"Spot not found"});const x={...spots[index],...req.body};if(!validate(x))return res.status(400).json({message:"Invalid spot data"});spots[index]={...spots[index],...fields(x)};write(spotsFile,spots);res.json(spots[index]);});
app.delete("/api/spots/:id",(req,res)=>{const spots=read(spotsFile),next=spots.filter(s=>s._id!==req.params.id);if(next.length===spots.length)return res.status(404).json({message:"Spot not found"});write(spotsFile,next);res.status(204).end();});
app.use((err,req,res,next)=>res.status(err.status||500).json({message:"Request failed"}));
if(require.main===module)app.listen(Number(process.env.PORT||3001),"127.0.0.1",()=>console.log("Spot backend running on port "+(process.env.PORT||3001)));
module.exports=app;
