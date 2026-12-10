import {formationGeometry,garrisonGeometry} from './field-model-geometry.js';

const mapWidth=1600,mapHeight=900;
const groundDepth=0.55;
const clamp=(v,low,high)=>Math.max(low,Math.min(high,v));
const atOffset=(point,x,y)=>[point[0]+x,point[1]+y];
export function fieldModelScale(kind,y){return kind==='garrison'?1.46:1.80+.32*y/mapHeight;}

// Surveyed build pads keep the timber footings on a bank, clearing or pass
// beside each map label. The four stone cities already exist in the base terrain.
const garrisonOffsets=[
  [42,29],[-8,40],[-17,36],[12,39],[-33,44],[10,37],
  [83,45],[-4,38],null,[29,40],[-13,32],[10,35],
  null,[-36,31],[-23,37],[-94,-7],[-11,39],null,
  [44,41],[-49,40],[6,39],null,[27,34],[-15,39],
  [30,28],[24,33],[-12,38],[76,-12],[43,33],[8,35]
];
export function fieldGarrisons(world,points){
  return world.tiles.filter(t=>t.kind==='land' && (t.owner==='player' || t.owner==='enemy')).map(t=>{
    const [dx,dy]=garrisonOffsets[t.id];
    return {id:t.id,side:t.owner,point:atOffset(points[t.id],dx,dy),bearing:-.42,company:t.owner==='player'?0:2};
  });
}

function travelling(side,company,start,end,order,at) {
  const duration=Math.max(1,order.at-order.started);
  const f=clamp((at-order.started)/duration,0,1);
  const dx=end[0]-start[0],dy=end[1]-start[1];
  return {side,company,point:[start[0]+dx*f,start[1]+dy*f],route:{from:start,to:end,started:order.started,at:order.at},
    bearing:Math.atan2(dy/groundDepth,dx),marching:f<1};
}

export function armyRoute(world,points,company,tile){
  const home=points[world.home],start=company===0?atOffset(home,205,70):atOffset(home,151,97);
  const end=tile===world.home?start:company===0?atOffset(points[tile],-11,22):atOffset(points[tile],14,25);
  return {from:start,to:end};
}

// Keep the presentation on the campaign clock. All anchors use the same frame as the map pins.
export function fieldFormations(world,points,at) {
  const units=[];
  for(const [company,army] of world.armies.entries()){
    if(!army.troops)continue;
    const order=army.busy;
    const {from:camp,to:end}=armyRoute(world,points,company,points[order?.tile]?order.tile:world.home);
    if(order && order.type!=='recruit' && order.tile!==world.home && points[order.tile]){
      units.push(travelling('player',company,camp,end,order,at));
    }else{
      units.push({side:'player',company,point:camp,bearing:company===0 ? .29 : -.34,marching:false});
    }
  }
  const attack=world.invasion;
  if(attack?.troops && points[attack.from] && points[attack.tile]){
    // Seven-day saves created before issue times were recorded used a two-minute warning.
    const started=attack.started??attack.at-(world.season==='monthly'?16*3600000:120000);
    const origin=atOffset(points[attack.from],-18,18),end=atOffset(points[attack.tile],-16,26);
    units.push(travelling('enemy',2,origin,end,{started,at:attack.at},at));
  }
  return units;
}

