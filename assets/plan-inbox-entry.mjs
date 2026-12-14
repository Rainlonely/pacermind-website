const entry = document.getElementById("one-line-planner-entry");
if (entry) {
  let enabled = false;
  const render = () => {
    const lang = document.documentElement.lang.toLowerCase();
    const chinese = /^zh(?:-|$)/.test(lang);
    entry.textContent = /hant|tw|hk/.test(lang) ? "一句話排跑步計畫 ↗" : "一句话排跑步计划 ↗";
    entry.hidden = !(enabled && chinese);
    entry.style.display = entry.hidden ? "none" : "";
  };
  new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
  fetch("/plan-api/v1/config",{credentials:"omit",signal:AbortSignal.timeout(3000)})
    .then(r=>r.ok?r.json():null).then(config=>{enabled=config?.publicEntry===true;render();}).catch(()=>{});
}

