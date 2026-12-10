import {createForceRenderer,forcePixelRatio} from '../map/field-models.js';
import {battleFormationGeometry} from '../map/field-model-geometry.js';
import {GENERALS,STYLES} from '../../domain/officers/roster.js';
import {battleCue,companyMotion,drawBattleCue} from './replay-effects.js';

const styles=['shield','archer','cavalry'];
const positions=[[.22,.74],[.48,.79],[.40,.47]];
export const companyTier=troops=>troops>=150?2:troops>=42?1:0;
export const companyAtlasPosition=(style,tier,side)=>styles.indexOf(style)*50+'% '+((side==='enemy'?3:0)+tier)*20+'%';
const colors={player:[.12,.38,.55],enemy:[.65,.19,.14]};

export function replayCompanies(frame) {
  if(!frame || frame.settlement)return [];
  const companies=frame.friendly.map((officer,i)=>({
    ...officer,style:GENERALS[officer.id]?.style||'shield',side:'player',
    position:positions[i],heading:-.48,active:frame.actorId===officer.id
  }));
  const enemyStyle=styles.find(style=>STYLES[style]===frame.enemy.name)||'shield';
  companies.push({...frame.enemy,id:'npc',style:enemyStyle,side:'enemy',position:[.76,.57],
    heading:Math.PI-.34,active:frame.title==='敌军进攻'});
  return companies;
}
const makeMeshes=()=>Object.fromEntries(styles.map(s=>[s,battleFormationGeometry(s)]));
let host,canvas,renderer,resize,labels,miniatures,current,actors=[],playing=false;
let animation=0,timer=0,start=0,elapsed=0,motion,installed=false;
let fxCanvas,fxContext,cue,speed=1;