const vertexSource=`
attribute vec3 aPosition, aColor;
attribute vec4 aNormalCloth, aMaterial;
attribute float aPhase;
attribute vec4 aCampPose;
attribute vec3 aCampTint;
uniform vec2 uOrigin, uView;
uniform vec3 uTint;
uniform float uHeading, uScale, uTime, uMarch, uOutposts;
uniform mediump float uShadow;
varying mediump vec3 vNormal;
varying lowp vec3 vAlbedo;
varying mediump vec3 vMaterial;
void main() {
  float heading=mix(uHeading,aCampPose.w,uOutposts);
  vec2 origin=mix(uOrigin,aCampPose.xy,uOutposts);
  float scale=mix(uScale,aCampPose.z,uOutposts);
  float c=cos(heading),s=sin(heading);
  vec3 mesh=aPosition;
  float stride=uTime*7.8+aPhase;
  mesh.x+=uMarch*aMaterial.w*1.28*sin(stride);
  mesh.y+=uMarch*aMaterial.w*.86*max(cos(stride),0.);
  mesh.z+=aMaterial.z*(0.38*sin(uTime*2.3+mesh.x*.63)+0.18*sin(uTime*3.3-mesh.y*.47));
  mesh.y+=uMarch*smoothstep(0.1,1.9,mesh.y)*.16*sin(uTime*4.8+mesh.z*.65);
  vec3 p=vec3(mesh.x*c-mesh.z*s,mesh.y,mesh.x*s+mesh.z*c)*scale;
  vec3 n=normalize(vec3(aNormalCloth.x*c-aNormalCloth.z*s,aNormalCloth.y,aNormalCloth.x*s+aNormalCloth.z*c));
  vNormal=n;
  vec3 dye=mix(uTint,aCampTint,uOutposts);
  vAlbedo=mix(aColor,dye*(.72+aColor*.28),aMaterial.x);
  vMaterial=vec3(aMaterial.y,smoothstep(.15,4.8,mesh.y),aMaterial.x);
  if(uShadow>0.5){
    p.x+=1.10*p.y;
    p.z+=.88*p.y;
    p.y=0.;
  }
  vec2 screen=origin+vec2(p.x,.55*p.z-.835*p.y);
  gl_Position=vec4(screen.x/uView.x*2.-1.,1.-screen.y/uView.y*2.,
                   -(origin.y+.835*p.z+.55*p.y)/(uView.y*4.+150.),1.);
}`;
const fragmentSource=`
precision mediump float;
varying mediump vec3 vNormal;
varying lowp vec3 vAlbedo;
varying mediump vec3 vMaterial;
uniform mediump float uShadow;
void main(){
  if(uShadow>.5){gl_FragColor=vec4(.075,.067,.056,.30);return;}
  vec3 n=normalize(vNormal),sun=normalize(vec3(-.80,.73,-.64)),eye=normalize(vec3(0.,.55,.84));
  float diffuse=max(dot(n,sun),0.), sky=.50+.50*n.y;
  vec3 bounce=mix(vec3(.39,.32,.24),vec3(.58,.65,.72),sky);
  float metal=smoothstep(.26,.82,vMaterial.x),viewAngle=clamp(dot(n,eye),0.,1.);
  float glint=pow(max(dot(n,normalize(sun+eye)),0.),mix(14.,38.,metal));
  float rim=(1.-viewAngle)*(1.-viewAngle)*(.3+.7*sky);
  vec3 color=vAlbedo*(bounce+.94*diffuse*vec3(1.0,.83,.61))*(.82+.18*vMaterial.y);
  color+=glint*vMaterial.x*vec3(.92,.78,.59)+rim*(.036+.13*metal)*vec3(.86,.86,.77);
  gl_FragColor=vec4(clamp(color,0.,1.),1.);
}`;

// Interleave floats only for world positions and gait. Normal, color and material
// channels use normalized bytes so startup uploads stay small on mobile GPUs.
export function packForceVertices(source) {
  const count=source.length/14,buffer=new ArrayBuffer(count*28);
  const floats=new Float32Array(buffer),signed=new Int8Array(buffer),bytes=new Uint8Array(buffer);
  for(let i=0;i<count;i++){
    const v=i*14,n=i*28,f=i*7;
    for(let k=0;k<3;k++){
      floats[f+k]=source[v+k];
      signed[n+12+k]=Math.round(127*source[v+3+k]);
      bytes[n+16+k]=Math.round(255*source[v+6+k]);
    }
    bytes[n+19]=Math.round(255*source[v+9]);
    bytes[n+20]=Math.round(255*source[v+10]);
    bytes[n+21]=Math.round(255*source[v+11]);
    bytes[n+22]=Math.round(255*source[v+13]);
    floats[f+6]=source[v+12];
  }
  return bytes;
}
export const forcePixelRatio=(w,h,dpr)=>Math.min(dpr||1,2.5,Math.sqrt(2300000/(w*h)));

