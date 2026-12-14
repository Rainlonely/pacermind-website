// Local, synthetic browser test. Never points at the production site or Apple.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFile,mkdtemp,rm} from "node:fs/promises";
import {createServer} from "node:http";
import {join} from "node:path";
import {tmpdir} from "node:os";
const dir=await mkdtemp(join(tmpdir(),"pm-inbox-cdp-"));
const week=[0,1,2,3,4,5,6].map((i)=>({date:"2026-12-"+(21+i),rest:true}));
const work=(value)=>({kind:"work",metric:"distance",value});
const recovery={kind:"rest",metric:"time",value:2};
week[1]={date:week[1].date,workout:{title:"轻松跑",blocks:[{repeat:1,segments:[work(6)]}]}};
week[3]={date:week[3].date,workout:{title:"间歇跑",blocks:[{repeat:3,segments:[work(1),recovery]},{repeat:1,segments:[work(1)]}]}};
week[6]={date:week[6].date,workout:{title:"长距离",blocks:[{repeat:1,segments:[work(18)]}]}};
const fixturePlan={schema_version:"2.0",start_date:"2026-12-21",days:week};
let loginBody,accepted=false;
let stored=0, signed=false, typed="";
const types={".html":"text/html",".css":"text/css",".mjs":"application/javascript"};
const root=new URL("../",import.meta.url);
const server=createServer(async (req,res)=>{
  const path=new URL(req.url,"http://127.0.0.1").pathname;
  if(path.startsWith("/plan-api/v1/")){
    let body="";for await(const part of req)body+=part;
    let reply={};
    const p=path.slice("/plan-api/v1".length);
    if(p==="/session") { if(!signed)res.statusCode=401;else reply={signedIn:true,accepted,legalVersion:"test"}; }
    else if(p==="/config")reply={legalVersion:"test",appleClientId:"fixture",redirectURI:"https://example.invalid",processor:"测试模型"};
    else if(p==="/auth/challenge")reply={legalVersion:"test",nonce:"fixture"};
    else if(p==="/agreement"){accepted=JSON.parse(body).acceptVersion==="test";reply={accepted};}
    else if(p==="/auth/apple"){loginBody=JSON.parse(body);signed=true;accepted=true;reply={signedIn:true};}
    else if(p==="/plans/generate"){typed=JSON.parse(body).text;reply=typed==="周四跑间歇"?{question:"请写明组数。"}:{plan:fixturePlan,workouts:[{day:2,kind:"easy",value:6000,metric:"distance",reps:1}]};}
    else if(p==="/plans/inbox"){stored++;reply={id:"fake"};}
    else res.statusCode=404;
    res.setHeader("Content-Type","application/json");res.end(JSON.stringify(reply));return;
  }
  try{
    if(!/^\/(plan-inbox\.html|assets\/[\w./-]+)$/.test(path)) throw Error();
    let data=await readFile(new URL(path.slice(1),root),"utf8");
    if(path.endsWith(".html")) data=data.replace(/<script defer src="https:\/\/appleid[^>]+><\/script>/,
      "<script>window.AppleID={auth:{init(config){if(config.scope!=='name')throw Error('scope')},async signIn(){return {user:{name:{firstName:' Rain ',lastName:'Family'},email:'fake@example.invalid'},authorization:{state:'fixture',id_token:'mock',code:'mock'}}}}}</script>");
    res.setHeader("Content-Type",types[path.slice(path.lastIndexOf("."))]??"text/plain");
    res.end(data);
  }catch{res.statusCode=404;res.end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const chrome=spawn(process.env.CHROME??"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
 ["--headless=new","--no-first-run","--disable-background-networking","--remote-debugging-port=0","--user-data-dir="+dir,"about:blank"],{stdio:"ignore"});
let ws;
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(probe){
 for(let i=0;i<80;i++){try{const got=await probe();if(got)return got;}catch{} await wait(125);}
 throw Error("Timed out waiting for browser behavior");
}
try{
  const debug=await until(async()=>Number((await readFile(join(dir,"DevToolsActivePort"),"utf8")).split("\n")[0]));
  const tabs=await (await fetch("http://127.0.0.1:"+debug+"/json/list")).json();
  ws=new WebSocket(tabs.find(x=>x.type==="page").webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.onopen=resolve; ws.onerror=reject;});
  let seq=0;const pending=new Map();
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}};
  const call=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++seq; pending.set(id,m=>m.error?reject(m.error):resolve(m.result));ws.send(JSON.stringify({id,method,params}));
  });
  const js=async expression=>(await call("Runtime.evaluate",{expression,returnByValue:true})).result.value;
  await call("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await call("Page.navigate",{url:"http://127.0.0.1:"+server.address().port+"/plan-inbox.html"});
  await until(()=>js("!!document.querySelector('#composer') && !!document.querySelector('#start').value && document.querySelector('#processor-label').textContent.includes('测试模型')"));
  assert.equal(await js("document.documentElement.scrollWidth <= 390"),true);
  await js("document.querySelector('#example').click();document.querySelector('#consent').checked=true;document.querySelector('#generate').click()");
  await until(()=>js("!document.querySelector('#agreement').hidden"));
  assert.equal(await js("document.querySelector('#apple').disabled && !document.querySelector('#agree').checked"),true);
  await js("document.querySelector('#agree').click()");
  await until(()=>js("!document.querySelector('#apple').disabled"));
  assert.equal(stored,0);
  const initial=await js("document.querySelector('#request').value");
  await js("document.querySelector('#apple').click()");
  await until(()=>js("document.querySelector('#days').textContent.includes('6 公里')"));
  assert.deepEqual(loginBody,{acceptVersion:"test",channel:"web",token:"mock",code:"mock",nonce:"fixture",givenName:"Rain"});
  assert.equal(typed,initial);
  assert.equal(await js("document.querySelectorAll('#days li').length"),7);
  assert.match(await js("document.querySelector('#days').textContent"),/4 × 1 公里，组间 2 分钟/);
  assert.match(await js("document.querySelector('#days').textContent"),/18 公里/);
  assert.equal(stored,0);
  await js("document.querySelector('#send').click()");
  await until(()=>js("document.querySelector('#status').textContent.includes('草稿已发送')"));
  assert.equal(stored,1);
  await js("document.querySelector('#request').value='周四跑间歇';document.querySelector('#generate').click()");
  await until(()=>js("!document.querySelector('#correction').hidden"));
  assert.equal(await js("document.querySelector('#request').value"),"周四跑间歇");
  assert.equal(await js("document.querySelector('#send').hidden"),true);
  assert.equal(await js("document.querySelector('#copy').hidden"),true);
  assert.equal(await js("document.activeElement.id"),"request");
  assert.match(await js("document.querySelector('#correction').textContent"),/原文/);
  await js("document.querySelector('#example').click()");
  assert.equal(await js("document.querySelector('#correction').hidden"),true);
  accepted=false;
  await call("Page.reload");
  await until(()=>js("!!document.querySelector('#accept') && !document.querySelector('#accept').hidden"));
  assert.equal(await js("document.querySelector('#accept').disabled"),true);
  await js("document.querySelector('#agree').click();document.querySelector('#accept').click()");
  await until(()=>js("document.querySelector('#agreement').hidden"));
  assert.equal(accepted,true);
  assert.equal(await js("document.querySelector('#consent').checked"),false);
  assert.equal(stored,1);
  console.log("PASS mobile 390px: sample survives login; preview displays correct units, no save until Send");
  if(process.env.PM_SCREENSHOT){
    const screen=await call("Page.captureScreenshot",{format:"png",captureBeyondViewport:true});
    const {writeFile}=await import("node:fs/promises");
    await writeFile(process.env.PM_SCREENSHOT,Buffer.from(screen.data,"base64"));
  }
}finally{ws?.close();chrome.kill();server.close();await wait(400);await rm(dir,{recursive:true,force:true});}

