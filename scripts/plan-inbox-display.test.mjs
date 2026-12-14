import assert from "node:assert/strict";
import {test} from "node:test";
import {nextMonday,describe} from "../assets/plan-inbox-display.mjs";
test("local date, next week on Monday, year boundary",()=>{
  assert.equal(nextMonday(new Date(2026,11,14,23,40)),"2026-12-21");
  assert.equal(nextMonday(new Date(2026,11,31,23,40)),"2027-01-04");
});
test("v2 preview shows the actual distances and rests",()=>{
  assert.equal(describe({rest:true}),"休息");
  const w={kind:"work",metric:"distance",value:1},r={kind:"rest",metric:"time",value:2};
  assert.equal(describe({workout:{title:"间歇跑",blocks:[{repeat:3,segments:[w,r]},{repeat:1,segments:[w]}]}}),"间歇跑 · 4 × 1 公里，组间 2 分钟");
});