function setupGL(canvas, buildMeshes) {
  const gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:false,depth:true,stencil:false,
    antialias:true,preserveDrawingBuffer:false,powerPreference:'low-power'});
  if(!gl)return null;
  const program=gl.createProgram(),shaders=[];
  for(const [kind,source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]){
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){
      gl.deleteShader(shader);shaders.forEach(s=>gl.deleteShader(s));gl.deleteProgram(program);return null;
    }
    shaders.push(shader);gl.attachShader(program,shader);
  }
  gl.linkProgram(program);
  shaders.forEach(s=>gl.deleteShader(s));
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return null;}
  gl.useProgram(program);
  const meshes=buildMeshes?buildMeshes():{formation:formationGeometry(),garrison:garrisonGeometry(),patrol:formationGeometry(1),raiders:formationGeometry(2)};
  const ranges={};
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,Object.values(meshes).reduce((size,mesh)=>size+mesh.length*2,0),gl.STATIC_DRAW);
  let offset=0;
  for(const [name,mesh] of Object.entries(meshes)){
    const packed=packForceVertices(mesh);
    gl.bufferSubData(gl.ARRAY_BUFFER,offset,packed);
    ranges[name]={first:offset/28,count:mesh.length/14,cohortEnds:mesh.cohortEnds};
    offset+=packed.byteLength;
  }
  for(const [key,size,type,normalized,byte] of [
    ['aPosition',3,gl.FLOAT,false,0],['aNormalCloth',4,gl.BYTE,true,12],
    ['aColor',3,gl.UNSIGNED_BYTE,true,16],['aMaterial',4,gl.UNSIGNED_BYTE,true,19],['aPhase',1,gl.FLOAT,false,24]]){
    const slot=gl.getAttribLocation(program,key);
    gl.enableVertexAttribArray(slot);gl.vertexAttribPointer(slot,size,type,normalized,28,byte);
  }
  const uniforms={};
  for(const name of ['Origin','View','Tint','Heading','Scale','Shadow','Time','March','Outposts']){
    uniforms[name]=gl.getUniformLocation(program,'u'+name);
  }
  gl.clearColor(0,0,0,0);gl.clearDepth(1);
  // A projected shadow uses a single alpha value even where several pieces overlap.
  gl.disable(gl.BLEND);
  return {gl,uniforms,ranges,vertices:ranges.formation?.count||0,campVertices:ranges.garrison?.count||0,
    instancing:gl.getExtension('ANGLE_instanced_arrays'),instanceBuffer:gl.createBuffer(),
    pose:gl.getAttribLocation(program,'aCampPose'),tint:gl.getAttribLocation(program,'aCampTint')};
}

export {setupGL as createForceRenderer};

const dyes=[[.11,.35,.50],[.17,.42,.38],[.60,.16,.14]];
let canvas,renderer,plane,scrollport,world,points,resize;
let tickAnchor=0,clockAnchor=0,timeout=0,frame=0,reduced;
let failed=false;

