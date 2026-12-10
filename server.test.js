const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
test('JWT and Spot REST lifecycle',async()=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'spot-test-'));process.env.SPOT_DATA_DIR=folder;
 const app=require('./server');const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port;let token;
 const req=(url,method='GET',body)=>fetch(base+url,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});
 try{
 assert.equal((await req('/api/spots')).status,401);
 let r=await req('/api/auth/register','POST',{name:'Test User',email:'test@example.com',password:'Test12345'});assert.equal(r.status,201);const auth=await r.json();assert.ok(auth.user._id);assert.ok(!auth.user.passwordHash);
 assert.equal((await req('/api/auth/login','POST',{email:'test@example.com',password:'wrong'})).status,401);
 r=await req('/api/auth/login','POST',{email:'test@example.com',password:'Test12345'});assert.equal(r.status,200);token=(await r.json()).token;
 assert.equal((await req('/api/auth/me')).status,200);
 const spots=await (await req('/api/spots')).json();assert.equal(spots.length,3);
 const input={name:'Test spot',description:'Test description',category:'Nature',latitude:46.7,longitude:23.6,isFavorite:true};
 r=await req('/api/spots','POST',input);assert.equal(r.status,201);const saved=await r.json();assert.ok(saved._id&&saved.createdAt);
 assert.equal((await req('/api/spots/'+saved._id)).status,200);
 r=await req('/api/spots/'+saved._id,'PUT',{name:'Updated'});assert.equal(r.status,200);assert.equal((await r.json()).name,'Updated');
 assert.equal((await req('/api/spots/'+saved._id,'PUT',{latitude:100})).status,400);
 assert.equal((await req('/api/spots/'+saved._id,'DELETE')).status,204);
 const clientId='11111111-2222-4333-8444-555555555555';
 r=await req('/api/spots','POST',{...input,clientId});assert.equal(r.status,201);assert.equal((await r.json())._id,clientId);
 r=await req('/api/spots','POST',{...input,clientId,name:'Offline edited'});assert.equal(r.status,200);assert.equal((await r.json()).name,'Offline edited');
 const all=await (await req('/api/spots')).json();assert.equal(all.filter(s=>s._id===clientId).length,1);
 r=await req('/api/spots/'+clientId,'PUT',{name:'Edited again'});assert.equal(r.status,200);
 assert.equal((await req('/api/spots','POST',{...input,clientId:'invalid'})).status,400);
 } finally {await new Promise(r=>server.close(r));fs.rmSync(folder,{recursive:true,force:true});}
});
