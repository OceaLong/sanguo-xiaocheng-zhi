import {fieldPoints} from './battlefield.js';
import {updateTerrain} from './terrain-detail.js';
const ZOOM=[1,1.42,1.85,2.45];
const clamp=(n,low,high)=>Math.max(low,Math.min(high,n));
function scaleFor(level){
  const lower=Math.floor(level),upper=Math.ceil(level);
  return ZOOM[lower]+(ZOOM[upper]-ZOOM[lower])*(level-lower);
}
function levelFor(scale){
  const upper=ZOOM.findIndex(stop=>stop>=scale);
  if(upper<0)return ZOOM.length-1;
  if(upper===0)return 0;
  return upper-1+(scale-ZOOM[upper-1])/(ZOOM[upper]-ZOOM[upper-1]);
}

function sizePlane(scroller,scale){
  const w=Math.ceil(Math.max(scroller.clientWidth,scroller.clientHeight*16/9)*scale);
  const h=Math.ceil(w*9/16),plane=scroller.querySelector('.landscape-world');
  plane.style.width=w+'px';plane.style.height=h+'px';
  return [w,h];
}

// The inset is a 160 × 90 rendering of the same geographic frame.
function updateInset(scroller){
  updateTerrain(scroller);
  positionTilePopover(scroller);
  const frame=scroller.parentElement.querySelector('.mini-viewport');
  if(!frame)return;
  const sx=160/scroller.scrollWidth,sy=90/scroller.scrollHeight;
  frame.setAttribute('x',Math.max(0,scroller.scrollLeft)*sx);
  frame.setAttribute('y',Math.max(0,scroller.scrollTop)*sy);
  frame.setAttribute('width',scroller.clientWidth*sx);
  frame.setAttribute('height',scroller.clientHeight*sy);
}

function positionTilePopover(scroller){
  const shell=scroller.parentElement,pop=shell.querySelector('.field-tile-popover');
  if(!pop)return;
  const pin=scroller.querySelector('.field-pin.selected');
  if(!pin)return;
  const screen=shell.getBoundingClientRect(),pinRect=pin.getBoundingClientRect();
  const px=(pinRect.left+pinRect.right)/2-screen.left,py=(pinRect.top+pinRect.bottom)/2-screen.top;
  const top=shell.querySelector('.field-bar').getBoundingClientRect().bottom-screen.top+6;
  const dock=shell.parentElement.querySelector('.dock');
  const bottom=Math.min(screen.height-6,(dock?.getBoundingClientRect().top??screen.bottom)-screen.top-5);
  pop.style.setProperty('--tile-space',Math.max(80,bottom-top)+'px');
  const wide=screen.width>screen.height,w=pop.offsetWidth,h=pop.offsetHeight,gap=13,halfPin=pinRect.width/2;
  let left=px-w/2,y=py+pinRect.height/2+gap,edge='above';
  if(wide && px+halfPin+gap+w<=screen.width-5){
    left=px+halfPin+gap;y=py-h*.42;edge='left';
  }else if(wide && px-halfPin-gap-w>=5){
    left=px-halfPin-gap-w;y=py-h*.42;edge='right';
  }else if(y+h>bottom && py-pinRect.height/2-gap-h>=top){
    y=py-pinRect.height/2-gap-h;edge='below';
  }
  pop.style.left=clamp(left,5,Math.max(5,screen.width-w-5))+'px';
  pop.style.top=clamp(y,top,Math.max(top,bottom-h))+'px';
  pop.dataset.edge=edge;
}

