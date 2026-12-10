// Model coordinates use X along the column, Y up, and Z across the road.
const TAU=Math.PI*2;
const cloth=[0.8,0.8,0.8,1,0.12];
const binding=[0.77,0.62,0.34,0,0.53];
const steel=[0.55,0.61,0.63,0,0.83];
const mail=[0.27,0.31,0.32,0,0.65];
const bronze=[.49,.33,.16,0,.67], lacquer=[.24,.12,.08,0,.40], silk=[.38,.29,.24,.44,.17], dark=[.13,.12,.10,0,.19];
const leather=[0.22,0.15,0.11,0,0.10];
const skin=[0.75,0.55,0.39,0,0.10];
const ash=[0.38,0.29,0.17,0,0.13];
const iron=[0.16,0.18,0.19,0,0.5];
const white=[0.86,0.85,0.77,0,0.23];
const vadd=(a,b)=>a.map((v,i)=>v+b[i]);
const vsub=(a,b)=>a.map((v,i)=>v-b[i]);
const vmul=(a,f)=>a.map(v=>v*f);
const norm=a=>vmul(a,1/(Math.hypot(...a)||1));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

class Model {
  constructor(){this.triangles=[];this.offset=[0,0,0];this.leg=null;this.yawCos=1;this.yawSin=0;this.stature=1;}
  pose(angle,stature){this.yawCos=Math.cos(angle);this.yawSin=Math.sin(angle);this.stature=stature;}
  vertex(point,normal,material,wind=0){
    const weight=this.leg?Math.max(0,Math.min(1,1-point[1]/this.leg.height)):0;
    const phase=this.leg?this.leg.phase+this.offset[0]*.23+this.offset[2]*.17:0;
    const [x,y,z]=point,[nx,ny,nz]=normal,c=this.yawCos,s=this.yawSin,f=this.stature;
    this.triangles.push((x*c-z*s)*f+this.offset[0],y*f+this.offset[1],(x*s+z*c)*f+this.offset[2],
      nx*c-nz*s,ny,nx*s+nz*c,...material,wind,phase,weight);
  }
  face(a,b,c,material){
    const normal=norm(cross(vsub(b,a),vsub(c,a)));
    this.vertex(a,normal,material);this.vertex(b,normal,material);this.vertex(c,normal,material);
  }
  oval(center,radius,material,sides=10,rings=5) {
    const node=(j,i)=>{
      const y=-Math.PI/2+Math.PI*j/rings,a=TAU*i/sides,c=Math.cos(y);
      const p=[c*Math.cos(a),Math.sin(y),c*Math.sin(a)];
      return [center.map((v,k)=>v+p[k]*radius[k]),norm(p.map((v,k)=>v/radius[k]))];
    };
    let row=Array.from({length:sides+1},(_,i)=>node(0,i));
    for(let j=0;j<rings;j++){
      const next=Array.from({length:sides+1},(_,i)=>node(j+1,i));
      for(let i=0;i<sides;i++){
        const quad=[row[i],next[i],next[i+1],row[i+1]];
        for(const k of j===0?[0,1,2]:j===rings-1?[0,2,3]:[0,1,2,0,2,3])this.vertex(...quad[k],material);
      }
      row=next;
    }
  }
  // A tapered shaft between any two joints, with smooth normals round its perimeter.
  rod(a,b,r0,r1,material,sides=6) {
    const direction=norm(vsub(b,a));
    const u=norm(cross(direction,Math.abs(direction[1])<0.85?[0,1,0]:[0,0,1]));
    const v=cross(direction,u);
    const ring=i=>vadd(vmul(u,Math.cos(i*TAU/sides)),vmul(v,Math.sin(i*TAU/sides)));
    for(let i=0;i<sides;i++){
      const p=ring(i),q=ring(i+1);
      const ap=vadd(a,vmul(p,r0)),aq=vadd(a,vmul(q,r0));
      const bp=vadd(b,vmul(p,r1)),bq=vadd(b,vmul(q,r1));
      this.vertex(ap,p,material);this.vertex(aq,q,material);this.vertex(bq,q,material);
      this.vertex(ap,p,material);this.vertex(bq,q,material);this.vertex(bp,p,material);
      this.face(b,bp,bq,material);
    }
  }
  // Stacked elliptical cross-sections allow a shoulder, jaw or a horse's withers to taper.
  loft(sections,material,sides=10) {
    for(let j=0;j<sections.length-1;j++){
      const point=(section,i)=>{
        const [x,y,z,rx,rz]=section,angle=i*TAU/sides;
        return [x+rx*Math.cos(angle),y,z+rz*Math.sin(angle)];
      };
      for(let i=0;i<sides;i++){
        const bottom=sections[j],top=sections[j+1];
        const a=point(bottom,i),b=point(top,i),c=point(top,i+1),d=point(bottom,i+1);
        const generator=vsub(b,a);
        const normal=(k)=>{
          const ang=k*TAU/sides, tangent=[-bottom[3]*Math.sin(ang),0,bottom[4]*Math.cos(ang)];
          return norm(cross(generator,tangent));
        };
        const n0=normal(i),n1=normal(i+1);
        this.vertex(a,n0,material);this.vertex(b,n0,material);this.vertex(c,n1,material);
        this.vertex(a,n0,material);this.vertex(c,n1,material);this.vertex(d,n1,material);
      }
    }
    const top=sections[sections.length-1];
    for(let i=0;i<sides;i++){
      const angle=i*TAU/sides,next=(i+1)*TAU/sides;
      this.face([top[0],top[1],top[2]],[top[0]+top[3]*Math.cos(next),top[1],top[2]+top[4]*Math.sin(next)],
        [top[0]+top[3]*Math.cos(angle),top[1],top[2]+top[4]*Math.sin(angle)],material);
    }
  }
}

