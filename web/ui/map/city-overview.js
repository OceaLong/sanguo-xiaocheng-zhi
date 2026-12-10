import {getTeam,GENERALS} from '../../domain/officers/roster.js';
import {BUILDINGS,tileInfo} from '../../domain/campaign/world.js';
import {esc,count,spanTime,actionNames} from '../view.js';

export function cityOverview(state){
  const w=state.world,home=tileInfo(state,w.home);
  const clock=at=>'<time data-until="'+at+'">'+spanTime(at-w.now)+'</time>';
  const site=w.construction,job=site?BUILDINGS[site.building].name+'营建中　'+clock(site.at):'工匠待命';
  const armies=w.armies.map((army,i)=>{
    const unit=getTeam(state.roster,i),lead=GENERALS[state.roster.teams[i][0]];
    const order=army.busy?esc(actionNames[army.busy.type]||'执行军令')+'　'+clock(army.busy.at):'驻营待命';
    return '<button class="city-force" data-act="city-company" data-id="'+i+'"><span data-officer="'+(lead?.id||'')+'" class="company-face"></span><span><b>'+esc(unit.name)+'</b><small>'+esc(lead?.name||'将位空缺')+'　'+count(army.troops)+' 兵</small></span><em>'+order+'</em></button>';
  }).join('');
  return '<section class="capital-panorama"><div><small>川陵本营</small><h2>'+esc(home.name)+'</h2><p>城防 '+(home.wall==null?'未知':count(home.wall)+' / '+count(home.maxWall))+'　·　驻军 '+(home.troops==null?'未知':count(home.troops))+'</p></div></section><section class="capital-aside"><div>'+armies+'</div><button class="city-site-order" data-act="city-page" data-page="build"><small>营造司</small><b>'+job+'</b><span>查看城建　↗</span></button></section>';
}
