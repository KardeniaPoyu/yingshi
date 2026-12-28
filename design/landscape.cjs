const fs=require('fs'), vm=require('vm');
const {createCanvas,Path2D}=require('@napi-rs/canvas'),sharp=require('sharp');
let seed=26417;
function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const lerp=(x,y,t)=>x+(y-x)*t;
const W=1000,H=264,S=2.25;
const canvas=createCanvas(Math.round(W*S),Math.round(H*S)),g=canvas.getContext('2d');g.scale(S,S);
function grad(x,y,u,v,stops){const a=g.createLinearGradient(x,y,u,v);for(const [t,c]of stops)a.addColorStop(t,c);return a}
function fill(c,x=0,y=0,w=W,h=H){g.fillStyle=c;g.fillRect(x,y,w,h)}
function ellipse(x,y,w,h,c){g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);g.fillStyle=c;g.fill()}
function path(d,c){g.fillStyle=c;g.fill(new Path2D(d))}
function line(x,y,x2,y2,c,w){g.beginPath();g.strokeStyle=c;g.lineWidth=w;g.moveTo(x,y);g.lineTo(x2,y2);g.stroke()}
function noise(n,s,a){let arr=Array.from({length:n+3},()=>rnd()*2-1);return x=>{let k=Math.floor(x/s),v=x/s-k;return a*lerp(arr[k%n],arr[(k+1)%n],v*v*(3-2*v))}}
fill(grad(0,0,0,H,[[0,'#e5eedf'],[.29,'#f9ecd0'],[.55,'#ffd296'],[1,'#badbca']]));
const sunX=790,sunY=84;
let glow=g.createRadialGradient(sunX,sunY,28,sunX,sunY,185);glow.addColorStop(0,'#ffe2a5');glow.addColorStop(.6,'#ffdb9b70');glow.addColorStop(1,'#fee7c500');fill(glow);
ellipse(sunX,sunY,37,37,grad(0,48,0,124,[[0,'#fb753c'],[1,'#ffb252']]));
for(let i=0;i<95;i++){let x=450+rnd()*600,y=12+Math.pow(rnd(),.65)*112,l=rnd()**2*90;
ellipse(x,y,l,.32+rnd()*.76,'rgba(255,254,228,'+(rnd()*.34)+')')}
for(let [x,y,w]of [[830,75,54],[689,76,65],[752,100,63],[930,41,58],[612,65,35],[922,64,56]]){
 for(let i=0;i<18;i++)ellipse(x+(rnd()-.5)*w*1.8,y+2*(rnd()+rnd()-1)*3,rnd()*w,.12+rnd()*1,'rgba(255,248,219,'+(.045+rnd()*.15)+')')
}
const shore=169;
function pine(x,b,h,c) {
 g.fillStyle=c;g.beginPath();g.moveTo(x,b-h);
 for(let side of [-1,1]){
  for(let q=1;q<13;q++){
   let a=side<0?q:13-q,v=a/13;
   g.lineTo(x+(.13+rnd()*.10)*h*v*side,b-(1-v)*h);
   g.lineTo(x+(.04+rnd()*.07)*h*v*side,b-(1-v)*h);
  }
  if(side<0)g.lineTo(x,b)
 }
 g.closePath();g.fill()
}
function ridge(points,base,color,d,trees=0) {
  let f=[noise(110,33,d*1.05),noise(170,11,d*.65),noise(400,4.4,d*.35),noise(1024,1.3,d*.19),noise(2200,.42,d*.1)];
  let pts=[],x0=points[0][0],j=0;
  for(let x=x0;x<points.at(-1)[0];x+=.48){
    while(x>points[j+1][0]&&j<points.length-2)j++;
    let a=points[j],b=points[j+1],t=(x-a[0])/(b[0]-a[0]),y=lerp(a[1],b[1],t)+f.reduce((z,n)=>z+n(x),0);
    pts.push([x,y]);if(trees&&y<base-2&&rnd()<.6){let h=trees*(.18+rnd()**2);pine(x,y+1,h,typeof color=='string'?color:color[0])}
  }
  g.beginPath();g.moveTo(x0,base);
  for(let [x,y]of pts)g.lineTo(x,y);
  g.lineTo(points.at(-1)[0],base);g.closePath();
  g.fillStyle=typeof color=='string'?color:grad(0,Math.min(...points.map(p=>p[1])),0,base,[[0,color[0]],[1,color[1]]]);g.fill();
}
ridge([[360,140],[570,102],[610,119],[648,96],[662,101],[698,120],[715,113],[751,124],[782,119],[794,112],[844,134],[894,81],[1002,105]],shore+4,['#cfbf95','#fde0b1'],4.9);
ridge([[340,109],[525,65],[553,87],[568,85],[596,110],[616,101],[663,123],[692,127],[729,138],[763,135],[781,146],[824,135],[863,110],[888,111],[921,76],[957,89],[1004,66]],shore+4,['#80a9a0','#e8d5a7'],6.2);
ridge([[335,125],[553,100],[607,123],[651,114],[690,136],[727,144],[751,152],[796,154],[823,141],[862,147],[894,127],[932,102],[955,115],[990,87],[1004,93]],shore+3,['#578c85','#bfd1ab'],4.2);
ridge([[715,173],[760,159],[804,164],[842,154],[877,138],[912,139],[960,119],[973,122],[1004,110]],shore+3,['#438881','#7ea79a'],3.1,2.8);
ridge([[390,160],[510,111],[580,130],[621,146],[637,141],[674,149],[697,157],[740,168],[798,172]],shore+2,['#498b84','#94b7a1'],3.3,3.5);
fill(grad(0,shore,0,H,[[0,'#f9dfad'],[.26,'#cbd9b3'],[.57,'#99c7b7'],[1,'#5fa8a4']]),0,shore,W,H-shore);
fill(grad(620,0,960,0,[[0,'#97bfb100'],[.495,'#ffc173ad'],[.82,'#639e9908'],[1,'#33716e77']]),0,shore,W,H-shore);
for(let i=0;i<810;i++){
 let x=450+560*rnd(),y=shore+(H-shore)*rnd(),w=(2+rnd()**3*55)*(1+(y-shore)/160);
 ellipse(x,y,w,.12+rnd()*.35,rnd()<.5?'rgba(255,241,186,'+rnd()*.64+')':'rgba(53,120,116,'+rnd()*.16+')')
}
for(let i=0;i<180;i++){
 let y=shore+(H-shore)*rnd(),x=sunX+((rnd()+rnd()+rnd())-1.5)*(25+(y-shore)*.56);
 ellipse(x,y,1+rnd()**2*20,.23+rnd()*.6,'rgba(255,253,201,'+rnd()*.88+')')
}
ridge([[834,185],[866,178],[894,173],[907,164],[935,157],[959,143],[981,149],[1004,128]],184,['#226260','#427e73'],2.5,9);
ellipse(932,184,86,1.3,'#518d80');
ridge([[345,200],[526,134],[571,136],[616,154],[649,168],[667,170],[710,196],[769,202]],197,['#2a6764','#4d887d'],3.1,8);
ridge([[370,212],[488,152],[533,156],[557,179],[620,187],[648,200],[680,204],[696,213]],211,['#174f51','#35776d'],2.9,12);
ellipse(556,211,156,2,'#438776');
for(let i=0;i<46;i++)ellipse(600+rnd()*100,212+rnd()*21,3+rnd()*33,rnd()*.6,'#31787455');
ridge([[847,239],[868,232],[907,221],[918,206],[962,185],[980,183],[1005,170]],236,['#104c50','#286864'],3.1,15);
ellipse(945,236,105,2.3,'#286864');
for(let i=0;i<37;i++)ellipse(906+rnd()*140,237+rnd()*28,4+rnd()*41,rnd()*1.2,'#235d5777');
ridge([[879,278],[912,253],[945,250],[974,228],[1005,216]],268,'#164e50',2.4,17);
for(let [x,y,h]of [[940,221,48],[955,213,66],[963,204,38],[986,191,88],[997,186,69],[930,221,35],[533,169,58],[571,180,49]])pine(x,y,h,'#184f51');
// One small wooden fishing skiff in the sunlit channel.
g.save();g.translate(774,216);g.scale(.85,.85);
path('M-26 -3 Q-3 0 25 -4 L19 1 Q-3 4 -19 1Z','#153d3b');
path('M-12 -1 Q-11 -10 -3 -10 Q3 -10 5 -1Z','#2b5851');
path('M-12 -1 Q-11 -9 -5 -10 L-5 -1Z','#be7340');
line(11,-3,11,-18,'#173f40',1.5);line(11,-13,15,-4,'#173f40',3);
ellipse(11,-18,2.1,2,'#193f3c');path('M5 -19 12 -22 17 -19Z','#173e3d');
line(3,-10,34,-24,'#254542',.8);line(34,-24,36,2,'#395b53',.3);
for(let i=0;i<16;i++)ellipse((rnd()-.5)*33,4+rnd()*10,1+rnd()*8,rnd()*.77,'#22524c77');
g.restore();
for(let [x,y,v,r]of [[685,59,.9,-.13],[720,47,.58,.22],[703,72,.44,-.06],[870,94,.56,.08],[883,85,.35,-.18]]){
 g.save();g.translate(x,y);g.scale(v,v);g.rotate(r);
 path('M-18 -6 Q-8 -4 0 1 Q6 -9 21 -11 Q10 -8 3 2 L6 1 Q3 4 -.5 4 L-5 6 -3 3 Q-10 -3 -18 -6Z','#1d514e');g.restore()
}
fill(grad(0,0,700,0,[[0,'#f9f5e8'],[.51,'#f9f5e8'],[.65,'#f9f4e8ed'],[.78,'#f9f5e8bc'],[.9,'#fcf2db62'],[1,'#fae8c800']]));
let img=g.getImageData(0,0,canvas.width,canvas.height),pix=img.data;
for(let i=0;i<pix.length;i+=4){
  let a=(rnd()+rnd()+rnd()-1.5)*(2.4+6.2*Math.max(0,Math.min(1,((i/4%canvas.width)/canvas.width-.35)*3.4)));
  pix[i]+=a;pix[i+1]+=a;pix[i+2]+=a;
}
g.resetTransform();g.putImageData(img,0,0);
(async()=>{
 await sharp(canvas.toBuffer('image/png')).webp({quality:92,effort:6}).toFile('src/ui/lake.webp');
 await sharp('src/ui/lake.webp').resize(1000).png().toFile('design/lake.png');
 const src=fs.readFileSync('src/ui/icons.js','utf8');
 const svg=vm.runInNewContext(src+'\nbrand').replace('viewBox','xmlns="http://www.w3.org/2000/svg" viewBox');
 const iconImgs=[],sizes=[16,24,32,48,64,128,256],head=Buffer.alloc(6+16*sizes.length);
 head[2]=1;head[4]=sizes.length;let offset=head.length;
 for(let i=0;i<sizes.length;i++){
   let dim=sizes[i],buf=await sharp(Buffer.from(svg),{density:550}).resize(dim,dim).png().toBuffer();
   let idx=6+i*16;head[idx]=head[idx+1]=dim%256;head[idx+4]=1;head[idx+6]=32;head.writeUInt32LE(buf.length,idx+8);head.writeUInt32LE(offset,idx+12);offset+=buf.length;iconImgs.push(buf)
 }
 fs.writeFileSync('src/app.ico',Buffer.concat([head,...iconImgs]))
})();

