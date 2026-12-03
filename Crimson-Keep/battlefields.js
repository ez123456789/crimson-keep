// World coordinates are shared by movement, objectives, terrain art, and map thumbnails.
const BATTLEFIELDS = [
  {
    name:'Crown Meadow', biome:'meadow', mission:'Take the ridge watchtower and break the enemy keep.',
    colors:['#a4bf76','#789b5f','#9d8056','#dfc793'],
    routes:[
      [[280,430],[520,235],[1000,175],[1480,235],[1720,430]],
      [[280,520],[700,555],[1300,555],[1720,520]],
      [[280,610],[520,805],[1000,872],[1480,805],[1720,610]],
    ],
    points:[['mine',.5],['tower',.5],['mine',.5]],
  },{
    name:'Tideglass Ford', biome:'ford', mission:'Seize the river sawmill for extra wood and an earlier stronghold upgrade.',
    colors:['#91b7a0','#658f85','#ae8960','#ead5a3'],
    routes:[
      [[280,430],[480,327],[630,202],[1060,202],[1480,292],[1720,430]],
      [[280,520],[600,496],[820,552],[1220,552],[1440,475],[1720,520]],
      [[280,610],[455,735],[720,797],[1210,797],[1510,746],[1720,610]],
    ],
    points:[['tower',.49],['mill',.5],['mine',.53]],
  },{
    name:'Ember Caldera', biome:'caldera', mission:'Flank the twin watchtowers or take the central gold mine to fund a siege.',
    colors:['#886a75','#564755','#9c6f60','#ccaa90'],
    routes:[
      [[280,430],[445,345],[635,345],[805,172],[1195,172],[1365,345],[1555,345],[1720,430]],
      [[280,520],[525,514],[765,460],[1235,460],[1475,514],[1720,520]],
      [[280,610],[490,695],[655,695],[815,855],[1185,855],[1345,695],[1510,695],[1720,610]],
    ],
    points:[['tower',.4],['mine',.5],['tower',.6]],
  },{
    name:'Ice Bowl', biome:'ice', mission:'One road. A 96,000 HP glacier divides the keeps. Both sides muster a free recruit every 8 seconds until it breaks.',
    colors:['#bddfea','#85b8cb','#8dbacb','#dfedf0'],
    routes:[[[280,520],[1720,520]]], laneNames:['Ice Road'], points:[],
    wallHP:96000, draftInterval:8,
  },
];
function terrainPath(c,pts) {
  c.beginPath(); pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
}
function paintTerrain(c,map,thumbnail=false) {
  const g=c.createLinearGradient(0,0,0,1040);
  g.addColorStop(0,map.colors[0]);g.addColorStop(1,map.colors[1]);
  c.fillStyle=g;c.fillRect(0,0,2000,1040);
  c.save();c.lineJoin='round';c.lineCap='round';
  // Hills and tufts use a fixed pattern so the map stays still during battle.
  for(let i=0;i<94;i++){
    const x=(i*433+73)%2000,y=(i*293+37)%1040;
    c.fillStyle=i%2?'rgba(255,244,189,.075)':'rgba(36,44,50,.06)';
    c.beginPath();c.ellipse(x,y,29+i%6*19,8+i%5*7,-.16,0,Math.PI*2);c.fill();
  }
  if(map.biome==='ice'){
    for(const [rx,ry,fill] of [[1050,482,'#91bdce'],[925,424,'#b2d3dc'],[786,348,'#8dbdce'],[685,290,'#b9e6ed']]){
      c.fillStyle=fill;c.beginPath();c.ellipse(1000,530,rx,ry,0,0,Math.PI*2);c.fill();
    }
    for(let i=0;i<32;i++){
      const x=(i*233+36)%1990,y=i%2?75+(i*37)%170:814+(i*31)%167,h=22+i%5*10;
      terrainPath(c,[[x-34,y],[x-4,y-h],[x+4,y-h*.59],[x+14,y-h*.81],[x+40,y]]);
      c.fillStyle='#86b0c8';c.fill();terrainPath(c,[[x-34,y],[x-4,y-h],[x+3,y-h*.19]]);c.fillStyle='#ecf9fc';c.fill();
    }
    for(let i=0;i<20;i++){
      const x=445+i*59,y=i%2?335+(i*31)%95:630+(i*27)%90;
      terrainPath(c,[[x-24,y-13],[x,y],[x+16,y-4],[x+31,y+8]]);c.strokeStyle='#95c2d1';c.lineWidth=2;c.stroke();
    }
  }
  if(map.biome==='ford'){
    const river=[[825,-110],[970,185],[825,355],[1000,550],[897,788],[1094,1110]];
    for(const [width,color] of [[164,'#b6c8a5'],[140,'#54939b'],[98,'#63a8ae'],[3,'#a6d1c9']]){
      terrainPath(c,river);c.lineWidth=width;c.strokeStyle=color;c.stroke();
    }
  }
  if(map.biome==='caldera'){
    for(const crack of [[[570,-50],[745,120],[696,235],[884,358],[1110,323],[1300,398],[1470,360]],[[440,1060],[635,913],[740,932],[920,702],[1145,656],[1320,721],[1570,607],[1660,635]]]){
      for(const [width,color] of [[54,'#55434f'],[27,'#c56850'],[10,'#f5a866'],[3,'#ffdab0']]){
        terrainPath(c,crack);c.strokeStyle=color;c.lineWidth=width;c.stroke();
      }
    }
  }
  for(const road of map.routes){
    for(const [width,color] of [[77,'rgba(37,37,45,.24)'],[68,map.colors[2]],[51,map.colors[3]]]){
      terrainPath(c,road);c.strokeStyle=color;c.lineWidth=width;c.stroke();
    }
    terrainPath(c,road);c.setLineDash([4,22]);c.strokeStyle='rgba(94,69,51,.20)';c.lineWidth=3;c.stroke();c.setLineDash([]);
  }
  if(map.biome==='ford'){
    for(const [x,y] of [[957,202],[999,552],[903,797]]){
      c.fillStyle='#805a43';c.fillRect(x-90,y-34,180,68);
      for(let i=-84;i<88;i+=16){c.fillStyle=i%3?'#c9a579':'#b8976a';c.fillRect(x+i,y-32,14,64);}
      c.fillStyle='#674c42';c.fillRect(x-91,y-37,182,7);c.fillRect(x-91,y+30,182,7);
    }
  }
  if(thumbnail && map.wallHP) {
    c.fillStyle='#3a819e';c.fillRect(966,350,68,300);
    terrainPath(c,[[962,355],[980,276],[998,328],[1018,250],[1041,354]]);
    c.fillStyle='#edfaff';c.fill();
  }
  c.restore();
}
