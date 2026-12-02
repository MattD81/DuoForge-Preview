import test from "node:test";
import assert from "node:assert/strict";
import {analyzeCover,makeMask,octantCopies} from "../workshop/studio/hadwiger-cover-core.mjs";
const bounds={min:[-.5,-.5,-.5],max:[.5,.5,.5]},planes=[],triangles=[];
for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
 const n=[0,0,0];n[axis]=sign;planes.push([...n,.5]);
 const p=(u,v)=>{const a=[0,0,0];a[axis]=sign*.5;a[(axis+1)%3]=u*.5;a[(axis+2)%3]=v*.5;return a};
 const a=p(-1,-1),b=p(1,-1),c=p(1,1),d=p(-1,1);triangles.push([a,b,c],[a,c,d]);
}
test("eight half-size copies cover unit cube numerically",()=>{
 const r=analyzeCover({bounds,planes,triangles,scale:.5});
 assert.equal(r.shifts.length,8);assert.equal(r.sampleFraction,1);
 assert.equal(r.numericallyCovered,true);assert.equal(r.unresolved,0);
});
test("overlapping smaller copies cover cube at multiple scales",()=>{
 for(const scale of [.65,.78,.9]){
  const r=analyzeCover({bounds,planes,triangles,scale});
  assert.equal(r.numericallyCovered,true);
 }
});
test("insufficient scale is not claimed to cover the cube",()=>{
 const r=analyzeCover({bounds,planes,triangles,scale:.4});
 assert.equal(r.numericallyCovered,false);assert.ok(r.sampleFraction<1);
});
test("sample coverage alone is not certified when cell budget is exhausted",()=>{
 const r=analyzeCover({bounds,planes,triangles,scale:.5,maxNodes:1});
 assert.equal(r.sampleFraction,1);assert.equal(r.numericallyCovered,false);assert.ok(r.unresolved>0);
});
test("mask excludes distant points and scale is strictly below one",()=>{
 const mask=makeMask(planes,.5,octantCopies(bounds,.5));
 assert.equal(mask([2,0,0]),0);assert.notEqual(mask([.5,.5,.5]),0);
 assert.throws(()=>octantCopies(bounds,1));
});