function cancelDraw() {
  if(timeout)clearTimeout(timeout);
  if(frame)cancelAnimationFrame(frame);
  timeout=0;frame=0;
}
function requestDraw() {
  if(timeout){clearTimeout(timeout);timeout=0;}
  if(!frame && plane && renderer && !document.hidden)frame=requestAnimationFrame(draw);
}
function drawOutposts(renderer,visible,instances) {
  if(!visible.length)return;
  const {gl,uniforms:u,instancing,instanceBuffer,pose,tint,vertices,campVertices}=renderer;
  gl.uniform1f(u.March,0);gl.uniform1f(u.Outposts,1);
  if(instancing){
    gl.bindBuffer(gl.ARRAY_BUFFER,instanceBuffer);
    gl.enableVertexAttribArray(pose);gl.vertexAttribPointer(pose,4,gl.FLOAT,false,28,0);
    gl.enableVertexAttribArray(tint);gl.vertexAttribPointer(tint,3,gl.FLOAT,false,28,16);
    instancing.vertexAttribDivisorANGLE(pose,1);instancing.vertexAttribDivisorANGLE(tint,1);
    instancing.drawArraysInstancedANGLE(gl.TRIANGLES,vertices,campVertices,visible.length);
    instancing.vertexAttribDivisorANGLE(pose,0);instancing.vertexAttribDivisorANGLE(tint,0);
    gl.disableVertexAttribArray(pose);gl.disableVertexAttribArray(tint);
  }else{
    for(let i=0;i<visible.length;i++){
      const j=i*7;
      gl.vertexAttrib4fv(pose,instances.subarray(j,j+4));gl.vertexAttrib3fv(tint,instances.subarray(j+4,j+7));
      gl.drawArrays(gl.TRIANGLES,vertices,campVertices);
    }
  }
  gl.uniform1f(u.Outposts,0);
}
function draw(stamp) {
  frame=0;
  if(!plane || !scrollport || !renderer || document.hidden)return;
  const width=scrollport.clientWidth,height=scrollport.clientHeight;
  if(width<1 || height<1)return;
  const resolution=forcePixelRatio(width,height,window.devicePixelRatio);
  const backingWidth=Math.max(1,Math.round(width*resolution)),backingHeight=Math.max(1,Math.round(height*resolution));
  if(canvas.width!==backingWidth || canvas.height!==backingHeight){
    canvas.width=backingWidth;canvas.height=backingHeight;
  }
  const left=scrollport.scrollLeft,top=scrollport.scrollTop;
  canvas.style.width=width+'px';canvas.style.height=height+'px';
  canvas.style.transform='translate('+left+'px,'+top+'px)';
  const scaleX=plane.clientWidth/mapWidth,scaleY=plane.clientHeight/mapHeight;
  const time=clockAnchor+clamp(stamp-tickAnchor,0,1000);
  const project=(item,scale)=>({...item,x:item.point[0]*scaleX-left,y:item.point[1]*scaleY-top,scale:scale*scaleX});
  const inView=item=>item.x>-45*item.scale && item.x<width+45*item.scale &&
                item.y>-35*item.scale && item.y<height+35*item.scale;
  const visible=fieldFormations(world,points,time).map(unit=>project(unit,fieldModelScale('formation',unit.point[1]))).filter(inView);
  const camps=fieldGarrisons(world,points).map(camp=>project(camp,fieldModelScale('garrison',camp.point[1]))).filter(inView);
  const instances=new Float32Array(camps.length*7);
  camps.forEach((site,i)=>instances.set([site.x,site.y,site.scale,site.bearing,...dyes[site.company]],i*7));
  const {gl,uniforms:u}=renderer;
  if(camps.length && renderer.instancing){
    gl.bindBuffer(gl.ARRAY_BUFFER,renderer.instanceBuffer);gl.bufferData(gl.ARRAY_BUFFER,instances,gl.DYNAMIC_DRAW);
  }
  gl.viewport(0,0,backingWidth,backingHeight);gl.depthMask(true);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniform2f(u.View,width,height);gl.uniform1f(u.Time,reduced?.matches?0:(stamp%120000)/1000);
  for(const shadow of [true,false]){
    if(shadow)gl.disable(gl.DEPTH_TEST);else gl.enable(gl.DEPTH_TEST);
    gl.uniform1f(u.Shadow,shadow?1:0);
    drawOutposts(renderer,camps,instances);
    for(const unit of visible){
      gl.uniform2f(u.Origin,unit.x,unit.y);gl.uniform1f(u.Heading,unit.bearing);
      gl.uniform1f(u.Scale,unit.scale);gl.uniform3fv(u.Tint,dyes[unit.company]);
      gl.uniform1f(u.March,unit.marching && !reduced?.matches?1:0);
      const mesh=renderer.ranges[['formation','patrol','raiders'][unit.company]];
      gl.drawArrays(gl.TRIANGLES,mesh.first,mesh.count);
    }
  }
  // The visible viewport has a fixed pixel budget even at the highest map zoom.
  if(visible.length && !reduced?.matches){
    timeout=setTimeout(requestDraw,visible.some(unit=>unit.marching)?80:160);
  }
}
function createLayer() {
  canvas=document.createElement('canvas');canvas.className='field-model-layer';
  canvas.setAttribute('aria-hidden','true');
  Object.assign(canvas.style,{position:'absolute',left:'0',top:'0',pointerEvents:'none',zIndex:'0'});
  try{renderer=setupGL(canvas);}catch{renderer=null;}
  if(!renderer){failed=true;return;}
  reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  document.addEventListener('visibilitychange',()=>document.hidden?cancelDraw():requestDraw());
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();cancelDraw();renderer=null;plane?.classList.remove('with-models');
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    try{renderer=setupGL(canvas);}catch{renderer=null;}
    if(renderer)plane?.classList.add('with-models');
    requestDraw();
  });
  if(typeof ResizeObserver!=='undefined')resize=new ResizeObserver(requestDraw);
}
export function updateModelTime(now) {
  if(!plane)return;
  if(clockAnchor!==now){
    clockAnchor=now;tickAnchor=performance.now();
    // An offscreen force can march back into view while the painter sleeps.
    if(!timeout && !frame)requestDraw();
  }
}
export function syncFieldModels(host,nextWorld,fieldPoints) {
  if(failed)return;
  if(plane!==host){
    cancelDraw();scrollport?.removeEventListener('scroll',requestDraw);resize?.disconnect();
    plane?.classList.remove('with-models');
    plane=host;scrollport=host?.parentElement??null;
    if(!host && canvas){
      canvas.remove();canvas.width=1;canvas.height=1;
    }
  }
  if(!host)return;
  if(!canvas)createLayer();
  if(failed)return;
  world=nextWorld;points=fieldPoints;tickAnchor=performance.now();clockAnchor=world.now;
  if(canvas.parentElement!==host){
    host.prepend(canvas);
    scrollport.addEventListener('scroll',requestDraw,{passive:true});
    resize?.observe(host);resize?.observe(scrollport);
  }
  host.classList.toggle('with-models',Boolean(renderer));
  requestDraw();
}