function horse(m,coat,gait) {
  const hair=[coat[0]*.28,coat[1]*.26,coat[2]*.24,0,.16];
  for(const x of [-2.45,2.35])for(const z of [-.88,.88]){
    const hind=x<0,travel=(x*z>0?1:-1)*gait;
    m.leg={height:4.75,phase:x*z>0?0:Math.PI};
    const stifle=[x+(hind?.52:-.16)+travel*.18,3.28,z];
    const knee=[x+(hind?-.30:.12)+travel*.75,1.98,z+.06];
    const fetlock=[x+travel-.18,.70,z],foot=[x+travel+.10,.13,z];
    m.rod([x,4.82,z],stifle,.63,.45,coat,7);m.rod(stifle,knee,.46,.31,coat,7);
    m.rod(knee,fetlock,.27,.19,coat);m.rod(fetlock,foot,.24,.28,hair);
    m.oval([foot[0]+.12,.17,z],[.40,.19,.29],iron,7,3);
  }
  m.leg=null;
  m.oval([-.18,4.91,0],[3.48,1.37,1.40],coat,14,7);
  m.oval([-2.28,4.83,0],[1.46,1.58,1.27],coat,12,6);
  m.oval([2.05,4.99,0],[1.34,1.61,1.19],coat,12,6);
  m.loft([[1.91,5.40,0,1.42,1.0],[2.27,6.34,0,1.33,.90],[2.81,7.27,0,.99,.70],[3.43,8.28,0,.61,.47]],coat,12);
  m.loft([[4.78,6.75,0,.46,.45],[4.63,7.12,0,.69,.55],[4.14,7.65,0,.85,.61],[3.68,8.28,0,.74,.62],[3.45,8.48,0,.43,.46]],coat,12);
  m.oval([4.79,6.90,0],[.57,.33,.49],hair,9,4);
  for(const z of [-1,1]){
    m.loft([[3.41,8.30,z*.34,.24,.19],[3.44,8.69,z*.43,.19,.14],[3.47,9.09,z*.51,.065,.065]],coat,6);
    m.oval([4.01,7.92,z*.57],[.13,.12,.09],dark,6,3);
    m.rod([3.59,8.14,z*.54],[4.74,7.12,z*.51],.085,.084,leather,5);
    m.rod([4.74,7.17,z*.52],[4.15,7.0,z*.53],.105,.1,binding,5);
    m.rod([4.5,7.05,z*.58],[1.29,6.72,z*.93],.065,.065,leather,4);
    m.rod([1.29,6.72,z*.93],[.47,7.25,z*.79],.066,.067,leather,4);
  }
  m.loft([[1.58,5.91,0,.80,.47],[1.78,6.52,0,.57,.37],[2.37,7.35,0,.49,.30],[2.96,8.15,0,.42,.24],[3.35,8.58,0,.38,.16]],hair,9);
  m.loft([[-4.47,2.39,.20,.13,.12],[-4.19,2.88,.13,.33,.23],[-3.81,3.75,.10,.37,.33],[-3.43,4.71,.05,.51,.32],[-3.05,5.43,0,.38,.37]],hair,9);
  m.loft([[-.35,4.89,0,1.65,1.43],[-.35,5.14,0,1.90,1.52],[-.38,6.37,0,1.37,1.03]],silk,12);
  m.loft([[-.33,4.96,0,1.70,1.46],[-.33,5.10,0,1.84,1.51]],binding,12);
  m.loft([[-.3,6.05,0,1.47,1.11],[-.30,6.54,0,1.29,.82]],leather,10);
  for(const z of [-1,1])m.rod([-.5,6.25,z*.87],[-.36,4.14,z*1.4],.15,.15,leather,4);
}

