// Hadwiger Cover Lab — numerical experiment, not the general existence proof.
// Inputs: centered, normalized convex hull triangles and outward unit planes [nx,ny,nz,h].
export const EPS=1e-8;
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const mid=(a,b)=>a.map((v,i)=>(v+b[i])/2);
const dist=(a,b)=>a.reduce((s,v,i)=>s+(v-b[i])**2,0);
export function octantCopies(bounds,scale,factor=1){
 if(!(scale>0&&scale<1)||!Number.isFinite(factor))throw Error("Ogiltig skala");
 const shifts=[];
 for(const x of [bounds.min[0],bounds.max[0]])for(const y of [bounds.min[1],bounds.max[1]])for(const z of [bounds.min[2],bounds.max[2]])
  shifts.push([x,y,z].map(v=>v*(1-scale)*factor));
 return shifts;
}
export function makeMask(planes,scale,shifts){
 const offsets=shifts.map(t=>planes.map(p=>scale*p[3]+dot(p,t)));
 return point=>{
  let mask=0;
  for(let i=0;i<shifts.length;i++){
   let ok=true;for(let j=0;j<planes.length;j++)if(dot(planes[j],point)>offsets[i][j]+EPS){ok=false;break}
   if(ok)mask|=1<<i;
  }
  return mask;
 };
}
export function analyzeCover({triangles,planes,bounds,scale=.78,maxNodes=5000,maxDepth=12}){
 if(!triangles.length||!planes.length||triangles.length>1024||planes.length>1024)throw Error("För stort eller tomt konvext hölje");
 if(!Number.isInteger(maxNodes)||maxNodes<1||!Number.isInteger(maxDepth)||maxDepth<0||maxDepth>20)throw Error("Ogiltig beräkningsgräns");
 const samples=[[0,0,0]],seen=new Set(["0,0,0"]);
 const add=p=>{const key=p.join(",");if(!seen.has(key)){seen.add(key);samples.push(p)}};
 for(const [a,b,c] of triangles){
  add(a);add(b);add(c);add(mid(a,b));add(mid(b,c));add(mid(c,a));add(a.map((v,i)=>(v+b[i]+c[i])/3));
 }
 let best=null;
 for(const factor of [1,.75,1.25,1.5,2]){
  const shifts=octantCopies(bounds,scale,factor),mask=makeMask(planes,scale,shifts);
  let covered=0;for(const p of samples)if(mask(p))covered++;
  if(!best||covered>best.covered)best={factor,shifts,mask,covered};
  if(covered===samples.length)break;
 }
 // A tetrahedron lies in a copy if all four vertices lie in that same convex copy.
 // Split unresolved tetrahedra along their longest edge; bounded work, no false
 // claims about unsolved cells. EPS means this is numerical, not a formal proof.
 let nodes=0,unresolved=0,accepted=0;
 if(best.covered===samples.length){
  const stack=triangles.map(t=>({p:[[0,0,0],...t],depth:0}));
  while(stack.length&&nodes<maxNodes){
   const {p,depth,m}=stack.pop();nodes++;
   const masks=m||p.map(best.mask);
   if(masks.reduce((a,b)=>a&b,255)){accepted++;continue}
   if(depth>=maxDepth||masks.some(v=>!v)){unresolved++;continue}
   let u=0,v=1,longest=-1;
   for(let i=0;i<4;i++)for(let j=i+1;j<4;j++){const d=dist(p[i],p[j]);if(d>longest){longest=d;u=i;v=j}}
   const center=mid(p[u],p[v]),cm=best.mask(center);
   for(const k of [u,v]){const q=p.slice(),qm=masks.slice();q[k]=center;qm[k]=cm;stack.push({p:q,m:qm,depth:depth+1})}
  }
  unresolved+=stack.length;
 }
 return {scale,shifts:best.shifts,factor:best.factor,samples:samples.length,covered:best.covered,
  sampleFraction:best.covered/samples.length,nodes,accepted,unresolved,
  numericallyCovered:best.covered===samples.length&&unresolved===0&&accepted>0};
}
