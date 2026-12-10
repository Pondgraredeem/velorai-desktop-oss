// Original pixel landscape. Deterministic at every display scale.
function landscape(canvas){
 const g=canvas.getContext('2d'),w=480,h=122
 canvas.width=w;canvas.height=h
 let seed=45
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 function rect(x,y,a,b,color){g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),a,b)}
 const glow=g.createRadialGradient(241,78,9,241,78,154)
 glow.addColorStop(0,'#ff935566');glow.addColorStop(.5,'#e45c2820');glow.addColorStop(1,'#e45c2800')
 g.fillStyle=glow;g.fillRect(0,0,w,h)
 for(let i=0;i<140;i++)rect(random()*w,random()*73,1,1,random()>.86?'#ffbc85':'#886651')
 for(let y=-32;y<=32;y++){
  const r=Math.floor(Math.sqrt(1024-y*y))
  if(y>7&&y%5===0)continue
  rect(240-r,52+y,r*2,1,'rgb(255,'+Math.round(157-y*1.8)+','+Math.round(81-y*1.1)+')')
 }
 for(let i=0;i<47;i++)rect(95+random()*276,44+random()*37,Math.floor(random()*25)+2,1,'#ff8c4829')
 const layers=[
 [[0,65],[60,49],[96,66],[142,34],[162,48],[181,43],[209,66],[243,75],[288,49],[302,55],[334,31],[374,62],[417,45],[480,72]],
 [[0,64],[69,33],[117,63],[145,54],[188,77],[218,80],[243,89],[282,68],[313,64],[355,41],[382,48],[418,32],[480,63]],
 [[0,48],[54,58],[92,62],[126,77],[153,76],[211,93],[242,97],[279,88],[328,78],[380,64],[421,56],[480,49]]]
 layers.forEach((points,k)=>{
  let n=0,j=1
  for(let x=0;x<w;x++){
   if(x>points[j][0])j++
   const [a,b]=points[j-1],[c,d]=points[j]
   n=n*.83+(random()-.5)*3.8
   const y=Math.round(b+(d-b)*(x-a)/(c-a)+n)
   rect(x,y,1,h-y,['#a64c2e','#562c25','#242023'][k])
   const light=(x<240)===(b<d)
   if(light||random()>.8)rect(x,y,1,1+Math.floor(random()*(light?6:2)),['#ff985a','#ce5931','#6d3326'][k])
   for(let l=0;l<4;l++)rect(x+(x<240?-1:1)*l*2,y+4+l*2+random()*6,2,1,light?'#ff935642':'#12141660')
   if(k===2&&random()>.57){
    const t=Math.floor((3+Math.abs(x-240)*.098)*random())+2
    for(let v=0;v<t;v++){let r=Math.floor(v*.23*random());rect(x-r,y-t+v+2,2*r+1,1,'#17191b')}
   }
  }
 })
 for(let i=0;i<90;i++){const y=94+random()*18;rect(240+(random()-.5)*(y-90)*4,y,1+Math.floor(random()*9),1,'#ed774990')}
 for(const [x,y] of [[278,23],[290,19],[298,27],[184,32]]){rect(x,y,2,1,'#ffac73');rect(x+2,y+1,1,1,'#ffac73');rect(x+3,y,2,1,'#ffac73')}
}