function shield(m,z){
  const contour=[[0,-1.30],[-.70,-1.01],[-.90,.36],[-.68,1.00],[0,1.21],[.68,1.00],[.90,.36],[.70,-1.01]];
  // Lacquered wood, a raised central spine and rolled bronze edging.
  const c=[1.0,3.86,z],rim=contour.map(([w,y])=>[c[0]-.74*w,y+c[1],c[2]+.68*w]);
  for(let i=0;i<rim.length;i++){
    const a=rim[i],b=rim[(i+1)%rim.length];m.face([c[0]+.24,c[1],c[2]+.25],b,a,i%2?lacquer:bronze);
    m.rod(a,b,.075,.075,bronze,5);
  }
  m.rod([1.14,2.73,z+.14],[1.17,4.91,z+.17],.06,.065,binding,4);
  m.oval([1.23,3.92,z+.28],[.16,.31,.33],bronze,8,4);
}
function bow(m,raised){
  const x=raised?1.76:1.32;
  const grip=[x,4.32,-.64],top=[x-.78,6.40,-.72],bottom=[x-.70,2.28,-.72];
  const points=[bottom,[x-.01,2.65,-.69],[x+.18,3.46,-.65],grip,[x+.17,5.19,-.65],[x-.02,6.02,-.68],top];
  for(let i=1;i<points.length;i++)m.rod(points[i-1],points[i],.105,.085,i===2||i===4?lacquer:ash,5);
  const draw=raised?[.13,5.07,-.70]:[x-.75,4.3,-.72];
  m.rod(top,draw,.035,.035,white,4);m.rod(draw,bottom,.035,.035,white,4);
  if(raised){m.rod(draw,[x+.83,4.1,-.68],.045,.04,ash,4);m.rod([x+.63,4.17,-.68],[x+.91,4.05,-.68],.11,0,steel,4);}
}

