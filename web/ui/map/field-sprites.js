import {fieldFormations,fieldGarrisons,fieldModelScale} from './field-models.js';

// The atlas is a direct orthographic render of the WebGL meshes, including contact shadows.
// Three rows hold the eight march bearings. The last row holds two outposts and both idle poses.
const mapWidth=1600, mapHeight=900, cellUnits=64;
const percent=(value,extent)=>100*value/extent+'%';

function footprint(kind,point) {
  const diameter=cellUnits*fieldModelScale(kind,point[1]);
  return {
    left:percent(point[0],mapWidth), top:percent(point[1],mapHeight),
    width:percent(diameter,mapWidth), height:percent(diameter,mapHeight),
    zIndex:Math.round(point[1])
  };
}

function frameFor(kind,item) {
  if(kind==='garrison')return [item.side==='enemy'?1:0,3];
  if(!item.route)return [2+item.company,3];
  const compass=Math.round(item.bearing/(Math.PI/4));
  return [(compass+8)%8,item.company];
}

function marker(kind,item) {
  const [col,row]=frameFor(kind,item);
  const box=footprint(kind,item.point);
  const style='left:'+box.left+';top:'+box.top+';width:'+box.width+';height:'+box.height+
    ';z-index:'+box.zIndex+';background-position:'+percent(col,7)+' '+percent(row,3);
  const trip=item.route;
  const route=trip?' data-force-route="'+[...trip.from,...trip.to,trip.started,trip.at].join(',')+'"':'';
  return '<i class="field-sprite" style="'+style+'"'+route+'></i>';
}

export function renderFieldSprites(world,points) {
  const camps=fieldGarrisons(world,points).map(camp=>marker('garrison',camp));
  const forces=fieldFormations(world,points,world.now).map(unit=>marker('formation',unit));
  return '<div class="field-sprite-layer" aria-hidden="true">'+camps.join('')+forces.join('')+'</div>';
}

export function updateFieldSprites(root,now) {
  for(const node of root.querySelectorAll('[data-force-route]')) {
    const [x1,y1,x2,y2,depart,arrive]=node.dataset.forceRoute.split(',').map(Number);
    const fraction=Math.min(1,Math.max(0,(now-depart)/Math.max(1,arrive-depart)));
    Object.assign(node.style,footprint('formation',[x1+(x2-x1)*fraction,y1+(y2-y1)*fraction]));
  }
}
