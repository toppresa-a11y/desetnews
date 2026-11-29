export async function onRequest({request,env}){
const out=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
const kv=env.NEWS_KV;if(!kv)return out({error:'Недостъпно'},503);
const url=new URL(request.url),id=url.searchParams.get('article')||'';
if(!/^[a-f0-9]{64}$/.test(id))return out({error:'Невалидна статия'},400);
const key='comments:'+id;
try{
if(request.method==='GET')return out({comments:await kv.get(key,'json')||[]});
if(request.headers.get('Origin')!==url.origin)return out({error:'Невалидна заявка'},403);
if(request.method==='DELETE'){if(!env.ADMIN_PASSWORD||request.headers.get('Authorization')!=='Bearer '+env.ADMIN_PASSWORD)return out({error:'Няма достъп'},403);const cid=url.searchParams.get('id');const rows=await kv.get(key,'json')||[];await kv.put(key,JSON.stringify(rows.filter(c=>c.id!==cid)));return out({ok:true});}
if(request.method!=='POST')return out({},405);
const raw=await request.text();if(raw.length>6000)return out({error:'Твърде дълъг коментар'},413);
const d=JSON.parse(raw),name=String(d.name||'').trim(),body=String(d.body||'').trim();
if(d.website||!name||name.length>60||!body||body.length>1500||/https?:\/\//i.test(body))return out({error:'Въведи име и коментар до 1500 знака, без линкове.'},400);
const ip=request.headers.get('CF-Connecting-IP')||'unknown';const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ip)))).map(x=>x.toString(16).padStart(2,'0')).join('');
const rate='comment-rate:'+hash;if(await kv.get(rate))return out({error:'Изчакай една минута.'},429);
const rows=await kv.get(key,'json')||[];if(rows.length>=200)return out({error:'Достигнат лимит на коментарите.'},429);
await kv.put(rate,'1',{expirationTtl:60});rows.push({id:crypto.randomUUID(),name,body,at:Date.now()});await kv.put(key,JSON.stringify(rows));return out({comments:rows});
}catch(e){return out({error:'Коментарите временно са недостъпни. Опитай отново.'},503);}
}