function warrior(m,base,mounted,gear,variant=0) {
  const old=m.offset;m.offset=vadd(old,base);
  const archer=gear==='bow',flag=gear==='flag',front=variant%3===0,draw=archer && variant%3!==1;
  for(const z of [-1,1]){
    if(!mounted)m.leg={height:2.82,phase:z<0?0:Math.PI};
    const hip=[-.02,2.78,z*.45],knee=[mounted?.80:.13+z*.17,1.63,z*(mounted?1.27:.54)];
    const ankle=[mounted?.46:z*(front?.63:.37),.26,z*(mounted?1.29:.61)];
    m.rod(hip,knee,.52,.40,silk,7);m.rod(knee,ankle,.39,.27,leather,7);
    m.oval([ankle[0]+.20,.23,ankle[2]],[.47,.25,.30],dark,8,3);
    m.rod([ankle[0],.70,ankle[2]],[ankle[0],.83,ankle[2]],.31,.31,bronze,6);
  }
  m.leg=null;
  m.loft([[-.08,2.15,0,.84,1.00],[-.10,2.66,0,.86,1.04],[0,3.57,0,.59,.79],[.05,4.68,0,.70,.97],[.05,5.11,0,.49,.67]],silk,11);
  const graphite=variant%3===1?iron:mail;
  for(const [h,rx,rz] of [[2.35,.85,1.07],[2.72,.81,1.00],[3.42,.72,.89],[3.79,.73,.96],[4.15,.73,1.01],[4.51,.73,1.05]]){
    m.loft([[-.05,h,0,rx,rz],[-.02,h+.12,0,rx*.99,rz*1.01],[.02,h+.36,0,rx*.87,rz*.90]],graphite,10);
  }
  m.loft([[.01,3.18,0,.78,.96],[.01,3.42,0,.75,.90]],leather,10);
  m.oval([.74,3.32,0],[.12,.14,.24],binding,6,3);
  m.rod([.55,4.88,-.70],[.63,3.48,.66],.13,.13,leather,5);
  m.loft([[.17,4.98,0,.32,.37],[.23,5.22,0,.46,.51],[.14,5.65,0,.55,.54],[.02,5.91,0,.53,.50]],skin,10);
  m.oval([.66,5.50,0],[.14,.16,.14],skin,7,3);
  if(archer && variant%3!==0){
    m.oval([-.09,5.82,0],[.67,.53,.62],dark,10,5);
    m.loft([[.02,5.66,0,.68,.64],[.02,5.85,0,.67,.64]],lacquer,12);
    m.oval([-.33,6.31,0],[.28,.31,.25],dark,8,4);
  }else{
  m.loft([[0,5.63,0,.67,.69],[-.03,5.82,0,.73,.73],[-.04,6.10,0,.67,.66],[-.05,6.36,0,.45,.42],[-.07,6.52,0,.14,.13]],steel,12);
  m.loft([[.01,5.72,0,.74,.75],[-.01,5.81,0,.75,.75]],bronze,12);
  }
  for(const z of [-1,1]){
    if(!archer)m.loft([[-.17,5.06,z*.48,.29,.10],[-.12,5.48,z*.56,.40,.15],[-.11,5.80,z*.57,.43,.14]],graphite,6);
    m.oval([-.03,4.80,z*.83],[.47,.35,.44],graphite,9,4);
  }
  if(flag || mounted){
    m.rod([-.06,6.48,0],[-.18,6.83,0],.11,.14,binding,6);
    m.loft([[-.85,6.38,0,.16,.10],[-.64,6.74,0,.45,.15],[-.35,6.91,0,.45,.17],[-.18,7.06,0,.16,.08]],cloth,8);
  }
  const left=archer?[1.63,4.32,-.64]:mounted?[.78,4.00,-.78]:[1.02,3.85,-.84];
  const right=draw?[.16,5.08,.08]:[1.08,3.89,.76];
  for(const [z,hand] of [[-1,left],[1,right]]){
    const elbow=draw&&z===1?[-.90,4.57,.90]:archer&&z<0?[.94,4.24,-.87]:[.18,4.05,z*1.01];
    m.rod([0,4.74,z*.87],elbow,.35,.29,silk,7);m.rod(elbow,hand,.26,.20,leather,7);
    m.oval(hand,[.23,.24,.22],skin,7,3);
  }
  if(gear==='spear'){
    const tilt=mounted?3.34:front?.83:1.81;
    const low=[.97-tilt*.42,.53,-.85],socket=[.97+tilt*.70,8.68,-.79],tip=[.97+tilt*.86,10.28,-.77];
    m.rod(low,socket,.12,.115,ash,6);m.rod(socket,tip,.32,.01,steel,4);
    m.rod([socket[0]-.03,8.50,-.79],[socket[0]+.04,8.80,-.79],.18,.18,bronze,6);
    if(!mounted)shield(m,.70);
  }else if(gear==='bow'){
    bow(m,draw);m.rod([-.69,3.04,.33],[-.82,5.17,.92],.31,.36,leather,7);
    for(const k of [-1,0,1]){
      m.rod([-.78,5.10,.86+k*.14],[-.99+k*.10,6.05,.99+k*.18],.055,.055,ash,4);
      m.rod([-.93+k*.08,5.82,.98+k*.17],[-.99+k*.10,6.10,.99+k*.18],.15,.04,white,4);
    }
  }
  m.offset=old;
}
function standard(m,height) {
  const poleX=.78,poleZ=.94;
  m.rod([poleX,1.04,poleZ],[poleX,height+.45,poleZ],.145,.12,ash,8);
  m.rod([poleX,height+.29,poleZ],[poleX,height+1.39,poleZ],.40,.02,binding,6);
  m.rod([poleX+.28,height-.1,poleZ],[-6.04,height-.1,poleZ],.115,.13,binding,6);
  const width=5.65,length=7.1,cols=14,rows=15;
  const node=(u,v)=>{
    const fork=v>.75?Math.pow((v-.75)*4,1.4)*(.15+.85*Math.pow(Math.sin(u*Math.PI*3),2)):0;
    return [poleX-.12-u*width,height-.28-v*length-fork,poleZ+.57*Math.sin(u*5.8-v*1.7)+.20*Math.sin(u*10.2+v*3.1)];
  };
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const x=(i+.5)/cols,y=(j+.5)/rows;
    // An embroidered lozenge and a broken sun ring, set inside a dark selvedge.
    const radius=Math.hypot((x-.5)*1.07,(y-.43)*1.27);
    const device=(radius>.165 && radius<.232 && (y<.48 || Math.abs(x-.5)>.08)) ||
      Math.abs(x-.5)*1.65+Math.abs(y-.43)<.105;
    const mat=j===0||i===0||i===cols-1||j===rows-1?bronze:device?white:cloth;
    for(const [du,dv] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      const u=(i+du)/cols,v=(j+dv)/rows;
      m.vertex(node(u,v),norm([.53*Math.cos(u*5.8-v*1.7),-.10,1]),mat,Math.sin(u*Math.PI*.89)*(.15+.85*v));
    }
  }
  for(const u of [.08,.49,.92]){
    const p=node(u,1);m.rod(p,[p[0]-.25,p[1]-.80,p[2]+.18],.105,.035,binding,5);
  }
}
const horseCoats=[[.46,.29,.19,0,.21],[.28,.23,.20,0,.20],[.57,.55,.49,0,.24],[.29,.19,.14,0,.22]];

