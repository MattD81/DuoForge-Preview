// DuoForge 3D Studio: local eight-copy coverage experiment for the selected static mesh.
import * as THREE from "three";
import {ConvexGeometry} from "three/addons/geometries/ConvexGeometry.js";
import {analyzeCover} from "./hadwiger-cover-core.mjs";
const MAX_VERTICES=20000,MAX_FACES=512;
const PALETTE=[0xff5478,0x45b9ff,0x51e0a0,0xffcb55,0xa58bff,0xff923f,0x62e6ef,0xf68bdb];

function hullSnapshot(selected){
 selected.updateWorldMatrix(true,true);
 const points=[],seen=new Set(),box=new THREE.Box3();
 let count=0;
 selected.traverseVisible(o=>{
  if(!o.isMesh||!o.geometry?.attributes?.position)return;
  if(o.isSkinnedMesh||o.isInstancedMesh||o.geometry.morphAttributes?.position?.length)
   throw Error("Välj en statisk mesh utan instanser, rigg eller morfning.");
  const pos=o.geometry.attributes.position;
  count+=pos.count;
  if(count>MAX_VERTICES)throw Error("Max 20 000 vertexpunkter. Markera en enklare del av modellen.");
  for(let i=0;i<pos.count;i++){
   const p=new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
   if(!p.toArray().every(Number.isFinite))throw Error("Ogiltiga vertexkoordinater.");
   const key=p.toArray().join(",");
   if(!seen.has(key)){seen.add(key);points.push(p);box.expandByPoint(p)}
  }
 });
 if(points.length<4)throw Error("Välj en tredimensionell mesh med minst fyra olika punkter.");
 const center=points.reduce((s,p)=>s.add(p),new THREE.Vector3()).divideScalar(points.length);
 const size=box.getSize(new THREE.Vector3()),span=Math.max(size.x,size.y,size.z);
 if(!Number.isFinite(span)||span<=1e-12||Math.min(size.x,size.y,size.z)/span<1e-8)throw Error("Modellen saknar tillräcklig 3D-volym.");
 const normalized=points.map(p=>p.clone().sub(center).divideScalar(span));
 let geometry;
 try{
  geometry=new ConvexGeometry(normalized);
  const a=geometry.attributes.position;
  if(!a||a.count<12||a.count/3>MAX_FACES)throw Error("Höljet måste ha 4–512 trianglar. Välj en enklare mesh.");
  const triangles=[],planes=[];
  let volume=0;
  for(let i=0;i<a.count;i+=3){
   const p=new THREE.Vector3().fromBufferAttribute(a,i),q=new THREE.Vector3().fromBufferAttribute(a,i+1),r=new THREE.Vector3().fromBufferAttribute(a,i+2);
   const n=q.clone().sub(p).cross(r.clone().sub(p));
   if(n.lengthSq()<1e-20)continue;
   volume+=Math.abs(p.dot(q.clone().cross(r)))/6;
   n.normalize();if(n.dot(p)<0)n.negate();
   const h=n.dot(p),plane=[n.x,n.y,n.z,h];
   triangles.push([p.toArray(),q.toArray(),r.toArray()]);
   if(!planes.some(t=>t.every((v,k)=>Math.abs(v-plane[k])<1e-10)))planes.push(plane);
  }
  if(triangles.length<4||volume<1e-9)throw Error("Punkterna bildar inte en tillräcklig konvex 3D-kropp.");
  const bounds={min:box.min.clone().sub(center).divideScalar(span).toArray(),max:box.max.clone().sub(center).divideScalar(span).toArray()};
  return {geometry,triangles,planes,bounds,center,span,name:selected.name||"Modell"};
 }catch(err){geometry?.dispose();throw err}
}

