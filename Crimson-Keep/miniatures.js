// The roster and battlefield sprite sheet share these articulated Three.js models.
const Miniatures = (() => {
  const T = THREE;
  const materials = new Map();
  const shapes = {
    oval: new T.SphereGeometry(1, 20, 14),
    box: new T.BoxGeometry(1, 1, 1),
    tube: new T.CylinderGeometry(1, 1, 1, 16),
    point: new T.ConeGeometry(1, 1, 12),
    gem: new T.OctahedronGeometry(1),
    ring: new T.TorusGeometry(1, .16, 8, 24),
  };
  const steel = '#9fbccd', gold = '#f1af47', iron = '#334658', ivory = '#ffebbd';
  const leather = '#84492f', dark = '#302439', blue = '#246ba8', red = '#c74948';
  const styles = {
    footman: {cloth: blue, skin:'#d99167', helm: true, weapon:'sword', shield:true},
    archer: {cloth:'#327150', skin:'#d2a06a', hood:true, weapon:'bow'},
    knight: {cloth:'#314e9a', skin:'#e5ac82', helm:true, crest:true, weapon:'sword', shield:true},
    cleric: {cloth:'#efe3bd', skin:'#84563e', robe:true, weapon:'sun'},
    cannon: {},
    grunt: {cloth:'#864536', skin:'#82aa48', orc:true, weapon:'axe'},
    spear: {cloth:'#3c7580', skin:'#92bb65', orc:true, weapon:'spear'},
    berserker: {cloth:red, skin:'#6d995a', orc:true, crest:true, weapon:'axes'},
    warlock: {cloth:'#77448d', skin:'#92ab61', orc:true, hood:true, robe:true, weapon:'moon'},
    troll: {cloth:'#6f5651', skin:'#639286', orc:true, giant:true, weapon:'club'},
  };
  function group(parent,x=0,y=0,z=0) {
    const g=new T.Group(); parent.add(g); g.position.set(x,y,z); return g;
  }
  function part(parent, shape, color, x,y,z, w,h,d) {
    if (!materials.has(color)) materials.set(color,new T.MeshPhongMaterial({color,shininess:42,specular:0x47404a}));
    const m=new T.Mesh(shapes[shape],materials.get(color));
    m.position.set(x,y,z); m.scale.set(w,h,d); parent.add(m); return m;
  }
  function rod(p,color,a,b,r,end=r) {
    const start=new T.Vector3(...a), finish=new T.Vector3(...b), delta=finish.clone().sub(start);
    const tube=end===0?'point':'tube';
    const m=part(p,tube,color,0,0,0,r,delta.length(),r);
    m.position.copy(start).lerp(finish,.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize()); return m;
  }
  function blade(p, axe=false) {
    rod(p,leather,[0,-.15,0],[0,axe?.86:.28,0],.055);
    if(axe) {
      const head=part(p,'gem',steel,-.11,.70,.03,.24,.255,.26); head.rotation.x=.35;
      part(p,'oval',gold,0,.72,0,.14,.075,.075);
    } else {
      part(p,'box',gold,0,.21,0,.14,.09,.42);
      part(p,'gem','#cae6eb',0,.66,0,.082,.48,.115);
      part(p,'oval',gold,0,-.13,0,.077,.072,.077);
    }
  }
  function equip(hand,s) {
    const w=group(hand,0,-.29,.12);
    if(['sword','axe','axes'].includes(s.weapon)) blade(w,s.weapon!=='sword');
    if(s.weapon==='spear') {
      rod(w,leather,[0,-.44,0],[0,1,0],.048);
      part(w,'gem',steel,0,1.07,0,.09,.25,.11);
      part(w,'oval',red,0,.9,0,.07,.09,.07);
    }
    if(s.weapon==='club') {
      rod(w,leather,[0,-.16,0],[0,.88,0],.1);
      part(w,'oval','#92634b',0,.65,0,.21,.4,.22);
      part(w,'tube',iron,0,.60,0,.22,.1,.23);
      for(const z of [-.18,.18]) part(w,'gem',ivory,0,.74,z,.08,.105,.12);
    }
    if(s.weapon==='sun'||s.weapon==='moon') {
      const moon=s.weapon==='moon', gem=moon?'#c97bfa':'#ffd26c';
      rod(w,moon?dark:leather,[0,-.51,0],[0,1,0],.057);
      part(w,'ring',gold,0,1.01,0,.22,.23,.17);
      part(w,'gem',gem,0,1.01,.035,.15,.21,.14);
      part(w,'oval',gold,0,.74,0,.1,.06,.1);
    }
    if(s.weapon==='bow') {
      const pts=[[.08,-.60,.17],[-.19,-.38,.19],[-.32,0,.23],[-.19,.38,.19],[.08,.60,.17]];
      for(let i=1;i<pts.length;i++) rod(w,gold,pts[i-1],pts[i],.042);
      rod(w,ivory,pts[0],pts[4],.014);
      rod(w,leather,[.32,0,-.02],[-.51,0,.26],.024);
      rod(w,steel,[-.43,0,.23],[-.62,0,.30],.06,0);
    }
    w.rotation.x=.38; w.rotation.z=.42; w.position.x=-.09;
  }
  function buildCannon(root) {
    const body=group(root,0,.55,0);
    part(body,'box',leather,0,-.06,-.1,.91,.22,1.5);
    const wheels=[];
    for(const x of [-.53,.53]) {
      const wheel=group(body,x,-.10,0); wheels.push(wheel);
      const rim=part(wheel,'tube',iron,0,0,0,.45,.14,.45); rim.rotation.z=Math.PI/2;
      const face=part(wheel,'tube',leather,Math.sign(x)*.085,0,0,.38,.05,.38); face.rotation.z=Math.PI/2;
      for(let k=0;k<4;k++) part(wheel,'box',gold,Math.sign(x)*.12,0,0,.042,.63,.07).rotation.x=k*Math.PI/4;
      part(wheel,'oval',gold,Math.sign(x)*.15,0,0,.075,.1,.1);
    }
    const gun=group(body,0,.28,.02); gun.rotation.x=-.18;
    for(const [z,r,len,col] of [[0,.31,1.35,'#426477'],[-.47,.34,.16,gold],[.53,.37,.21,gold],[.65,.275,.06,iron],[.69,.19,.016,'#15212c']]){
      part(gun,'tube',col,0,0,z,r,len,r).rotation.x=Math.PI/2;
    }
    part(gun,'oval',gold,0,0,-.7,.15,.15,.17);
    part(body,'box',blue,0,-.10,-.80,.43,.15,.4);
    return {root,body,wheels,gun};
  }
  function build(id) {
    const s=styles[id], root=new T.Group();
    if(id==='cannon') return buildCannon(root);
    const body=group(root,0,.65,0), legs=[], arms=[];
    const bulk=s.giant?1.20:s.orc?1.08:1;
    for(const sign of [-1,1]) {
      const leg=group(body,sign*.20,-.04,0); legs.push(leg);
      part(leg,'oval',s.robe?s.cloth:iron,0,-.18,0,.15,.25,.14);
      part(leg,'oval',leather,0,-.45,.07,.175,.15,.23);
    }
    part(body,'oval',s.cloth,0,.25,0,.46*bulk,.46,.31);
    if(s.robe) {
      part(body,'point',s.cloth,0,.01,0,.54,.91,.39);
      part(body,'oval',gold,0,-.37,0,.49,.064,.346);
      part(body,'box',id==='cleric'?'#d99b46':'#ad73c3',0,.06,.315,.125,.68,.05);
    }
    part(body,'oval',leather,0,.10,.01,.465*bulk,.10,.315);
    part(body,'box',gold,0,.11,.315,.13,.105,.05);
    // Cape, collar, and a big readable clasp in the faction colors.
    const cape=part(body,'oval',s.orc?'#944436':'#255984',0,.23,-.23,.43,.49,.13); cape.rotation.x=-.16;
    part(body,'oval',s.helm?steel:s.robe?gold:leather,0,.54,0,.42,.12,.30);
    part(body,'gem',gold,.16,.48,.27,.07,.08,.038);
    const head=group(body,0,.93,.015);
    part(head,'oval',s.skin,0,0,0,.405*bulk,.39,.345);
    part(head,'oval',s.skin,0,-.105,.28,.18,.135,.13);
    for(const sign of [-1,1]) {
      const x=sign*.165;
      if(s.orc) rod(head,s.skin,[sign*.32,-.015,0],[sign*.58,.18,0],.134,0);
      else part(head,'oval',s.skin,sign*.38,-.04,0,.085,.12,.08);
      part(head,'oval',ivory,x,.036,.302,.089,.097,.042);
      part(head,'oval',dark,x,.038,.34,.051,.067,.025);
      part(head,'oval','#ffffff',x-.016,.062,.361,.018,.021,.009);
      part(head,'oval',s.orc?'#456040':'#51372d',x,.14,.299,.12,.034,.044).rotation.z=sign*.17;
      if(s.orc) rod(head,ivory,[sign*.178,-.18,.31],[sign*.204,-.034,.373],.055,0);
    }
    if(s.helm){
      part(head,'oval',steel,0,.16,-.015,.429,.32,.37);
      part(head,'oval',iron,0,.14,.02,.44,.055,.379);
      part(head,'box',gold,0,.088,.369,.065,.22,.045);
    } else if(s.hood){
      part(head,'oval',s.cloth,0,.105,-.074,.443,.42,.34);
      part(head,'oval',s.cloth,0,.225,.11,.432,.16,.255);
      if(id==='archer'){
        part(head,'oval','#f1ad54',-.27,.405,-.035,.078,.24,.052).rotation.z=.52;
        rod(body,leather,[.23,.10,-.28],[-.16,.77,-.36],.135);
        for(const dx of [-.08,.04]) rod(body,ivory,[dx-.12,.68,-.36],[dx-.24,1.02,-.39],.026);
      } else for(const sign of [-1,1]) rod(head,ivory,[sign*.33,.27,0],[sign*.47,.52,0],.11,0);
    } else if(id==='cleric'){
      part(head,'point',ivory,0,.38,-.01,.39,.62,.32);
      part(head,'oval',gold,0,.16,0,.399,.065,.335);
      part(head,'gem','#4a9fa1',0,.28,.22,.084,.13,.055);
    } else {
      part(head,'tube',s.giant?'#465752':red,0,.145,-.003,.40*bulk,.085,.336);
    }
    if(id==='knight'){
      part(head,'oval',steel,0,-.06,.261,.36,.139,.108);
      for(const x of [-.10,0,.10]) part(head,'box',iron,x,-.053,.37,.029,.105,.023);
    }
    if(id==='spear') {
      for(let i=0;i<2;i++) part(head,'oval',i?'#f6c667':'#43a4ac',.21,.31+i*.07,-.08-i*.1,.085,.25,.048).rotation.z=-.35;
    }
    if(s.giant){
      for(const x of [-.19,.19]) part(head,'oval','#374f4c',x,.135,.29,.17,.064,.075).rotation.z=Math.sign(x)*.18;
      part(head,'oval',s.skin,0,-.12,.20,.35,.19,.235);
      for(const x of [-.22,.22]) rod(head,ivory,[x,-.20,.37],[x*1.12,.014,.405],.082,0);
    }
    if(s.crest) for(let i=0;i<4;i++){
      const plume=part(head,'oval',id==='knight'?'#ca404f':'#e75e39',0,(id==='knight'?.52:.39)-i*.035,.15-i*.15,.115,.20+i*.014,.14);
      plume.rotation.x=-.29-i*.14;
    }
    for (const sign of [-1,1]){
      const arm=group(body,sign*.43*bulk,.50,0); arms.push(arm);
      part(arm,'oval',s.orc?s.skin:s.cloth,0,-.13,.03,.15,.24,.16);
      part(arm,'oval',s.skin,0,-.31,.12,.15,.15,.15);
      part(arm,'oval',s.helm?steel:s.giant?iron:leather,0,-.01,0,.205,.15,.20);
      if(s.giant || id==='berserker'){
        part(arm,'oval',iron,0,-.22,.07,.173,.082,.176);
        rod(arm,ivory,[sign*.10,.05,0],[sign*.27,.27,0],.092,0);
      }
      if(sign===-1) equip(arm,s);
      else if(s.weapon==='axes') { const second=group(arm,.10,-.29,.12); second.rotation.z=-.65; blade(second,true); }
      else if(s.shield){
        const shield=group(arm,.08,-.19,.29); shield.rotation.y=-.48;
        if(id==='knight') shield.scale.set(1.25,1.18,1);
        part(shield,'gem',gold,0,-.04,0,.35,.45,.13);
        part(shield,'gem',blue,0,-.03,.055,.298,.385,.12);
        part(shield,'box',ivory,0,-.015,.165,.071,.35,.04);
      }
    }
    if(s.giant) body.scale.set(1.22,1.12,1.16);
    return {root,body,head,arms,legs};
  }
  function pose(m,action,phase) {
    const wave=Math.sin(phase), lift=(1-Math.cos(phase))*.5;
    if(m.gun) {
      m.gun.position.z=.02-(action==='attack'?lift*.23:0);
      m.gun.rotation.x=-.18-(action==='attack'?lift*.16:0);
      m.wheels.forEach(w=>w.rotation.x=action==='walk'?phase:0);
      m.body.position.y=.55+(action==='walk'?Math.abs(wave)*.03:0); return;
    }
    const stride=action==='walk'?wave:0, swing=action==='attack'?lift:0;
    m.body.position.y=.65+Math.abs(stride)*.075+(action==='idle'?wave*.028:0);
    m.body.rotation.y=.10*stride-.36*swing;
    m.head.rotation.z=.035*wave;
    m.legs.forEach((leg,i)=>leg.rotation.x=(i?1:-1)*stride*.64);
    m.arms[0].rotation.x=-.26+stride*.42-1.4*swing;
    m.arms[1].rotation.x=-.16-stride*.42-.36*swing;
  }
  return {ids:Object.keys(styles),build,pose};
})();
