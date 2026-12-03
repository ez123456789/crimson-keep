// Ambient effects use simulation time. They stop when the match is paused.
const reducedScenery = window.matchMedia('(prefers-reduced-motion: reduce)');
function drawWeather(c,biome,t) {
  if(reducedScenery.matches) return;
  c.save();c.translate(offX,offY);c.scale(groundScaleX,scale);
  if(biome==='meadow'){
    for(let i=0;i<9;i++){
      const x=190+i*196+Math.sin(t*.53+i)*36, y=260+(i*181)%550+Math.sin(t*1.16+i)*14;
      const wing=2+Math.abs(Math.sin(t*8+i))*6;
      c.fillStyle=i%2?'#fff3a0':'#f2b39a';
      c.beginPath();c.ellipse(x-wing*.5,y,wing,4,-.6,0,Math.PI*2);c.ellipse(x+wing*.5,y,wing,4,.6,0,Math.PI*2);c.fill();
    }
  } else if(biome==='ford'){
    const river=[[825,-110],[970,185],[825,355],[1000,550],[897,788],[1094,1110]];
    for(let i=0;i<14;i++){
      const segment=(t*.11+i*5/14)%5, n=Math.floor(segment), f=segment-n;
      const x=river[n][0]*(1-f)+river[n+1][0]*f+Math.sin(i*17)*37, y=river[n][1]*(1-f)+river[n+1][1]*f;
      if([202,552,797].some(deck=>Math.abs(y-deck)<36))continue;
      c.strokeStyle='rgba(224,255,247,.62)'; c.lineWidth=3;
      c.beginPath();c.moveTo(x-11,y);c.quadraticCurveTo(x,y+6,x+11,y);c.stroke();
    }
  } else if(biome==='caldera'){
    for(let i=0;i<20;i++){
      const f=(t*.30+i*.41)%1, x=[740,943,1285,1090][i%4]+Math.sin(i*42+f*3)*27,y=[215,700,721,325][i%4]-f*104;
      c.globalAlpha=1-f;c.fillStyle=i%2?'#ffdc88':'#ff9967';
      c.beginPath();c.arc(x,y,4-f*2,0,Math.PI*2);c.fill();
    }
  } else if(biome==='ice'){
    for(let i=0;i<42;i++){
      const x=(i*127+t*(13+i%5))%2000,y=(i*83+t*(19+i%11))%1040;
      c.fillStyle=i%3?'#effbff':'#fff';c.globalAlpha=.50+i%3*.15;
      c.beginPath();c.arc(x+Math.sin(t*.53+i)*7,y,2+i%3,0,Math.PI*2);c.fill();
    }
  }
  c.restore();
}

function drawIceWall(c,wall,t) {
  const f=wall.hp/wall.maxHp;
  c.save();c.translate(wx(wall.x),wy(wall.y));
  const width=wall.halfWidth*groundScaleX;
  if(wall.dead){
    c.fillStyle='#77b4c9';
    for(let i=0;i<12;i++){
      const sign=i%2?1:-1, x=(i%5-2)*width*.51, y=sign*(80+i%4*15)*scale;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+10*scale,y-10*scale);c.lineTo(x+18*scale,y+scale);c.fill();
    }
    if(t-wall.brokenAt<3) labelOnMap(c,'Wall breached!',0,-72*scale,'#214b67');
    c.restore();return;
  }
  // Overlapping spires show the two faces of the glacier and the successive fractures.
  for(let i=0;i<9;i++){
    const y=(i-4)*23*scale,h=(83+((i*23)%56))*scale;
    const x=(i%3-1)*width*.20;
    const grad=c.createLinearGradient(x,y-h,x,y+5*scale);
    grad.addColorStop(0,'#f5feff');grad.addColorStop(.40,'#9ee2ef');grad.addColorStop(1,'#3c91b6');
    c.fillStyle=grad;c.strokeStyle='#579cba';c.lineWidth=Math.max(.7,1.8*scale);
    c.beginPath();c.moveTo(x-width,y);c.lineTo(x-width*.78,y-h*.60);c.lineTo(x+width*.14,y-h);c.lineTo(x+width*.80,y-h*.68);c.lineTo(x+width,y);c.closePath();c.fill();c.stroke();
    c.fillStyle='#7bc6df';c.beginPath();c.moveTo(x+width*.14,y-h);c.lineTo(x+width*.8,y-h*.68);c.lineTo(x+width,y);c.lineTo(x+width*.43,y-6*scale);c.closePath();c.fill();
    if(i/12>f*.80){
      c.strokeStyle='#357e9b';c.lineWidth=Math.max(.8,2*scale);
      terrainPath(c,[[x-width*.5,y-h*.68],[x-width*.06,y-h*.42],[x-width*.37,y-h*.27],[x+width*.25,y]]);c.stroke();
    }
  }
  const bar=Math.max(62,145*scale),y=-216*scale;
  c.fillStyle='#265775';c.fillRect(-bar/2,y,bar,5);c.fillStyle='#9ff5ff';c.fillRect(-bar/2+1,y+1,(bar-2)*f,3);
  labelOnMap(c,'Ice wall  '+Math.ceil(wall.hp).toLocaleString('en-US'),0,y-5,'#244d64');
  c.restore();
}

