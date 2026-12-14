export const sample="周一休息，周二 6 公里轻松跑，周四 4×1 公里间歇、组间休息 2 分钟，周日 18 公里长跑";
export function nextMonday(now=new Date()){
  const d=new Date(now.getFullYear(),now.getMonth(),now.getDate(),12);
  d.setDate(d.getDate()+((8-d.getDay())%7||7));
  return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(x=>String(x).padStart(2,"0")).join("-");
}
const units=(m,v)=>m==="distance"? v>=1?v+" 公里":Math.round(v*1000)+" 米":v>=1?v+" 分钟":Math.round(v*60)+" 秒";
export function describe(day){
  if(day.rest || !day.workout)return "休息";
  const workout=day.workout;
  const [first,last]=workout.blocks;
  const work=first.segments[0], recovery=first.segments[1];
  const scope=recovery&&last?(first.repeat+last.repeat)+" × "+units(work.metric,work.value)+"，组间 "+units(recovery.metric,recovery.value):units(work.metric,work.value);
  return [workout.title+" · "+scope,workout.warmup?"热身 "+units(workout.warmup.metric,workout.warmup.value):null,workout.cooldown?"放松 "+units(workout.cooldown.metric,workout.cooldown.value):null].filter(Boolean).join("；");
}