export function initHadwigerCoverLab({root,getSelected,select,notify,pushHistory,dirty,refreshTree,updateStats,updateInspector,fitScene}){
 const sidebar=document.querySelector(".sidebar.left-panel");
 if(!sidebar||document.getElementById("hadwigerCoverLab"))return;
 const panel=document.createElement("section");panel.id="hadwigerCoverLab";panel.className="panel-section";
 panel.innerHTML=`
 <div class="section-heading"><h2>◈ Hadwiger Cover Lab</h2><span class="mini-pill">Experiment V1</span></div>
 <p class="hint">Skapa ett konvext hölje runt en markerad statisk modell. Sök åtta mindre, förflyttade kopior av höljet utan rotation. Originalet lämnas orört.</p>
 <label class="range-line">Skala <input id="hadwigerScale" type="range" min="50" max="99" step="1" value="78"><output id="hadwigerScaleOut">78 %</output></label>
 <div class="row two"><button id="hadwigerAnalyze" class="accent">Analysera hölje</button><button id="hadwigerAdd" disabled>Lägg till 8 kopior</button></div>
 <label class="field-label"><input id="hadwigerExplode" type="checkbox"> Isärdragna kopior (visuell vy, ej täckning)</label>
 <p id="hadwigerStatus" class="hint" role="status" aria-live="polite">Markera en modell i objektträdet. Beräknas lokalt.</p>
 <p class="hint">Stickprov är inte bevis. Full numerisk kontroll kräver att varje deltetraeder ryms i en kopia. Sökningen kan misslyckas trots existenssatsen. Ingen förenkling av originalmesh eller automatisk fysikoptimering.</p>
 <a href="https://arxiv.org/abs/2611.32334" target="_blank" rel="noopener noreferrer">Forskningsartikel (2026)</a>`;
 const anchor=document.getElementById("shapeDnaLab");
 if(anchor)anchor.insertAdjacentElement("afterend",panel);else sidebar.append(panel);
 const $=id=>panel.querySelector("#"+id);
 let snapshot=null,result=null,busy=false;
 const status=s=>{$("hadwigerStatus").textContent=s};
 const clear=()=>{snapshot?.geometry.dispose();snapshot=null;result=null;$("hadwigerAdd").disabled=true};
 $("hadwigerScale").oninput=()=>{clear();$("hadwigerScaleOut").textContent=$("hadwigerScale").value+" %";status("Ny skala vald. Analysera igen.")};
 $("hadwigerAnalyze").onclick=async()=>{
  if(busy)return;clear();busy=true;$("hadwigerAnalyze").disabled=true;$("hadwigerScale").disabled=true;
  const source=getSelected(),scale=Number($("hadwigerScale").value)/100;
  try{
   if(!source?.parent)throw Error("Markera en statisk 3D-modell först.");
   status("Bygger konvext hölje och söker placeringar …");
   await new Promise(resolve=>setTimeout(resolve,0));
   snapshot=hullSnapshot(source);result=analyzeCover({...snapshot,scale});
   const percent=(100*result.sampleFraction).toFixed(1);
   const verdict=result.numericallyCovered?"Alla deltetraedrar numeriskt täckta (flyttalstolerans).":result.covered===result.samples?"Alla stickprov täckta; full täckning ej verifierad. "+result.unresolved+" olösta deltetraedrar.":"Stickprov utanför kopiorna. Denna placering täcker inte hela höljet.";
   status(snapshot.name+" · "+snapshot.triangles.length+" trianglar · "+result.covered+"/"+result.samples+" stickprov ("+percent+" %). "+verdict);
   $("hadwigerAdd").disabled=false;
  }catch(err){clear();status(err.message);notify(err.message,4500)}
  finally{busy=false;$("hadwigerAnalyze").disabled=false;$("hadwigerScale").disabled=false}
 };
 $("hadwigerAdd").onclick=()=>{
  if(!snapshot||!result||busy)return;
  const exploded=$("hadwigerExplode").checked;
  const group=new THREE.Group();group.name="Hadwiger 8 · "+snapshot.name+(exploded?" · isärdragna":"");
  group.userData.hadwiger={scale:result.scale,coverageSamples:result.sampleFraction,
   numericallyCovered:!exploded&&result.numericallyCovered,exploded,source:"static convex hull snapshot"};
  const g=snapshot.geometry.clone();
  result.shifts.forEach((t,i)=>{
   const material=new THREE.MeshStandardMaterial({color:PALETTE[i],roughness:.5,metalness:.1,transparent:!exploded,opacity:exploded?1:.40,depthWrite:exploded});
   const copy=new THREE.Mesh(g,material);copy.name="Kopia "+(i+1);
   copy.scale.setScalar(result.scale);
   copy.position.fromArray(t);
   if(exploded)copy.position.add(new THREE.Vector3(i&4?1:-1,i&2?1:-1,i&1?1:-1).multiplyScalar(.50));
   group.add(copy);
  });
  group.scale.setScalar(snapshot.span);
  root.updateWorldMatrix(true,false);
  const world=snapshot.center.clone().add(new THREE.Vector3(snapshot.span*(exploded?2:1.55),0,0));
  group.position.copy(root.worldToLocal(world));
  pushHistory();root.add(group);select(group);refreshTree();updateStats();updateInspector();dirty();fitScene(group);
  notify("Åtta redigerbara kopior tillagda bredvid den analyserade modellen. Ångra tar bort gruppen.",5000);
 };
}