export function rememberField(root,ui){
  const scroller=root.querySelector('.landscape-scroll');
  if(!scroller)return;
  if(ui.focusTile==null)ui.camera={
    x:(scroller.scrollLeft+scroller.clientWidth/2)/Math.max(1,scroller.scrollWidth),
    y:(scroller.scrollTop+scroller.clientHeight/2)/Math.max(1,scroller.scrollHeight)
  };
  const drawer=root.querySelector('.drawer-scroll');
  if(drawer && !ui.resetDrawer)ui.drawerTop=drawer.scrollTop;
  const strategies=root.querySelector('.tile-strategies');
  if(strategies)ui.tileStrategySite=strategies.open?Number(strategies.dataset.site):null;
}
export function positionField(root,ui){
  const scroller=root.querySelector('.landscape-scroll');
  if(!scroller)return;
  const width=scroller.clientWidth,height=scroller.clientHeight;
  const [w,h]=sizePlane(scroller,scaleFor(ui.zoom??1));
  let x,y;
  if(ui.focusTile!=null || !ui.camera){
    const [px,py]=fieldPoints[ui.focusTile??ui.tile];
    const drawer=root.querySelector('.field-drawer');
    const side=drawer && width>height?drawer.offsetWidth:0;
    const selected=ui.fieldPanel==='tile';
    x=px/1600*w-(width-side)*(selected && width>height ? .32 : .52);
    const verticalAnchor=width>height ? 0.53 : selected ? 0.44 : drawer ? 0.32 : 0.51;
    y=py/900*h-height*verticalAnchor;
  }else{
    x=ui.camera.x*w-width/2;y=ui.camera.y*h-height/2;
  }
  scroller.scrollLeft=clamp(x,0,w-width);scroller.scrollTop=clamp(y,0,h-height);
  updateInset(scroller);
  ui.camera={x:(scroller.scrollLeft+width/2)/w,y:(scroller.scrollTop+height/2)/h};
  ui.focusTile=null;
  const drawer=root.querySelector('.drawer-scroll');
  if(drawer)drawer.scrollTop=ui.resetDrawer?0:ui.drawerTop||0;
  if(ui.resetDrawer)ui.drawerTop=0;
  ui.resetDrawer=false;
}
// One-finger panning stays native. A two-finger gesture zooms the battle map about its midpoint.
export function bindFieldDrag(root,ui){
  let drag=null,suppressClick=false;
  let pinch=null,lastPinch=-Infinity;
  root.addEventListener('toggle',event=>{
    if(event.target.closest?.('.field-tile-popover')){
      const scroller=root.querySelector('.landscape-scroll');
      if(scroller)positionTilePopover(scroller);
    }
  },true);
  function fingers(touches,rect){
    const [a,b]=touches;
    return {distance:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)),
      x:(a.clientX+b.clientX)/2-rect.left,y:(a.clientY+b.clientY)/2-rect.top};
  }
  root.addEventListener('touchstart',event=>{
    if(event.touches.length!==2)return;
    const scroller=event.touches[0].target.closest('.landscape-scroll');
    if(!scroller || event.touches[1].target.closest('.landscape-scroll')!==scroller)return;
    const rect=scroller.getBoundingClientRect(),f=fingers(event.touches,rect);
    pinch={scroller,rect,distance:f.distance,scale:scaleFor(ui.zoom??1),
      x:(scroller.scrollLeft+f.x)/scroller.scrollWidth,y:(scroller.scrollTop+f.y)/scroller.scrollHeight};
    event.preventDefault();
  },{passive:false});
  root.addEventListener('touchmove',event=>{
    if(!pinch || event.touches.length!==2)return;
    event.preventDefault();
    const {scroller}=pinch;
    if(!scroller.isConnected){pinch=null;return;}
    const f=fingers(event.touches,pinch.rect);
    const scale=clamp(pinch.scale*f.distance/pinch.distance,ZOOM[0],ZOOM[ZOOM.length-1]);
    const [w,h]=sizePlane(scroller,scale);
    scroller.scrollLeft=pinch.x*w-f.x;scroller.scrollTop=pinch.y*h-f.y;
    ui.zoom=levelFor(scale);
    rememberField(root,ui);updateInset(scroller);
    for(const button of root.querySelectorAll('[data-act="zoom"]')){
      button.disabled=Number(button.dataset.step)<0?ui.zoom<=0:ui.zoom>=ZOOM.length-1;
    }
  },{passive:false});
  function finishPinch(event){
    if(!pinch || event.touches.length>=2)return;
    if(event.cancelable)event.preventDefault();
    pinch=null;lastPinch=performance.now();
  }
  root.addEventListener('touchend',finishPinch,{passive:false});
  root.addEventListener('touchcancel',finishPinch,{passive:false});
  root.addEventListener('scroll',event=>{
    if(event.target.classList?.contains('landscape-scroll'))updateInset(event.target);
  },{passive:true,capture:true});
  root.addEventListener('pointerdown',event=>{
    const el=event.target.closest('.landscape-scroll');
    if(!el || event.pointerType!=='mouse' || event.button!==0)return;
    drag={el,x:event.clientX,y:event.clientY,left:el.scrollLeft,top:el.scrollTop,moved:false};
  });
  window.addEventListener('pointermove',event=>{
    if(!drag)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!drag.moved && Math.hypot(dx,dy)<5)return;
    drag.moved=true;drag.el.classList.add('dragging');
    drag.el.scrollLeft=drag.left-dx;drag.el.scrollTop=drag.top-dy;
  });
  const stop=()=>{
    if(drag?.moved){
      suppressClick=true;
      setTimeout(()=>{suppressClick=false;},0);
      drag.el.classList.remove('dragging');
    }
    drag=null;
  };
  window.addEventListener('pointerup',stop);window.addEventListener('blur',stop);
  root.addEventListener('click',event=>{
    if(suppressClick || (event.target.closest('.landscape-scroll') && performance.now()-lastPinch<160)){
      event.preventDefault();event.stopImmediatePropagation();
    }
  },true);
}
