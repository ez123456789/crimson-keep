// Painted terrain is baked into each board once. Only the landmark silhouettes
// and their moving parts are drawn again during a battle.
const ROUTE_INKS = ['#a84a60','#216f79','#6956a3'];
const TAU = Math.PI * 2;

function oval(c,x,y,rx,ry,fill,angle=0) {
  c.fillStyle=fill;c.beginPath();c.ellipse(x,y,rx,ry,angle,0,TAU);c.fill();
}
function shape(c,points,fill,edge,width=3) {
  terrainPath(c,points);c.closePath();c.fillStyle=fill;c.fill();
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
}
function line(c,points,color,width) {
  terrainPath(c,points);c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
function star(c,x,y,r,color) {
  shape(c,[[x,y-r],[x+r*.23,y-r*.24],[x+r*.73,y],[x+r*.23,y+r*.23],[x,y+r],[x-r*.23,y+r*.23],[x-r*.73,y],[x-r*.23,y-r*.23]],color);
}
function wash(c,x,y,r,inside,outside) {
  const glow=c.createRadialGradient(x,y,0,x,y,r);
  glow.addColorStop(0,inside);glow.addColorStop(1,outside);
  c.fillStyle=glow;c.fillRect(x-r,y-r,2*r,2*r);
}
function island(c,x,y,rx,ry,colors,seed) {
  const shore=[];
  for(let i=0;i<76;i++){
    const a=i*TAU/76, f=1+.07*Math.sin(3*a+seed)+.055*Math.sin(5*a-seed);
    shore.push([Math.cos(a)*rx*f,Math.sin(a)*ry*f]);
  }
  c.save();c.translate(x,y);
  shape(c,shore,colors[0],colors[1],10);c.scale(.90,.84);shape(c,shore,colors[2]);c.restore();
}
// Scatter small details on the verges. Keep the roads open wherever they curve.
function vergeDetails(c,map) {
  const biome=map.biome;
  let seed=25411;
  const sample=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let i=0;i<112;i++){
    const x=sample()*2000,y=sample()*1040;
    if(map.routes.some(road=>road.slice(1).some(([bx,by],k)=>{
      const [ax,ay]=road[k],dx=bx-ax,dy=by-ay;
      const t=Math.min(1,Math.max(0,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)));
      return (x-ax-t*dx)**2+(y-ay-t*dy)**2<86**2;
    })))continue;
    c.save();c.translate(x,y);
    const n=i%5;
    if(biome==='honey'){
      if(n<3){daisy(c,0,0,8+i%8,n?'#fff5cb':'#e9918d');daisy(c,13,6,6,'#ffe2a5');}
      else{oval(c,0,0,11,4,'#68986b',-.58);oval(c,11,2,9,3,'#86ac6e',.38);}
    }else if(biome==='fen'){
      for(let j=0;j<3;j++){
        const dx=6*j-7,h=14+(i+j)%4*7;
        line(c,[[dx,2],[dx-3,-h]],'#8eb595',2);
        oval(c,dx-3,-h,3,6,n===0?'#e8c583':'#987e85',-.12);
      }
    }else if(biome==='regatta'){
      if(n<2){
        oval(c,0,4,14,3,'#d1f7e5');
        shape(c,[[-9,1],[-5,-10],[4,-11],[9,1]],n?'#e47e74':'#f3bf58','#956c6c',1.4);
        line(c,[[0,-9],[0,-19]],'#726079',2);oval(c,0,-20,3,3,'#ffebac');
      }else{
        line(c,[[-13,1],[-4,3],[4,0],[14,1]],'#d0f7e7',2);
      }
    }else if(biome==='carnival'){
      c.rotate(Math.sin(i)*.55);
      if(n<2){
        shape(c,[[-12,-6],[12,-6],[10,-2],[12,1],[10,3],[12,6],[-12,6],[-10,2],[-12,-1],[-10,-3]],n?'#a95573':'#538f91');
        line(c,[[-6,-4],[-6,4]],'#ffdb9d',1.5);star(c,3,0,4,'#ffe398');
      }else{
        for(let j=0;j<3;j++){
          c.fillStyle=['#d17673','#579d98','#fff0a8'][(i+j)%3];c.fillRect(j*8-8,(i*j)%11,4,7);
        }
      }
    }else if(biome==='starfall'){
      for(let j=0;j<3;j++)oval(c,6*j-7,-j*3,2.8,7,['#9b82bf','#cc9fc8','#8bb8b9'][j],(j-1)*.6);
      star(c,0,-10,3,'#fce3bd');
    }
    c.restore();
  }
}
function paintScenicGround(c,map) {
  const b=map.biome;
  c.save();c.lineJoin='round';c.lineCap='round';
  if(b==='honey'){
    const comb=['#e4a23e','#f8cd63','#f3be50'];
    for(let row=0;row<12;row++)for(let col=0;col<20;col++){
      const x=col*106+(row%2)*53,y=row*86;
      if(Math.sin(x*.004+y*.009)>.20) continue;
      const points=Array.from({length:6},(_,k)=>[x+58*Math.cos((k+.5)*TAU/6),y+58*Math.sin((k+.5)*TAU/6)]);
      shape(c,points,comb[(col+row)%3],'#fff0aa',3);
    }
    for(const [x,y,rx,ry] of [[730,530,235,93],[1275,90,155,78],[1290,870,206,93]]){
      island(c,x,y,rx,ry,['#f7cb58','#fff1ac','#dda142'],x);
      oval(c,x-rx*.35,y-ry*.5,rx*.24,5,'#ffed9b',-.12);
    }
  } else if(b==='fen' || b==='regatta'){
    const sea=b==='regatta';
    const bank=sea?['#ffdc99','#dcfaf0','#7fc6a3']:['#76aaa0','#9fc5aa','#437976'];
    for(const [x,y,rx,ry] of [[140,525,320,240],[1845,530,290,255],[1000,280,185,105],[590,900,215,100],[1365,650,140,80],[675,480,115,67],[1580,85,230,91]]){
      island(c,x,y,rx,ry,bank,y);
    }
    for(let i=0;i<95;i++){
      const x=(i*397+245)%2000,y=(i*173+53)%1040;
      c.strokeStyle=sea?'#c5f5e68c':'#a1e9cc5c';c.lineWidth=3;
      c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+12,y+6,x+25,y);c.stroke();
      if(!sea && i%3===0){
        c.fillStyle='#66a795';c.beginPath();c.moveTo(x,y);c.ellipse(x,y,18,9,-.2,.4,TAU-.28);c.closePath();c.fill();
        oval(c,x+4,y-4,6,3,'#e8a7ce',-.3);
      }
    }
  } else if(b==='carnival'){
    const stripe=c.createLinearGradient(0,0,0,1040);stripe.addColorStop(0,'#ffdb8d');stripe.addColorStop(1,'#d98292');
    c.fillStyle=stripe;c.fillRect(0,0,2000,1040);
    for(let i=-1200;i<2200;i+=135) shape(c,[[i,0],[i+65,0],[i+1105,1040],[i+1040,1040]],'#fff2c128');
    for(const [x,y,rx,ry] of [[635,760,148,117],[1280,360,106,79],[1075,565,126,68]]){
      island(c,x,y,rx,ry,['#e9ae76','#ffebbe','#84bba7'],x);
    }
  } else if(b==='starfall'){
    wash(c,575,680,570,'#c27cb178','#ab63bd00');wash(c,1420,235,530,'#6aa2be99','#5099c100');
    for(let i=0;i<150;i++)star(c,(i*353+95)%2000,(i*193+63)%1040,2+(i%7),'#ffedc9b8');
    for(const group of [[[390,139],[470,68],[600,102],[667,52]],[[1275,930],[1380,865],[1500,925],[1600,865]],[[610,340],[685,296],[790,332]]]){
      line(c,group,'#e8d8ff88',3);for(const [x,y] of group)star(c,x,y,10,'#fff4c5');
    }
  }
  if(map.foliage)vergeDetails(c,map);
  const shade=c.createLinearGradient(0,0,0,1040);
  shade.addColorStop(0,'#42214d23');shade.addColorStop(.14,'#42214d00');shade.addColorStop(.86,'#42214d00');shade.addColorStop(1,'#42214d23');
  c.fillStyle=shade;c.fillRect(0,0,2000,1040);
  c.restore();
}

