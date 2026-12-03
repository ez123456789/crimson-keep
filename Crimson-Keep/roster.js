const TroopArt = (() => {
  const image=new Image(); image.src='art/troops.png';
  const ids=Miniatures.ids;
  function draw(c,id,x,y,size,action='idle',clock=0,flip=false){
    if(!image.complete || !image.naturalWidth)return;
    const [start,count,speed]=action==='walk'?[4,8,10]:action==='attack'?[12,6,7]:[0,4,3];
    const frame=start+Math.floor(clock*speed)%count;
    c.save();c.translate(x,y);if(flip)c.scale(-1,1);
    c.drawImage(image,96*frame,96*ids.indexOf(id),96,96,-size/2,-size*.85,size,size);c.restore();
  }
  function portrait(id) {
    const icon=document.createElement('canvas');icon.width=icon.height=96;
    draw(icon.getContext('2d'),id,48,80,98);
    return icon;
  }
  return {draw,portrait,ready:image.decode()};
})();
function setupRoster(){
  const holder=document.getElementById('modelStage'),fallback=document.getElementById('modelFallback');
  const canvas=document.getElementById('modelCanvas'), caption=document.getElementById('troopName');
  const role=document.getElementById('troopRole'), screen=document.getElementById('menu');
  const details={footman:'Shield infantry',archer:'Ranged infantry',knight:'Heavy shield infantry',cleric:'Battlefield healer',cannon:'Siege artillery',grunt:'Axe infantry',spear:'Ranged infantry',berserker:'Twin-axe fighter',warlock:'Battlefield healer',troll:'Siege bruiser'};
  let index=0,angle=.48,drag=null,model,scene,camera,renderer;
  const cache=new Map();
  try {
    renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.setClearColor(0,0);
    scene=new THREE.Scene();camera=new THREE.OrthographicCamera(-1.5,1.5,1.5,-1.5,.1,35);
    camera.position.set(0,2.55,7);camera.lookAt(0,1.13,0);
    scene.add(new THREE.HemisphereLight(0xfff6df,0x9687a0,1.65));
    const key=new THREE.DirectionalLight(0xffe4c3,2.25);key.position.set(-3,5,5);scene.add(key);
    const rim=new THREE.DirectionalLight(0xaed9ed,1.4);rim.position.set(3,3,-3);scene.add(rim);
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();holder.classList.remove('live');});
    canvas.addEventListener('webglcontextrestored',()=>holder.classList.add('live'));
    holder.classList.add('live');
  } catch { renderer=null; holder.classList.remove('live'); }
  function select(n){
    const units=FACTIONS[playerFaction].units;index=(n+units.length)%units.length;
    const def=units[index];caption.textContent=def.name;role.textContent=(def.role || details[def.id])+' · Tier '+['I','II','III'][def.tier-1];
    if(model) scene.remove(model.root);
    if(renderer){
      if(!cache.has(def.id))cache.set(def.id,Miniatures.build(def.id));
      model=cache.get(def.id);scene.add(model.root);
    }
    fallback.replaceChildren(TroopArt.portrait(def.id));
    const thumb=document.querySelectorAll('#rosterTabs button');
    thumb.forEach((b,i)=>{b.setAttribute('aria-pressed',String(i===index));b.setAttribute('aria-label',units[i].name);b.replaceChildren(TroopArt.portrait(units[i].id));});
  }
  document.getElementById('rosterTabs').replaceChildren(...Array.from({length:5},(_,i)=>{
    const b=document.createElement('button');b.onclick=()=>select(i);return b;
  }));
  holder.addEventListener('pointerdown',e=>{drag=e.clientX;holder.setPointerCapture(e.pointerId);});
  holder.addEventListener('pointermove',e=>{if(drag!==null){angle+=(e.clientX-drag)*.016;drag=e.clientX;}});
  holder.addEventListener('lostpointercapture',()=>{drag=null;});
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let w=0,h=0,lastFrame=0;
  function frame(now){
    requestAnimationFrame(frame);
    if(!renderer||!model||!holder.classList.contains('live')||screen.classList.contains('hidden')||document.hidden||now-lastFrame<32)return;
    lastFrame=now;
    if(w!==holder.clientWidth||h!==holder.clientHeight){
      w=holder.clientWidth;h=holder.clientHeight;
      if(!w||!h)return;
      renderer.setSize(w,h,false);const aspect=w/h;
      camera.top=1.38;camera.bottom=-1.38;camera.right=1.38*aspect;camera.left=-camera.right;camera.updateProjectionMatrix();
    }
    const phase=reduced.matches?0:now*.0029;
    model.root.rotation.y=angle+Math.sin(phase*.22)*.14;
    Miniatures.pose(model,'idle',phase);renderer.render(scene,camera);
  }
  select(0);TroopArt.ready.then(()=>select(index)).catch(()=>{});requestAnimationFrame(frame);
  return ()=>select(0);
}