export function formationGeometry(company=0){
  const m=new Model(),patrol=company===1,enemy=company===2;
  for(const [i,[x,z]] of (patrol?[[1,1],[7,-4]]:enemy?[[5,1],[0,-4]]:[[1,-3],[7,4]]).entries()){
    m.offset=[x,0,z];m.pose(.085*(i?1:-1),i?.94:1.05);horse(m,horseCoats[(i+company+1)%4],.46+.21*i);
    warrior(m,[-.39,3.92,0],true,i?'spear':'flag',i+company);
    if(!i)standard(m,16.1);
  }
  const spacing=patrol?4.0:4.5;
  for(let rank=0;rank<3;rank++)for(let file=0;file<2;file++){
    m.offset=[-3.1-rank*4.2+(file?-.35:.48),0,(file-.5)*spacing*1.45+.44*(rank%2)];
    m.pose(((rank+file)%3-1)*.14,1+.026*(rank-1));
    warrior(m,[0,0,0],false,(patrol?file===1:rank===2)?'bow':'spear',rank*2+file);
  }
  return new Float32Array(m.triangles);
}

const files={
  cavalry:[[8,0],[-.8,-4.6],[-1,4.5],[-8.6,-7.8],[-8.8,.2],[-8.1,8.1],[-15.4,-11.4],[-15.5,-4.1],[-15.3,5.9]],
  shield:[[.2,.35],[4.1,-4.2],[4.1,4.2],[4.1,.0],[-2.1,-7.5],[-2.1,7.4],[-3.0,-3.5],[-2.9,3.5],[-6.9,.3]],
  archer:[[-4.7,.4],[4.1,-6.7],[1.6,6.2],[6.8,.6],[-1.0,-10.5],[-2.4,10.0],[-7.6,-5.7],[-8.7,6.7],[-10.8,.2]]
};
export function battleFormationGeometry(style) {
  const model=new Model(),riding=style==='cavalry',ends=[];
  for(const [i,[x,z]] of files[style].entries()){
    model.offset=[x,0,z];model.pose([-.13,.12,.21,-.21,.07,-.04,.16,-.12,.04][i],[1.04,.97,.93,1,.95,1.02,.98,.94,1.01][i]);
    if(riding)horse(model,horseCoats[(i*3+1)%4],.18+.27*(i%3));
    const gear=i===0?'flag':style==='archer'?'bow':'spear';
    warrior(model,riding?[-.39,3.92,0]:[0,0,0],riding,gear,i);
    if(i===0)standard(model,riding?15.9:11.3);
    if(i%3===2)ends.push(model.triangles.length/14);
  }
  const vertices=new Float32Array(model.triangles);
  vertices.cohortEnds=ends;
  return vertices;
}

