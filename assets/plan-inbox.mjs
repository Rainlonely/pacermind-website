import {nextMonday, describe, sample} from "./plan-inbox-display.mjs";
const $ = id => document.getElementById(id);
const api="/plan-api/v1";
let signedIn=false, generated=null, busy=false, publicConfig=null;
let version="", pending=false, resume=null;
const hint="pm.inbox.legal";
function remember(value){try{if(value)localStorage.setItem(hint,value);else localStorage.removeItem(hint);}catch{}}
function known(){try{return version && localStorage.getItem(hint)===version;}catch{return false;}}
function controls(){
  $("apple").disabled=busy || !preparedSignin || (pending && !$("agree").checked);
  $("accept").disabled=busy || !$("agree").checked;
  $("agree").disabled=busy;
}
function showTerms(active,required){
  pending=required;
  $("agree").checked=false;
  $("agreement").hidden=!required;
  $("auth-actions").hidden=false;
  $("signin").hidden=active;
  $("apple").hidden=active;
  $("accept").hidden=!active;
  controls();
}
function closeTerms(){
  $("agree").checked=false;
  $("signin").hidden=$("agreement").hidden=$("auth-actions").hidden=true;
}
$("agree").onchange=controls;
const errText={agreement_required:"请先阅读并确认最新版协议。",sign_in_required:"请先登录，再试一次。",account_limit:"今天的转换次数已用完，明天再来。",daily_capacity:"今天的计划转换额度已用完。手动计划编辑器仍可用。",model_unavailable:"生成服务暂时不可用，请稍后再试。",not_available:"服务暂时不可用。",not_configured:"计划服务尚未开放。",disabled:"计划服务尚未开放。",plan_needs_clarification:"这次的安排没能准确转换。请明确每天的距离或时长；间歇也请写明组间休息。",invalid_request:"请选一个周一，并检查填写的内容。",apple_login_failed:"未能完成 Apple 登录，请再试一次。",challenge_expired:"这次登录已过期，请重新开始。",auth_limit:"登录尝试过于频繁，请稍后再试。"};
async function request(path,method="GET",body){
  const res=await fetch(api+path,{method,credentials:"same-origin",...(body===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});
  const out=await res.json().catch(()=>({error:"not_available"}));
  if(!res.ok) {
    if(res.status===428){
      version=out.legalVersion;remember(null);
      showTerms(signedIn,true);
    }
    if(res.status===401 && path!=="/auth/apple") setSession(false);
    throw Error(errText[out.error]??errText.not_available);
  }
  return out;
}
function setSession(active){signedIn=active;if(!active){pending=false;closeTerms();}$("signout").hidden=!active;}
function status(label){$("status").textContent=label;}
function waiting(flag){busy=flag;for(const id of ["generate","apple","send","signout","request","start","example","consent"]) $(id).disabled=flag;controls();}
function paint(gen){
  $("correction").hidden=true;
  $("request").removeAttribute("aria-invalid");
  generated=gen;$("days").replaceChildren(); $("empty").hidden=Boolean(gen); $("notice").hidden=!gen;
  $("send").hidden=!gen;$("copy").hidden=!gen;
  if(!gen)return;
  for(const [i,d] of gen.plan.days.entries()){
    const li=document.createElement("li"),date=document.createElement("time"),name=document.createElement("span");
    date.dateTime=d.date;date.textContent=d.date.slice(5)+" · "+["周一","周二","周三","周四","周五","周六","周日"][i];
    name.textContent=describe(d);li.append(date,name);$("days").append(li);
  }
  $("send").textContent="发送到 PacerMind";
}
async function generate(){
  if(busy || !$("composer").reportValidity())return;
  if(publicConfig?.loginOnly){
    if(!signedIn)showLogin();
    else status("Apple 登录成功。预发环境暂未启用 AI，填写的安排仍留在本页。");
    return;
  }
  if(!publicConfig?.processor){status(errText.not_configured);return;}
  if(!signedIn){showLogin();return;}
  resume=generate;
  if(pending){showTerms(true,true);return;}
  waiting(true);paint(null);status("正在转换跑步安排…");
  try{
    const out=await request("/plans/generate","POST",{text:$("request").value,startDate:$("start").value,shareConsent:$("consent").checked});
    if(out.question){
      $("correction").textContent="请在上方原文中补充或修改后，重新转换。"+out.question;
      $("correction").hidden=false;
      $("request").setAttribute("aria-invalid","true");
      status("");
      return;
    }
    if(!out.plan||!Array.isArray(out.workouts))throw Error(errText.not_available);
    paint(out);status("请确认预览符合你的原意，再发送。");
  }catch(e){status(e.message);if(!signedIn)showLogin();}
  finally{
    waiting(false);
    if(!$("correction").hidden)$("request").focus();
  }
}
$("start").value=nextMonday();
$("example").onclick=()=>{$("request").value=sample;paint(null);$("request").focus();};
$("request").oninput=() => paint(null);
$("start").oninput=() => paint(null);
$("composer").onsubmit=e=>{e.preventDefault();generate();};
$("accept").onclick=async()=>{
  if(busy||!signedIn||!pending||!$("agree").checked||!version)return;
  waiting(true);
  try{
    await request("/agreement","POST",{acceptVersion:version});
    remember(version);pending=false;closeTerms();status("协议已确认。");
  }catch(e){status(e.message);return;}finally{waiting(false);}
  if(resume)resume();
};
$("not-now").onclick=()=>{closeTerms();$("generate").focus();};
let preparedSignin=null, loadingSignin=null;
function showLogin(){
  showTerms(false,!known());
  if(!loadingSignin && !preparedSignin){
    $("apple").disabled=true;
    loadingSignin=Promise.all([request("/config"),request("/auth/challenge","POST",{})])
      .then(([cfg,ch])=>{
        if(!cfg.appleClientId||!cfg.redirectURI||!window.AppleID)throw Error(errText.not_configured);
        if(!cfg.legalVersion || cfg.legalVersion!==ch.legalVersion)throw Error(errText.not_available);
        if(version!==cfg.legalVersion){version=cfg.legalVersion;showTerms(false,!known());}
        window.AppleID.auth.init({scope:"name",clientId:cfg.appleClientId,redirectURI:cfg.redirectURI,state:ch.nonce,nonce:ch.nonce,usePopup:true});
        preparedSignin=ch.nonce;
      })
      .catch(e=>status(e.message))
      .finally(()=>{loadingSignin=null;controls();if(!preparedSignin)$("apple").disabled=pending&&!$("agree").checked;});
  }
}
$("apple").onclick=async()=>{
  if(busy)return;
  if(pending&&!$("agree").checked)return;
  if(!preparedSignin){showLogin();return;}
  const nonce=preparedSignin;preparedSignin=null;
  waiting(true);status("");
  try{
    const {authorization:a,user}=await window.AppleID.auth.signIn();
    if(!a||a.state!==nonce)throw Error(errText.apple_login_failed);
    const givenName=typeof user?.name?.firstName==="string" ? user.name.firstName.trim() : "";
    await request("/auth/apple","POST",{channel:"web",acceptVersion:pending?version:undefined,token:a.id_token,code:a.code,nonce,givenName:givenName||undefined});
    setSession(true);remember(version);pending=false;closeTerms();
  }catch(e){status(e?.message??errText.apple_login_failed);}
  finally{waiting(false);}
  if(signedIn)generate();else showLogin();
};
$("send").onclick=async()=>{
  if(!generated||busy)return;
  resume=$("send").onclick;
  if(signedIn&&pending){showTerms(true,true);return;}
  waiting(true);
  try{
    await request("/plans/inbox","POST",{workouts:generated.workouts,startDate:generated.plan.start_date});
    status("草稿已发送。用同一个 Apple 账号打开 PacerMind → 导入训练计划 → 接收跑步计划。");
    $("send").textContent="再次发送草稿";
  }catch(e){status(e.message);if(!signedIn)showLogin();}
  finally{waiting(false);}
};
$("copy").onclick=async()=>{
  if(!generated)return;
  try{await navigator.clipboard.writeText(JSON.stringify(generated.plan));status("已复制。可在 App 中手动导入。");}
  catch{status("无法写入剪贴板，请检查浏览器权限。");}
};
$("signout").onclick=async()=>{
  waiting(true);
  try{await request("/session","DELETE");setSession(false);paint(null);status("已退出登录。");}
  catch(e){status(e.message);}
  finally{waiting(false);}
};
request("/config").then(config=>{
  version=config.legalVersion;
  if(config.loginOnly){
    publicConfig=config;
    $("consent").required=false;
    $("consent").closest("label").hidden=true;
    $("generate").textContent="测试 Apple 登录";
    status("预发环境仅验证登录，不会发送训练安排或转换计划。");
    return;
  }
  if(typeof config.processor==="string" && config.processor.trim()){
    publicConfig=config;
    $("processor-label").textContent="我同意将这次填写的安排发送给 "+config.processor+" 进行格式转换。";
  }
}).catch(()=>{});
request("/session").then(session=>{
  if(busy||!$("auth-actions").hidden)return;
  setSession(true);version=session.legalVersion;
  pending=!session.accepted;
  if(pending)showTerms(true,true);else remember(version);
}).catch(()=>{});

