// Runs through the same revisioned frame/action boundary as the Godot controls.
// The external test fixture owns the clock and read-only disk checks.
export async function playNativeSeason(io) {
  const hour=3600000;
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const expect=(ok,msg)=>{if(!ok)throw Error(msg);};
  const frame=()=>JSON.parse(io.frame()), read=()=>JSON.parse(io.read());
  const rows=()=>frame().sections.flatMap(s=>s.rows);
  const steps=[],commands={};
  async function event(id,value){
    const prior=frame();
    io.send(JSON.stringify({id,value,revision:prior.revision}));
    for(let tries=0;tries<200;tries++){
      await sleep(12);
      if(frame().revision!==prior.revision)return;
    }
    throw Error('无界面回执 '+prior.view+'/'+prior.mode+' '+id);
  }
  const find=(cmd,args={})=>rows().find(r=>r.command===cmd&&Object.entries(args).every(([k,v])=>r.args[k]===String(v)));
  async function click(cmd,args={},value){
    const row=find(cmd,args);
    expect(row&&!row.disabled,'不可用 '+cmd+' '+JSON.stringify(args)+' @'+frame().view+'/'+frame().mode);
    await event(row.id,value);
  }
  async function nav(tab){await event('nav:'+tab);}
  async function time(at){
    const before=frame();io.time(at);
    for(let i=0;i<210;i++){await sleep(12);if(frame().revision!==before.revision)return;}
    throw Error('时钟未产生新快照');
  }
  async function mark(key){
    const w=read().world;
    steps.push({key,day:Math.floor((w.now-read().world.started)/(24*hour))+1,title:frame().title,view:frame().view,mode:frame().mode});
    if(io.capture)await io.capture(key);
  }
  const increment=type=>commands[type]=(commands[type]||0)+1;
  async function build(){
    const w=read().world,level=w.buildings.barracks+1;
    if(level>5||w.construction)return;
    await nav('city');await click('city-page',{page:'build'});
    await click('city-tier',{building:'barracks',level});
    const r=find('order',{type:'upgrade'});
    if(r&&!r.disabled){await event(r.id);expect(read().world.construction?.building==='barracks','扩建未保存');increment('upgrade');}
  }
  async function command(team,type,tile){
    const w=read().world;
    if(w.armies[team].busy)return false;
    if(type==='recruit'){
      await nav('city');await click('city-page',{page:'military'});await click('team',{id:team});
      const r=find('order',{type:'recruit'});
      if(!r||r.disabled)return false;
      await event(r.id);
    }else{
      await nav('map');
      const info=frame().world.tiles[tile].commandsByTeam[team].find(q=>q.type===type);
      if(!info?.ok)return false;
      await event('tile:'+tile);
      await event('mapOrder:'+type+':'+tile+':'+team);
      if(['march','siege','defend'].includes(type))await click('confirm-order');
    }
    expect(read().world.armies[team].busy?.type===type,'军令未写入 '+type);increment(type);return true;
  }
  const initial=read(),start=initial.world.started;
  expect(frame().mode==='field' && initial.world.firstMarch.active && initial.roster.total===0,'需要干净玩家档');
  expect(frame().world.badges.duties>0,'新档可领奖任务未提示');
  await mark('map');
  await nav('army');await click('m-dossier',{id:'shendu'});
  expect(frame().title==='小城'&&frame().stage.officers[0].rarity===5,'客将不是五星小城');
  await click('m-guest-enlist');
  expect(read().roster.owned.shendu&&read().roster.tickets===initial.roster.tickets,'客将入营扣令或失败');
  await click('m-officer-tactic',{id:'shendu',slot:-1});
  expect(frame().mode==='tactic'&&frame().sections.some(s=>s.title==='战斗效果'),'固有战法详情未打开');
  await mark('xiaocheng-tactic');await click('m-close-inspection');
  await click('m-show-edit');await click('m-team',{team:1});await click('m-show-edit');
  await click('m-slot',{team:1,slot:0},'shendu');
  expect(read().roster.teams[1][0]==='shendu','小城未编入第二军主将');
  await mark('xiaocheng-formation');await nav('map');
  await event('guide');increment('scout');
  await time(read().world.armies.find(a=>a.busy).busy.at+5);
  await event('guide');await mark('preview');await click('confirm-order');increment('march');
  const march=read().world.armies.find(a=>a.busy).busy;
  await event('guide');
  expect(frame().mode==='orders'&&rows().some(r=>r.kind==='countdown'&&r.at===march.at),'首战等待入口未显示该军令的到达时间');
  await mark('march-orders');
  await time(march.at+2);
  expect(frame().view==='report' && frame().stage.battle,'首战未直接打开');
  const report=read().world.reports.find(r=>r.orders?.some(o=>o.actionId===march.actionId)&&r.battle);
  expect(report?.site===13,'首战与军令不对应');await mark('report');
  await click('report-detail-tab',{tab:'stats'});await click('report-stat-kind',{kind:'skills'});
  expect(rows().some(r=>r.kind==='table'&&r.cells.length),'战法统计表为空');
  await click('report-detail-tab',{tab:'replay'});
  const segment=find('report-segment'),lastSegment=segment?.choices.at(-1);
  expect(segment?.choices.length>1,'首战缺少逐回合记载');
  await click('report-segment',{},lastSegment.value);
  expect(find('report-segment').value===lastSegment.value,'军报未跳至选择的记载');
  await click('battle-watch');await click('battle-toggle');
  await click('battle-next');expect(frame().stage.battle.index>0,'3D回放未前进');await mark('replay');
  await click('battle-exit');await click('report-list');
  expect(find('report',{id:report.id})?.detail.includes('→'),'军报簿缺少双方兵力变化');await mark('archive');
  await nav('recruit');await click('m-draw',{count:5});
  expect(read().roster.total===5,'招募令未结算');await mark('recruit');await click('m-receipt-close');
  await nav('army');await click('m-team',{team:1});await click('m-show-edit');
  const slot={team:1,slot:2},s=find('m-slot',slot),before=read().roster.teams[1][2];
  const candidate=s.choices.find(o=>o.value&&!o.disabled&&!read().roster.teams.flat().includes(o.value));
  if(candidate){
    await click('m-slot',slot,candidate.value);
    expect(read().roster.teams[1][2]===candidate.value,'编成未生效');
    await click('m-slot',slot,before);
  }
  await mark('army');
  await click('m-section',{section:'officers'});
  const inspect=rows().find(r=>r.command==='m-inspect');await event(inspect.id);
  expect(frame().stage.kind==='officer','没有3D武将检视');await mark('officer');
  await click('m-painting',{id:frame().stage.focusId});await click('m-paint-zoom');
  expect(frame().stage.zoomed && frame().mode==='portrait','近景检视未生效');await mark('portrait');
  await click('m-close-inspection');
  await nav('army');await click('m-section',{section:'manuals'});await mark('tactics');
  await click('m-section',{section:'stores'});await mark('stores');
  await nav('duties');
  for(const id of ['attendance','scout','order','visit']){
    await click('duty-claim',{id});expect(find('duty-claim',{id}).disabled,'日赏可重复领取');
  }
  await click('duty-section',{id:'ranks'});await click('rank-claim',{id:2});await mark('duties');
  expect(frame().world.badges.duties===0,'已领取的奖励提示仍显示');
  await build();expect(read().world.construction,'募兵营未开工');await mark('city');
  const levels=rows().find(r=>r.label==='各级消耗与效果');
  expect(levels,'找不到设施等级表');await event(levels.id);
  expect(rows().some(r=>r.kind==='table'&&r.cells.length===5),'设施五级消耗表未打开');
  await command(0,'recruit',initial.world.home);
  const passes=[[13,14,8],[18,19,20,21]],center=[13,14,15,16,17],captured={};
  let guestReplay=null;
  for(let visit=1;visit<=90;visit++){
    await time(start+visit*8*hour);
    const w=read().world;
    for(const id of [8,21])if(!captured[id]&&w.tiles[id].owner==='player')captured[id]=frame().world.day;
    if(w.status!=='playing')break;
    if(!guestReplay){
      const r=w.reports.find(r=>r.engagements?.some(e=>e.trace?.some(turn=>turn[1]==='officer'&&e.snapshot.officers[turn[2]]?.id==='shendu')));
      if(r){
        await nav('report');await click('report',{id:r.id});await click('battle-watch');
        if(frame().stage.battle.playing)await click('battle-toggle');
        const replayLength=r.engagements.reduce((n,e)=>n+e.trace.length+2,0);
        for(let i=0;i<replayLength && frame().stage.battle.frame.actorId!=='shendu';i++)await click('battle-next');
        const {battle,officers}=frame().stage;
        expect(battle.id===r.id && battle.frame.actorId==='shendu' && officers.some(o=>o.id==='shendu'&&o.rarity===5),'回放未定位到五星小城的实际出手');
        guestReplay={report:r.id,frame:battle.index,round:battle.frame.round};
        await mark('xiaocheng-replay');await click('battle-exit');
      }
    }
    await build();
    if(visit<60){
      for(const [i,route] of passes.entries()){
        const a=w.armies[i],gate=route[route.length-1],next=route.find(id=>w.tiles[id].owner!=='player');
        if(a.troops<Math.min(750,a.capacity*.8))await command(i,'recruit',w.home);
        else if(w.tiles[gate].owner==='player'&&w.invasion?.tile===gate)await command(i,'defend',gate);
        else if(next!==undefined)await command(i,w.tiles[next].kind==='city'?'siege':'march',next);
      }
    }else{
      const next=center.find(id=>w.tiles[id].owner!=='player');
      if(next===w.enemyHome && !await command(1,'blockade',next))await command(1,'lure',next);
      if(w.armies[0].troops<650)await command(0,'recruit',w.home);
      else if(next!==undefined)await command(0,next===w.enemyHome?'siege':'march',next);
    }
  }
  const won=read(),w=won.world;
  expect(w.status==='won'&&w.tiles[w.enemyHome].owner==='player'&&Object.keys(captured).length===2,'未攻克双关和都城');
  const guestReports=w.reports.filter(r=>r.engagements?.some(e=>e.snapshot?.officers?.some(o=>o.id==='shendu')));
  expect(guestReports.some(r=>r.log?.some(line=>line.includes('系舟为垒'))),'小城没有真实交战与固有战法记录');
  expect(won.roster.owned.shendu.level>1,'小城实战未获得经验');
  expect(guestReplay,'未查看小城实战回放');
  const capital=w.reports.find(r=>r.site===w.enemyHome&&r.battle?.action==='siege'&&r.battle.outcome==='占领');
  expect(capital,'缺少都城攻克战报');
  await nav('report');await click('report',{id:capital.id});
  expect(frame().stage.battle?.id===capital.id && frame().sections.some(s=>s.title==='川陵平定') && find('ask-restart'),'通关结算和下一季入口未出现');
  await mark('capital-report');
  await nav('map');
  expect(frame().mode==='settlement'&&frame().world.status==='won'&&find('ask-restart'),'舆图缺少胜季结算入口');
  await mark('victory');
  await click('ask-restart');await click('restart');
  const next=read();
  expect(next.seasonNumber===2&&next.pastSeasons.at(-1).status==='won','跨季归档失败');
  expect(next.roster.total===won.roster.total&&JSON.stringify(next.roster.history)===JSON.stringify(won.roster.history),'招募跨季丢失');
  expect(next.merit.xp===50&&JSON.stringify(next.roster.teams)===JSON.stringify(won.roster.teams),'名望或阵容跨季丢失');
  expect(next.roster.teams[1][0]==='shendu'&&next.roster.owned.shendu.level===1,'小城编成或本季成长重置失败');
  expect(await command(0,'scout',13),'新季不能侦察');await mark('second-season');
  return {seed:w.seed,firstReport:report.id,firstOrder:march.actionId,firstBattle:report.battle.attack,captured,commands,steps,
    tickets:next.roster.tickets,officers:Object.keys(next.roster.owned).length,renown:next.merit.xp,season:next.seasonNumber,
    guest:{id:'shendu',name:'小城',stars:5,battles:guestReports.length,levelBeforeReset:won.roster.owned.shendu.level,team:1,replay:guestReplay}};
}
