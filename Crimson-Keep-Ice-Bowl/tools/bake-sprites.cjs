// Bake the same animated meshes to a transparent battlefield atlas without a GPU.
// Run with Node from any directory after changing a miniature.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const root = path.resolve(__dirname, '..');
require(path.join(root,'vendor/three.min.js'));
const models = vm.runInThisContext(fs.readFileSync(path.join(root,'miniatures.js'),'utf8')+'\nMiniatures');
const T=globalThis.THREE, tile=96, supersample=2, size=tile*supersample;
const actions=[['idle',4],['walk',8],['attack',6]];
const columns=actions.reduce((sum,a)=>sum+a[1],0), width=columns*tile;
const height=models.ids.length*tile, image=Buffer.alloc(width*height*4);
const camera=new T.OrthographicCamera(-1.47,1.47,1.47,-1.47,.1,30);
camera.position.set(-3.8,2.85,5.7); camera.lookAt(0,1.11,0); camera.updateMatrixWorld();
const vp=camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse);
const key=new T.Vector3(-.48,.79,.54).normalize(), eye=camera.position.clone().sub(new T.Vector3(0,1.11,0)).normalize();
const halfway=key.clone().add(eye).normalize();
const pos=new T.Vector3(), normal=new T.Vector3(), normalMatrix=new T.Matrix3(), color=new T.Color();
function render(model,col,row){
  const pixels=new Uint8ClampedArray(size*size*4), depth=new Float32Array(size*size).fill(Infinity);
  model.root.updateMatrixWorld(true);
  model.root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const {position,normal:norm}=mesh.geometry.attributes, index=mesh.geometry.index;
    const vs=[],base=mesh.material.color;
    normalMatrix.getNormalMatrix(mesh.matrixWorld);
    for(let i=0;i<position.count;i++){
      pos.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld).applyMatrix4(vp);
      normal.fromBufferAttribute(norm,i).applyNormalMatrix(normalMatrix);
      const light=.48+.75*Math.max(0,normal.dot(key))+.10*Math.max(0,normal.y);
      const gloss=.32*Math.pow(Math.max(0,normal.dot(halfway)),27);
      color.setRGB(base.r*light+gloss,base.g*light+gloss,base.b*light+gloss).convertLinearToSRGB();
      vs.push([(pos.x+1)*size/2,(1-pos.y)*size/2,pos.z,color.r*255,color.g*255,color.b*255]);
    }
    const count=index?index.count:vs.length;
    for(let i=0;i<count;i+=3){
      const a=vs[index?index.getX(i):i],b=vs[index?index.getX(i+1):i+1],c=vs[index?index.getX(i+2):i+2];
      const det=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
      if(det>=-.001)continue;
      const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(size-1,Math.ceil(Math.max(a[0],b[0],c[0])));
      const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(size-1,Math.ceil(Math.max(a[1],b[1],c[1])));
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const dx=x+.5-c[0],dy=y+.5-c[1];
        const u=((b[1]-c[1])*dx+(c[0]-b[0])*dy)/det,v=((c[1]-a[1])*dx+(a[0]-c[0])*dy)/det,w=1-u-v;
        if(Math.min(u,v,w)<0)continue;
        const p=y*size+x,z=u*a[2]+v*b[2]+w*c[2]; if(z>=depth[p])continue;
        depth[p]=z; for(let k=0;k<3;k++)pixels[4*p+k]=u*a[k+3]+v*b[k+3]+w*c[k+3];
        pixels[4*p+3]=255;
      }
    }
  });
  for(let y=0;y<tile;y++)for(let x=0;x<tile;x++){
    const out=((row*tile+y)*width+col*tile+x)*4;
    const rgb=[0,0,0];let coverage=0;
    for(let j=0;j<supersample;j++)for(let i=0;i<supersample;i++){
      const p=((y*supersample+j)*size+x*supersample+i)*4; if(!pixels[p+3])continue;
      coverage++;for(let k=0;k<3;k++)rgb[k]+=pixels[p+k];
    }
    if(coverage){for(let k=0;k<3;k++)image[out+k]=Math.round(rgb[k]/coverage); image[out+3]=Math.round(255*coverage/(supersample**2));}
  }
}
models.ids.forEach((id,row)=>{
  const model=models.build(id);let col=0;
  for(const [name,frames] of actions)for(let i=0;i<frames;i++){
    models.pose(model,name,i/frames*2*Math.PI);render(model,col++,row);
  }
});
function chunk(tag,bytes){
  const body=Buffer.concat([Buffer.from(tag),bytes]);let crc=0xffffffff;
  for(const b of body){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  const out=Buffer.alloc(body.length+8);out.writeUInt32BE(bytes.length);body.copy(out,4);out.writeUInt32BE((~crc)>>>0,out.length-4);return out;
}
const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
const scan=Buffer.alloc(height*(width*4+1));
for(let y=0;y<height;y++)image.copy(scan,y*(width*4+1)+1,y*width*4,(y+1)*width*4);
fs.writeFileSync(path.join(root,'art/troops.png'),Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(scan,{level:9})),chunk('IEND',Buffer.alloc(0))]));