function labelOnMap(c,text,x,y,color) {
  c.save();c.textAlign='center';c.textBaseline='bottom';c.font='bold '+Math.max(10,15*scale)+'px -apple-system, sans-serif';
  c.lineWidth=3;c.strokeStyle='#fff8e4';c.strokeText(text,x,y);c.fillStyle=color;c.fillText(text,x,y);c.restore();
}

function drawHarvest(c,side,t) {
  const job=side.banner?.work;
  if(!job)return;
  const tree=job.kind==='tree', dir=side.dir, phase=t*5;
  c.save();c.translate(wx(job.x),wy(job.y));
  // A forester chops beside the trunk. A miner works the ore pile by the keep gate.
  const shift=tree?27:74;
  c.save();c.scale(scale*dir,scale);c.translate(shift,tree?1:13);
  if(!tree){
    c.fillStyle='#91765f';c.beginPath();c.ellipse(-14,1,17,8,0,0,Math.PI*2);c.fill();
    for(let i=0;i<3;i++){c.fillStyle=i%2?'#e6ae37':'#f8d56e';c.fillRect(-26+i*7,-4-i%2*5,6,5);}
  }
  c.fillStyle='#554555';c.fillRect(0,-10,5,11);c.fillRect(9,-10,5,11);
  c.fillStyle=side.faction.tint;c.beginPath();c.ellipse(7,-16,10,11,0,0,Math.PI*2);c.fill();
  c.fillStyle='#edbd8e';c.beginPath();c.arc(5,-30,7,0,Math.PI*2);c.fill();
  c.fillStyle=tree?'#677944':'#d6aa50';c.fillRect(-4,-37,19,5);
  c.save();c.translate(-1,-19);c.rotate(-.45+Math.sin(phase)*.91);
  c.strokeStyle='#704d38';c.lineWidth=4;terrainPath(c,[[3,4],[-10,-20]]);c.stroke();
  if(tree){c.fillStyle='#d7e5e8';terrainPath(c,[[-11,-22],[-22,-20],[-18,-11],[-7,-16]]);c.fill();}
  else {c.strokeStyle='#d7e5e8';c.lineWidth=4;c.beginPath();c.moveTo(-21,-14);c.quadraticCurveTo(-14,-26,-3,-22);c.stroke();}
  c.restore();c.restore();
  const f=(t*1.5)%1;
  c.save();c.translate((shift*dir)*scale,-(16+f*47)*scale);c.globalAlpha=1-f;
  if(tree){c.fillStyle='#916341';c.fillRect(-8*scale,-3*scale,17*scale,7*scale);c.fillStyle='#e9bd7c';c.beginPath();c.arc(-7*scale,0,4*scale,0,Math.PI*2);c.fill();}
  else{c.fillStyle='#ffcf61';c.strokeStyle='#966e31';c.beginPath();c.arc(0,0,7*scale,0,Math.PI*2);c.fill();c.stroke();}
  c.restore();
  if(side===G.player) labelOnMap(c,tree?'Wood ×1.75':'Gold & wood ×1.75',0,tree?-62*scale:43*scale,'#5c492c');
  c.restore();
}