function stopped(){
  cancelAnimationFrame(animation);clearTimeout(timer);animation=0;timer=0;
}
function requestDraw(){
  if(host && !document.hidden && !animation)animation=requestAnimationFrame(draw);
}
function setupRenderer(){
  try{renderer=createForceRenderer(canvas,makeMeshes);}catch{renderer=null;}
}
function init(){
  installed=true;
  canvas=document.createElement('canvas');canvas.className='battle-stage-layer';
  canvas.setAttribute('aria-hidden','true');
  fxCanvas=document.createElement('canvas');fxCanvas.className='battle-effects-layer';
  fxCanvas.setAttribute('aria-hidden','true');fxContext=fxCanvas.getContext('2d');
  setupRenderer();
  motion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  if(typeof ResizeObserver!=='undefined')resize=new ResizeObserver(requestDraw);
  else window.addEventListener('resize',requestDraw);
  document.addEventListener('visibilitychange',()=>document.hidden?stopped():requestDraw());
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();renderer=null;host?.classList.remove('has-stage-gl');requestDraw();
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    setupRenderer();host?.classList.toggle('has-stage-gl',Boolean(renderer));requestDraw();
  });
}
function layer(className){
  const node=document.createElement('div');node.className=className;return node;
}
function attach(next){
  stopped();resize?.disconnect();host?.classList.remove('has-stage-gl');
  labels?.remove();miniatures?.remove();canvas?.remove();fxCanvas?.remove();
  host=next;labels=null;miniatures=null;
  if(!host){
    for(const layer of [canvas,fxCanvas])if(layer){layer.width=1;layer.height=1;}
    return;
  }
  if(!installed)init();
  labels=layer('battle-placards');miniatures=layer('battle-miniatures');
  miniatures.setAttribute('aria-hidden','true');
  host.append(miniatures,canvas,fxCanvas,labels);
  host.classList.toggle('has-stage-gl',Boolean(renderer));resize?.observe(host);
}
function draw(stamp){
  animation=0;
  if(!host || !current || document.hidden)return;
  const w=host.clientWidth,h=host.clientHeight;
  if(!w || !h)return;
  const t=elapsed+(playing && !motion?.matches?Math.max(0,stamp-start)*speed:0);
  const progress=motion?.matches?1:Math.min(1,t/(current.action?1300:1100));
  const base=Math.min(w/194,h/68,5.2);
  const canDraw=Boolean(renderer);
  if(canDraw){
    const {gl,uniforms:u}=renderer;
    const ratio=forcePixelRatio(w,h,window.devicePixelRatio);
    const bw=Math.round(w*ratio),bh=Math.round(h*ratio);
    if(canvas.width!==bw || canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
    gl.viewport(0,0,bw,bh);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(u.View,w,h);gl.uniform1f(u.Outposts,0);gl.uniform1f(u.Time,t/1000);
  }
  const units=[];
  actors.forEach((unit,i)=>{
    const [px,py]=companyMotion(cue,unit,progress);
    const scale=base*(.72+py*.36);
    const x=w*px,y=h*py;
    const name=labels.children[i],sprites=miniatures.children[i];
    // Keep the moving nameplate with its standard. Offset it towards its own lines
    // on close contact so attacker and defender strengths remain distinguishable.
    const gap=cue?.source.id===unit.id && cue.target!==cue.source?Math.abs(cue.target.position[0]-px)*w:Infinity;
    const offset=Math.max(0,85-gap)*(unit.side==='enemy'?1:-1);
    name.style.left=x+offset+'px';name.style.top=Math.max(21,y-scale*(unit.style==='cavalry'?19:14))+'px';
    const chip=sprites.firstElementChild;
    if(chip){
      chip.style.left=x+'px';chip.style.top=y+'px';
      chip.style.width=chip.style.height=scale*69+'px';
    }
    if(unit.troops)units.push({x,y,scale,unit});

  });
  if(canDraw){
    const {gl,uniforms:u,ranges}=renderer;
    units.sort((a,b)=>a.y-b.y);
    for(const shadow of [true,false]){
      if(shadow)gl.disable(gl.DEPTH_TEST);else gl.enable(gl.DEPTH_TEST);
      gl.uniform1f(u.Shadow,shadow?1:0);
      for(const {x,y,scale,unit} of units){
        const range=ranges[unit.style];
        gl.uniform2f(u.Origin,x,y);gl.uniform1f(u.Heading,unit.heading);
        gl.uniform1f(u.Scale,scale);gl.uniform3fv(u.Tint,colors[unit.side]);
        gl.uniform1f(u.March,unit.active && !motion?.matches?1:0);
        gl.drawArrays(gl.TRIANGLES,range.first,range.cohortEnds[companyTier(unit.troops)]);
      }
    }
  }
  if(fxContext){
    const ratio=Math.min(forcePixelRatio(w,h,window.devicePixelRatio),1.5,Math.sqrt(850000/(w*h)));
    const dw=Math.max(1,Math.round(w*ratio)),dh=Math.max(1,Math.round(h*ratio));
    if(fxCanvas.width!==dw || fxCanvas.height!==dh){fxCanvas.width=dw;fxCanvas.height=dh;}
    fxContext.setTransform(dw/w,0,0,dh/h,0,0);fxContext.clearRect(0,0,w,h);
    drawBattleCue(fxContext,cue,w,h,progress);
  }
  if(playing && !motion?.matches && (canDraw || cue && progress<1))timer=setTimeout(requestDraw,cue && progress<1?33:110);
}

export function syncReplayStage(next,frame=null,run=true,rate=1) {
  if(!next || !frame){
    if(host)attach(null);
    current=null;actors=[];playing=false;elapsed=0;cue=null;speed=1;return;
  }
  const newHost=host!==next;
  if(newHost)attach(next);
  const now=performance.now();
  if(current!==frame || newHost){
    current=frame;actors=replayCompanies(frame);cue=battleCue(frame,actors);
    elapsed=!run && cue?495:0;start=now;
    while(labels.firstChild)labels.firstChild.remove();
    while(miniatures.firstChild)miniatures.firstChild.remove();
    for(const unit of actors){
      const tag=document.createElement('span');
      tag.className=[unit.side,unit.active?'active':'',!unit.troops?'depleted':''].join(' ');
      tag.textContent=unit.name+'　'+unit.troops;labels.append(tag);
      const group=document.createElement('div');
      if(unit.troops){
        const sprite=document.createElement('i');
        sprite.style.backgroundSize='300% 600%';
        sprite.style.backgroundPosition=companyAtlasPosition(unit.style,companyTier(unit.troops),unit.side);
        group.append(sprite);
      }
      miniatures.append(group);
    }
  }else if(playing!==run || speed!==rate){
    if(playing)elapsed+=Math.max(0,now-start)*speed;
    start=now;
  }
  playing=run;speed=rate;host.classList.toggle('replay-running',run);
  stopped();requestDraw();
}