const timber=[.48,.36,.23,0,.13],timberLight=[.59,.46,.31,0,.16];
const masonry=[.58,.56,.48,0,.11],roofTile=[.31,.35,.37,0,.30];
const linen=[.76,.70,.53,0,.08],earth=[.49,.44,.33,0,.03];
function panel(m,a,b,c,d,material){
  m.face(a,b,c,material);m.face(a,c,d,material);
}
function block(m,x,y,z,width,height,depth,material){
  const rx=width/2,rz=depth/2;
  const corners=[[-rx,-rz],[-rx,rz],[rx,rz],[rx,-rz]];
  for(let i=0;i<4;i++){
    const [ax,az]=corners[i],[bx,bz]=corners[(i+1)%4];
    panel(m,[x+ax,y,z+az],[x+bx,y,z+bz],[x+bx,y+height,z+bz],[x+ax,y+height,z+az],material);
  }
  panel(m,...corners.map(([dx,dz])=>[x+dx,y+height,z+dz]),material);
}
function watchtower(m,x,z) {
  m.offset=[x,0,z];
  block(m,0,.1,0,5.4,.68,4.8,masonry);
  for(const dx of [-1.91,1.91])for(const dz of [-1.65,1.65]){
    block(m,dx,.72,dz,.60,7.65,.60,timber);
  }
  block(m,0,3.95,0,5.75,.74,5.16,timberLight);
  for(const dz of [-2.19,2.19])block(m,0,4.69,dz,5.1,1.02,.39,timber);
  for(const dx of [-2.37,2.37])block(m,dx,4.69,0,.38,1.02,4.3,timber);
  // Four hipped roof slopes flare out from the ridge above the sentry platform.
  const corners=[[-3.9,7.73,-3.32],[-3.9,7.73,3.32],[3.9,7.73,3.32],[3.9,7.73,-3.32]];
  const ridge=[[-1.45,10.0,0],[-1.45,10.0,0],[1.45,10.0,0],[1.45,10.0,0]];
  for(let i=0;i<4;i++){
    const j=(i+1)%4,a=corners[i],b=corners[j],mid=[(a[0]+b[0])*.5,7.39,(a[2]+b[2])*.5];
    m.face(a,mid,ridge[i],roofTile);m.face(mid,b,ridge[j],roofTile);
    if(ridge[i][0]!==ridge[j][0])m.face(mid,ridge[j],ridge[i],roofTile);
    m.rod(a,mid,.12,.12,timberLight,4);m.rod(mid,b,.12,.12,timberLight,4);
  }
  m.rod(ridge[0],ridge[2],.19,.19,roofTile,6);
}

export function garrisonGeometry() {
  const m=new Model();
  block(m,0,.02,0,22,.23,15.6,earth);
  const post=(x,z,h)=>{
    m.rod([x,.2,z],[x,h-.6,z],.32,.30,timber,5);
    m.rod([x,h-.6,z],[x,h,z],.30,.02,timberLight,5);
  };
  for(const z of [-7.1,7.1]){
    for(let i=-10;i<=10;i+=1){
      if(z>0 && i>=1 && i<=4)continue;
      post(i,z,2.76+.28*Math.cos(i*1.19));
    }
  }
  for(const x of [-10,10])for(let z=-6;z<=6;z++)post(x,z,2.66+.25*Math.cos(z*1.31));
  for(const x of [.2,4.9])block(m,x,.2,7.1,.73,4.14,.72,timber);
  block(m,2.55,4.03,7.1,6.3,.64,1.15,timberLight);
  watchtower(m,-5.97,-3.26);
  m.offset=[3.7,0,-2.46];
  const apexL=[-2.8,3.64,0],apexR=[2.8,3.64,0];
  for(const z of [-2.4,2.4]){
    const a=[-3.4,.38,z],b=[3.4,.38,z];
    if(z>0)panel(m,a,b,apexR,apexL,linen);else panel(m,b,a,apexL,apexR,linen);
  }
  m.face([-3.4,.38,-2.4],[-3.4,.38,2.4],apexL,linen);
  m.face([3.4,.38,2.4],[3.4,.38,-2.4],apexR,timber);
  m.offset=[6.5,0,4.68];standard(m,13.1);
  return new Float32Array(m.triangles);
}