function daisy(c,x,y,r,color) {
  c.save();c.translate(x,y);
  for(let i=0;i<8;i++){c.rotate(TAU/8);oval(c,0,-r*.6,r*.24,r*.48,color);}
  oval(c,0,0,r*.29,r*.27,'#df8b39');oval(c,-r*.07,-r*.08,r*.12,r*.10,'#ffd979');c.restore();
}
function hive(c,x,y,s,t) {
  c.save();c.translate(x,y);c.scale(s,s);
  oval(c,0,8,60,13,'#624e3c47');
  for(let i=0;i<5;i++){
    const w=52-i*6,h=-i*16;
    oval(c,0,h,w,19,'#b37328');oval(c,-2,h-5,w-2,17,i%2?'#f8be47':'#ffd568');
    oval(c,-w*.45,h-9,w*.22,3,'#ffe8a0',-.1);
  }
  oval(c,9,-9,13,15,'#8d5426');oval(c,10,-7,9,12,'#563a33');
  for(let i=0;i<3;i++){
    const a=t*(.77+i*.13)+i*2.4,bx=Math.cos(a)*(65+i*12),by=-40+Math.sin(2*a)*(19+i*3);
    c.save();c.translate(bx,by);c.scale(Math.sin(a)>0?-1:1,1);
    oval(c,-2,-6,5,6,'#f4fbec',-.5);oval(c,4,-7,4,7,'#cfeee8',.45);
    oval(c,0,0,9,5,'#69432f');oval(c,1,0,3,5,'#ffcf47');oval(c,7,0,2,2,'#503547');c.restore();
  }
  c.restore();
}
function glowcap(c,x,y,s,col,t) {
  c.save();c.translate(x,y);c.scale(s,s);
  oval(c,0,5,48,10,'#152f4a55');
  shape(c,[[-13,1],[-8,-59],[5,-60],[14,2]],'#eed1ab','#715575',3);
  const cap=c.createLinearGradient(0,-100,0,-42);cap.addColorStop(0,col);cap.addColorStop(1,'#764780');
  c.beginPath();c.moveTo(-52,-46);c.bezierCurveTo(-39,-105,29,-120,56,-48);c.bezierCurveTo(33,-33,-30,-31,-52,-46);c.fillStyle=cap;c.fill();
  oval(c,2,-47,53,9,'#f7bdb5');line(c,[[-40,-46],[-1,-41],[43,-47]],'#bc82a0',2);
  for(const [px,py,r] of [[-20,-66,8],[2,-86,7],[24,-72,5]])oval(c,px,py,r,r*.59,'#ffedce');
  for(let i=0;i<3;i++){
    const phase=t+i*2.1,fx=-41+i*37+Math.sin(phase*.69)*12,fy=-95+Math.cos(phase)*20;
    oval(c,fx,fy,8,8,'#fff59735');oval(c,fx,fy,3,3,'#fffab0');
  }
  c.restore();
}
function sail(c,x,y,s,t,color) {
  c.save();c.translate(x+Math.sin(t*.26)*22,y+Math.cos(t*.6)*4);c.scale(s,s);c.rotate(Math.sin(t*.68)*.056);
  oval(c,1,10,46,6,'#c1f4e8');shape(c,[[-45,0],[44,-2],[29,15],[-28,17]],'#a35c50','#714c54',3);
  line(c,[[0,0],[0,-87]],'#7c575a',4);
  shape(c,[[-4,-82],[-8,-7],[-40,-9]],'#fff2d0','#bd8571',2);
  shape(c,[[5,-76],[38,-13],[5,-9]],color,'#a9666b',2);
  shape(c,[[1,-88],[26,-85],[1,-77]],'#ffd663');c.restore();
}
function lighthouse(c,x,y,s,t) {
  c.save();c.translate(x,y);c.scale(s,s);oval(c,0,4,56,14,'#336f7955');
  shape(c,[[-28,4],[-17,-97],[15,-97],[30,4]],'#fff1cf','#7d6869',3);
  shape(c,[[-22,-61],[19,-69],[22,-44],[-24,-36]],'#e87566');
  c.fillStyle='#6b6876';c.fillRect(-23,-101,46,7);c.fillStyle='#ffe092';c.fillRect(-14,-125,29,23);
  shape(c,[[-23,-123],[1,-143],[24,-123]],'#dc6963','#875568',3);
  const beam=c.createLinearGradient(0,0,112,0);beam.addColorStop(0,'#fff5b9a3');beam.addColorStop(1,'#fff5b900');
  c.translate(0,-113);c.scale(Math.cos(t*.6),1);shape(c,[[0,0],[115,-18],[115,13]],beam);c.restore();
}
function tent(c,x,y,s,color) {
  c.save();c.translate(x,y);c.scale(s,s);oval(c,0,4,61,12,'#814f5e55');
  c.fillStyle='#ffe8ba';c.fillRect(-46,-56,92,58);
  for(const dx of [-45,-15,15]){c.fillStyle=color;c.fillRect(dx,-56,14,58);}
  shape(c,[[-58,-52],[0,-110],[57,-52]],'#fff1c9','#915768',3);
  for(const [a,b] of [[-57,-32],[-10,10],[32,57]])shape(c,[[0,-109],[a,-52],[b,-52]],color);
  shape(c,[[-13,2],[0,-37],[14,2]],'#654a62');line(c,[[0,-106],[0,-135]],'#82545b',3);shape(c,[[1,-134],[28,-128],[1,-120]],color);c.restore();
}
function wheel(c,x,y,s,t) {
  c.save();c.translate(x,y);c.scale(s,s);oval(c,0,7,84,14,'#784c6255');
  line(c,[[-45,4],[0,-101],[44,4]],'#87536b',12);line(c,[[-45,4],[0,-101],[44,4]],'#ffdc9d',5);
  c.translate(0,-101);
  for(const [r,col,w] of [[78,'#7f4b6b',10],[78,'#ffd58b',5],[62,'#c96673',4]]){
    c.beginPath();c.arc(0,0,r,0,TAU);c.strokeStyle=col;c.lineWidth=w;c.stroke();
  }
  for(let i=0;i<10;i++){
    const a=i*TAU/10+t*.17,cx=78*Math.cos(a),cy=78*Math.sin(a);
    line(c,[[0,0],[cx,cy]],'#fff0ba',3);line(c,[[cx-6,cy+9],[cx,cy],[cx+6,cy+9]],'#754c69',2);
    shape(c,[[cx-12,cy+9],[cx+12,cy+9],[cx+8,cy+21],[cx-7,cy+21]],['#c15578','#428c91','#ec9d42'][i%3],'#85596a',2);
  }
  star(c,0,0,20,'#fcbb55');oval(c,0,0,6,6,'#fff3c2');c.restore();
}
function orrery(c,x,y,s,t) {
  c.save();c.translate(x,y);c.scale(s,s);
  oval(c,0,0,82,16,'#1d244e66');oval(c,0,-5,63,12,'#9981ba');oval(c,0,-11,55,9,'#d5b7d1');
  shape(c,[[-35,-12],[0,-73],[35,-12]],'#816aa0','#e2b48c',3);
  c.translate(0,-80);
  for(const [rx,ry,twist] of [[77,31,-.39],[59,48,.76]]){
    c.save();c.rotate(twist);c.beginPath();c.ellipse(0,0,rx,ry,0,0,TAU);c.strokeStyle='#f9c97e';c.lineWidth=4;c.stroke();
    const a=t*.49+twist;oval(c,rx*Math.cos(a),ry*Math.sin(a),8,8,'#9be8f4');c.restore();
  }
  oval(c,0,0,26,26,'#de9693');oval(c,-6,-5,18,17,'#fac4a4');star(c,-10,-9,7,'#fff4c6');c.restore();
}
function crystal(c,x,y,s) {
  c.save();c.translate(x,y);c.scale(s,s);
  for(const [dx,h,lean] of [[-20,41,-9],[17,48,8],[0,76,0]]){
    shape(c,[[dx-11,0],[dx-15+lean,-h*.72],[dx+lean,-h],[dx+12+lean,-h*.73],[dx+10,0]],'#a68add','#cfb6ed',2);
    shape(c,[[dx+lean,-h],[dx+12+lean,-h*.73],[dx+10,0],[dx,0]],'#7268ad');
  }
  c.restore();
}
function windmill(c,x,y,t) {
  c.save();c.translate(x,y);oval(c,0,1,46,10,'#5b6a4945');
  shape(c,[[-24,0],[-14,-77],[13,-77],[25,0]],'#f7dca3','#a27d58',3);
  shape(c,[[-22,-74],[0,-98],[22,-74]],'#c1655c');
  c.translate(0,-70);c.rotate(t*.45);
  for(let k=0;k<4;k++){c.rotate(Math.PI/2);line(c,[[0,0],[0,-54]],'#856551',4);shape(c,[[0,-18],[15,-21],[13,-53],[0,-54]],'#fff1be','#b58a62',2);}
  oval(c,0,0,6,6,'#b86a4c');c.restore();
}
function penguin(c,x,y,s,t) {
  c.save();c.translate(x+Math.sin(t*.6)*7,y);c.scale(s,s);c.rotate(.07*Math.sin(t*2));
  oval(c,0,2,24,5,'#579ab457');oval(c,-11,0,10,3,'#ecab55');oval(c,9,0,10,3,'#ecab55');
  oval(c,0,-18,16,24,'#344e6a');oval(c,0,-16,10,15,'#f6f2dc');
  oval(c,0,-35,12,11,'#344e6a');oval(c,4,-37,2,2,'white');shape(c,[[5,-34],[17,-32],[6,-29]],'#f9ad5e');c.restore();
}
function balloons(c,x,y,t) {
  for(const [i,color] of ['#d96c83','#67b6b4','#edb452'].entries()){
    const dx=(i-1)*18+Math.sin(t*.9+i)*7,dy=-53-(i%2)*16+Math.cos(t*.8+i)*3;
    c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+dx*.75+4,y-21,x+dx,y+dy);c.strokeStyle='#a37175';c.lineWidth=1.8;c.stroke();
    oval(c,x+dx,y+dy,10,14,color);oval(c,x+dx-3,y+dy-5,3,4,'#fff2d1bb');
    shape(c,[[x+dx,y+dy+10],[x+dx-3,y+dy+18],[x+dx+3,y+dy+18]],color);
  }
}
function paintLandmarks(c,biome,time) {
  const t=time;
  c.save();c.lineCap='round';c.lineJoin='round';
  switch(biome){
    case 'meadow':
      windmill(c,790,380,t);
      for(let i=0;i<15;i++)daisy(c,895+(i*77)%338,717+(i*17)%59,8+i%4,'#fff5cf');
      break;
    case 'ford':
      sail(c,921,408,.69,t,'#ee9b83');sail(c,977,930,.55,t+2,'#e8bd6a');break;
    case 'caldera':
      for(const [x,y] of [[900,335],[1305,715]]){
        const phase=(t*.48+x*.02)%1;
        oval(c,x,y,29,9,'#803c4c');oval(c,x,y-1,19,4,'#ffac67');
        for(let i=0;i<4;i++){const f=(phase+i*.23)%1;oval(c,x+(i-1.5)*f*14,y-65*Math.sin(f*Math.PI),5-2*f,8-4*f,'#ffab63');}
      }break;
    case 'ice':
      penguin(c,658,695,1,t);penguin(c,699,710,.72,t+.6);penguin(c,1390,355,.86,t+2);break;
    case 'honey':
      hive(c,695,552,1.25,t);hive(c,1300,894,.85,t+2);
      for(let i=0;i<13;i++)daisy(c,530+(i*89)%337,525+(i*41)%119,10+i%4*2,i%2?'#fff5d3':'#f7a4a3');break;
    case 'fen':
      for(const [x,y,s,col] of [[685,500,1.15,'#f69db4'],[739,520,.68,'#b9a3f5'],[1010,292,.86,'#eeb1e2'],[1460,626,.92,'#c0aafa'],[560,925,.65,'#ffc6a8']])glowcap(c,x,y,s,col,t+x);break;
    case 'regatta':
      lighthouse(c,1005,276,.96,t);sail(c,1173,666,.76,t,'#e97879');sail(c,580,405,.68,t+5,'#736ca9');sail(c,1390,925,.8,t+1,'#f0b958');break;
    case 'carnival':
      balloons(c,487,380,t);balloons(c,1540,816,t+2);wheel(c,630,780,1.12,t);tent(c,1270,395,.96,'#cb5a75');tent(c,1350,363,.66,'#519e99');
      for(const [x,y] of [[525,900],[739,927]])line(c,[[x,y],[x,y-62]],'#88636b',4);
      for(let i=0;i<10;i++){
        const x=525+i*21.4,y=838+27*i/10+Math.sin(i*Math.PI/10)*17;
        const next=838+27*(i+1)/10+Math.sin((i+1)*Math.PI/10)*17;
        line(c,[[x,y],[x+21.4,next]],'#916470',2);
        shape(c,[[x+2,y+1],[x+18,next],[x+11,y+15+Math.sin(t*2+i)*2]],['#fff1b3','#da647b','#62b2ac'][i%3]);
      }break;
    case 'starfall':
      orrery(c,1000,350,1,t);crystal(c,635,855,.87);crystal(c,1440,650,.82);crystal(c,1050,736,.67);
      for(let i=0;i<9;i++)star(c,430+(i*229)%1220,98+(i*173)%850,3+3*(1+Math.sin(t*1.5+i)),'#fff2b5');break;
  }
  c.restore();
}
