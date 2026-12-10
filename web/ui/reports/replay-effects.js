import {GENERALS,TACTICS} from '../../domain/officers/roster.js';

const effectsByName=new Map([
  ...Object.values(GENERALS).map(g=>[g.signature,g.effect]),
  ...Object.values(TACTICS).map(t=>[t.name,t.effect])
]);
const clamp=t=>Math.max(0,Math.min(1,t));
const smooth=t=>{const v=clamp(t);return v*v*(3-2*v);};

// All movements and effects are transient. Targets and surviving troops come from
// the selected report frame so scrubbing never reuses an earlier wave's target.
export function battleCue(frame,units){
  if(!frame?.round)return null;
  const enemy=units.find(u=>u.side==='enemy');
  if(!enemy)return null;
  if(frame.title==='余火追伤')return {kind:'embers',source:enemy,target:enemy,strong:true};
  const npcTurn=frame.title==='敌军进攻';
  const source=npcTurn?enemy:units.find(u=>u.id===frame.actorId);
  const target=npcTurn?units.find(u=>u.id===frame.targetId):enemy;
  if(!source || !target)return null;
  const effects=(frame.skills||[]).map(s=>effectsByName.get(s));
  let kind=source.style==='archer'?'arrows':source.style==='cavalry'?'charge':'clash';
  if(effects.includes('fire') || effects.includes('fan'))kind='fire';
  else if(effects.includes('volley'))kind='arrows';
  return {kind,source,target,strong:Boolean(frame.action)};
}

export function companyMotion(cue,unit,progress){
  if(!cue || !['charge','clash'].includes(cue.kind))return unit.position;
  const p=clamp(progress);
  if(cue.source.id!==unit.id)return unit.position;
  const [ax,ay]=unit.position,[bx,by]=cue.target.position;
  // Stop short of the opposing front. Both formations retain their own ground contact.
  const distance=cue.kind==='charge'?.81:.75;
  const reach=distance*(smooth((p-.03)/.39)-smooth((p-.58)/.39));
  return [ax+(bx-ax)*reach,ay+(by-ay)*reach];
}

const variations=Array.from({length:32},(_,i)=>{
  const random=s=>{const n=Math.sin((i+1)*(24.732+s*54.891))*3471.427;return n-Math.floor(n);};
  return [random(1),random(2),random(3)];
});

function haze(ctx,x,y,r,opacity,color,stretch=1){
  if(opacity<=0 || r<=0)return;
  ctx.save();ctx.translate(x,y);ctx.scale(stretch,1);
  const g=ctx.createRadialGradient(0,0,0,0,0,r);
  g.addColorStop(0,'rgba('+color+','+opacity+')');
  g.addColorStop(.46,'rgba('+color+','+opacity*.58+')');g.addColorStop(1,'rgba('+color+',0)');
  ctx.fillStyle=g;ctx.fillRect(-r,-r,r*2,r*2);ctx.restore();
}

function drawDust(ctx,x,y,scale,t,power){
  for(let i=0;i<(power>1?12:8);i++){
    const [a,b,c]=variations[i],age=(t-a*.29)/.64;
    if(age<0 || age>1)continue;
    const fade=Math.sin(Math.PI*age);
    haze(ctx,x+(b-.49)*37*scale+age*scale*14,y+(c-.56)*11*scale-age*scale*(5+b*10),
      scale*(4+b*5+age*9),fade*.38,'178,143,100',1.4);
  }
}

function arrows(ctx,from,to,p,scale,strong){
  const volleys=strong?12:7;
  for(let i=0;i<volleys;i++){
    const [a,b,c]=variations[i],f=(p-.06-a*.18)/.47;
    if(f<=0 || f>=1)continue;
    const sx=from[0]+(a-.5)*25*scale,sy=from[1]+(b-.5)*12*scale-12*scale;
    const ex=to[0]+(b-.5)*32*scale,ey=to[1]+(c-.4)*15*scale;
    const height=scale*(23+16*c),dx=ex-sx,dy=ey-sy;
    const x=sx+dx*f,y=sy+dy*f-4*height*f*(1-f);
    const angle=Math.atan2(dy-4*height*(1-2*f),dx);
    const ax=Math.cos(angle)*scale,ay=Math.sin(angle)*scale;
    ctx.beginPath();ctx.moveTo(x-13*ax,y-13*ay);ctx.lineTo(x,y);
    ctx.strokeStyle='rgba(42,35,27,.94)';ctx.lineWidth=1.5*scale;ctx.stroke();
    ctx.beginPath();ctx.moveTo(x-3*ax,y-3*ay);ctx.lineTo(x+ax,y+ay);
    ctx.strokeStyle='#f3d79b';ctx.lineWidth=.9*scale;ctx.stroke();
    ctx.beginPath();ctx.moveTo(x-12*ax-ay*1.6,y-12*ay+ax*1.6);ctx.lineTo(x-8*ax,y-8*ay);
    ctx.strokeStyle='#cdb68e';ctx.lineWidth=1.3*scale;ctx.stroke();
  }
}

function embers(ctx,x,y,p,scale){
  for(let i=0;i<14;i++){
    const [a,b,c]=variations[i],age=(p-a*.29)/.65;
    if(age<=0 || age>=1)continue;
    const alpha=Math.sin(Math.PI*age),px=x+(b-.5)*32*scale+age*9*scale;
    const py=y+(c-.5)*12*scale-age*(13+b*23)*scale;
    haze(ctx,px,py-2*scale,(3+age*7)*scale,alpha*.36,'65,61,56',1.15);
    haze(ctx,px,py+3*scale,scale*(4+2*b),alpha*.88,'225,115,41');
    ctx.fillStyle='rgba(255,210,120,'+alpha+')';ctx.fillRect(px,py,1.5*scale,2.4*scale);
  }
}

export function drawBattleCue(ctx,cue,width,height,progress){
  if(!ctx || !cue || progress>=1)return;
  const scale=Math.min(width/760,height/345,1.7),p=clamp(progress);
  const xy=pos=>[pos[0]*width,pos[1]*height];
  const src=xy(cue.source.position),dst=xy(cue.target.position);
  if(cue.kind==='arrows' || cue.kind==='fire'){
    arrows(ctx,src,dst,p,scale,cue.strong);
    drawDust(ctx,...dst,scale,(p-.40)*1.72,cue.strong?1.4:1);
  }
  if(cue.kind==='fire' || cue.kind==='embers')embers(ctx,...dst,cue.kind==='fire'?(p-.27)*1.37:p,scale);
  if(cue.kind==='charge' || cue.kind==='clash'){
    const [x,y]=xy(companyMotion(cue,cue.source,p));
    const sign=cue.source.side==='enemy'?1:-1;
    drawDust(ctx,x+sign*14*scale,y+3*scale,scale,p*1.18,cue.kind==='charge'?1.45:1);
    drawDust(ctx,dst[0]+sign*8*scale,dst[1],scale,(p-.38)*1.74,cue.strong?1.3:1);
  }
}
