// The full map covers 3600 × 2025 texels. Adjacent files share two edge texels
// to cover fractional device pixels when the user pinches or pans.
const width=3600,height=2025,columns=4,rows=3;
const tileWidth=width/columns,tileHeight=height/rows;

// Percent positions are surveyed on the terrain plate. A separate sibling layer
// preserves the same world coordinates when the camera pans, zooms or changes LOD.
const weatherSites={
  woodsmoke:[[26.1,49.8],[47.1,45.1],[67.6,30.9],[72,89.1],[87.4,38.9]],
  ripple:[[10.1,77.3],[16.7,75.1],[34.6,78.8],[57.5,84.9],[70.6,56.6],[77.1,43.8],[86.6,22.9]]
};

function attachWeather(layer){
  if(layer.nextElementSibling?.classList.contains('valley-atmosphere'))return;
  const weather=document.createElement('div');
  weather.className='valley-atmosphere';weather.setAttribute('aria-hidden','true');
  for(const [kind,sites] of Object.entries(weatherSites)){
    for(const [i,[x,y]] of sites.entries()){
      const mark=document.createElement('i');mark.className='valley-'+kind;
      mark.style.left=x+'%';mark.style.top=y+'%';
      mark.style.animationDelay=-(i*1.79+.73)+'s';weather.appendChild(mark);
    }
  }
  layer.insertAdjacentElement('afterend',weather);
}

export function visibleTerrain(widthCss,heightCss,left,top,viewWidth,viewHeight,dpr) {
  if(widthCss<=0 || heightCss<=0 || widthCss*dpr<=1672 || widthCss<viewWidth*1.1)return [];
  const pad=36;
  const clamp=(value,limit)=>Math.max(0,Math.min(limit-1,Math.floor(value)));
  const firstCol=clamp((left-pad)/widthCss*columns,columns);
  const lastCol=clamp((left+viewWidth+pad)/widthCss*columns,columns);
  const firstRow=clamp((top-pad)/heightCss*rows,rows);
  const lastRow=clamp((top+viewHeight+pad)/heightCss*rows,rows);
  const tiles=[];
  for(let row=firstRow;row<=lastRow;row++)for(let col=firstCol;col<=lastCol;col++){
    const x=Math.max(0,col*tileWidth-1),y=Math.max(0,row*tileHeight-1);
    const right=Math.min(width,(col+1)*tileWidth+1),bottom=Math.min(height,(row+1)*tileHeight+1);
    tiles.push({id:row+'-'+col,x:x/width,y:y/height,w:(right-x)/width,h:(bottom-y)/height});
  }
  return tiles;
}

export function updateTerrain(scroller){
  const layer=scroller.querySelector('.terrain-detail');
  if(!layer)return;
  attachWeather(layer);
  const tiles=visibleTerrain(scroller.scrollWidth,scroller.scrollHeight,scroller.scrollLeft,scroller.scrollTop,
    scroller.clientWidth,scroller.clientHeight,window.devicePixelRatio||1);
  const key=tiles.map(t=>t.id).join(',');
  if(layer.dataset.visible===key)return;
  layer.dataset.visible=key;
  const existing=new Map(Array.from(layer.children,img=>[img.dataset.tile,img]));
  for(const t of tiles){
    if(existing.delete(t.id))continue;
    const img=document.createElement('img');
    img.alt='';img.decoding='async';img.draggable=false;img.dataset.tile=t.id;
    img.style.cssText='left:'+100*t.x+'%;top:'+100*t.y+'%;width:'+100*t.w+'%;height:'+100*t.h+'%';
    // Keep the overview visible until this region has decoded successfully.
    img.onload=()=>{img.style.visibility='visible';};
    img.src='./art/valley/'+t.id+'.webp';
    layer.appendChild(img);
  }
  for(const img of existing.values())img.remove();
}
