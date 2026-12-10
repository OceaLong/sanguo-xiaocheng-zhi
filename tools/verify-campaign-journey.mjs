import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath, pathToFileURL} from 'node:url';

// Run inside a real browser or Android WebView. The external runner supplies the
// test clock and read-only save inspection. All orders and claims go through UI.
export async function playSeason() {
  const qa=window.journeyTest;
  const find=s=>document.querySelector(s);
  const save=()=>JSON.parse(qa.read());
  const start=save().world.started;
  const hour=3600000, day=24*hour;
  const steps=[], commands={};
  let phase='开局';
  const expect=(yes,hint)=>{if(!yes)throw Error(phase+' · '+hint);};
  const act=name=>'[data-act="'+name+'"]';
  const waitPaint=()=>new Promise(resolve=>setTimeout(resolve,0));
  const available=selector=>{
    const e=find(selector);
    return e && !e.disabled && e.getClientRects().length>0;
  };
  function click(selector) {
    expect(available(selector),'不可用控件 '+selector);
    find(selector).click();
  }
  function choose(selector,value) {
    expect(available(selector),'不可用选项 '+selector);
    const e=find(selector);
    e.value=value;
    expect(e.value===value,'无选项 '+value);
    e.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function clearReport() {
    if(available(act('report-list')))click(act('report-list'));
  }
  function nav(tab) {
    clearReport();
    click(act('nav')+'[data-tab="'+tab+'"]');
  }
  function advanceTo(time) {
    expect(time>=save().world.now,'测试时钟不能后退');
    qa.time(time);
    window.dispatchEvent(new Event('gameresume'));
  }
  async function mark(label,observation={}) {
    const w=save().world;
    steps.push({label,day:Math.floor((w.now-w.started)/day)+1,...observation});
    await qa.milestone?.(label,observation);
    await waitPaint();
  }
  function countOrder(key) {commands[key]=(commands[key]||0)+1;}
  function command(team,type,tile) {
    const w=save().world;
    if(w.armies[team].busy)return false;
    if(type==='recruit'){
      nav('city');
      click(act('city-page')+'[data-page="military"]');
      click(act('team')+'[data-id="'+team+'"]');
    }else{
      nav('map');
      click('.field-pin[data-id="'+tile+'"]');
      const strategy=find('.tile-strategies');
      if(!strategy.open)click('.tile-strategies>summary');
      click(act('team')+'[data-id="'+team+'"]');
    }
    const button=act('order')+'[data-type="'+type+'"]';
    if(!available(button))return false;
    click(button);
    if(['march','siege','defend'].includes(type))click(act('confirm-order'));
    const job=save().world.armies[team].busy;
    expect(job?.type===type && (type==='recruit'||job.tile===tile),'军令未保存 '+type);
    countOrder(type);
    return true;
  }
  function buildBarracks() {
    const w=save().world, level=w.buildings.barracks+1;
    if(level>5 || w.construction)return false;
    nav('city');
    click(act('city-page')+'[data-page="build"]');
    click(act('city-tier')+'[data-building="barracks"][data-level="'+level+'"]');
    const button=act('order')+'[data-type="upgrade"]';
    if(!available(button))return false;
    click(button);
    expect(save().world.construction?.building==='barracks','扩建未入队');
    countOrder('upgrade');
    return true;
  }

  expect(save().world.firstMarch?.active && save().roster.total===0 && !save().pastSeasons?.length,'起点必须是新局');
  click(act('guide-next'));
  const scouting=save().world.armies.find(a=>a.busy?.type==='scout').busy;
  expect(scouting.tile===13,'引导侦察目标');
  countOrder('scout');
  advanceTo(scouting.at);
  expect(save().world.tiles[13].intel?.troops>0,'斥候未返回情报');
  click(act('guide-next'));
  click(act('confirm-order'));
  countOrder('march');
  const first=save().world.armies.find(a=>a.busy?.type==='march').busy;
  advanceTo(first.at);
  expect(!!find('.battle-result-screen'),'首战未自动展示');
  const report=save().world.reports.find(r=>r.battle && r.orders.some(o=>o.actionId===first.actionId));
  expect(report && report.site===13 && !save().world.firstMarch.active,'首战回执或指引未完成');
  await mark('侦察、出征与首份战报',{site:'麦汀',action:first.actionId,report:report.id,troops:report.battle.attack});
  click(act('report-detail-tab')+'[data-tab="stats"]');
  expect(!!find('.stat-table .stat-officer'),'缺少武将统计');
  click(act('report-stat-kind')+'[data-kind="skills"]');
  expect(!!find('.stat-table tbody tr'),'缺少逐项战法统计');
  click(act('report-detail-tab')+'[data-tab="replay"]');
  click(act('report-frame')+'[data-frame="1"]');
  click(act('battle-watch'));
  expect(!!find('.battle-theater'),'战斗回放未打开');
  click(act('battle-speed')+'[data-speed="3"]');
  click(act('battle-exit'));
  click(act('report-list'));

  phase='访贤和编成';
  nav('recruit');
  click(act('m-draw')+'[data-count="5"]');
  expect(save().roster.total===5,'访贤未入库');
  await mark('五次招募',{draws:save().roster.history.map(d=>d.id)});
  click(act('m-receipt-close'));
  nav('army');
  const team=1;
  click(act('m-team')+'[data-team="'+team+'"]');
  click(act('m-show-edit'));
  const slotSelector=act('m-slot')+'[data-team="1"][data-slot="2"]';
  const original=save().roster.teams[1][2];
  const free=[...find(slotSelector).options].find(o=>o.value && !o.disabled && !save().roster.teams.flat().includes(o.value));
  // Duplicate draws or a full command allowance may leave no eligible new
  // officer. In that case the player can relieve and reinstate this deputy.
  const replacement=free?.value||'';
  choose(slotSelector,replacement);
  expect(save().roster.teams[1][2]===replacement,'副将调遣未生效');
  // The main expedition uses its original teams. Both roster edits pass through
  // the same controls a player uses; returning the new officer makes him idle.
  choose(slotSelector,original);
  await mark('调将与归队',{fielded:replacement||null,returned:original});
  click(act('m-section')+'[data-section="manuals"]');
  expect(!!find('[data-manual-search]'),'无法进入战法库');
  click(act('m-section')+'[data-section="stores"]');

  phase='日常和名望';
  nav('duties');
  for(const id of ['attendance','scout','order','visit']){
    const selector=act('duty-claim')+'[data-id="'+id+'"]';
    click(selector);
    expect(find(selector).disabled,'已领奖仍可重复领取 '+id);
  }
  click(act('duty-section')+'[data-id="ranks"]');
  click(act('rank-claim')+'[data-id="2"]');
  expect(save().merit.xp===50 && save().merit.rankClaims.includes(2),'名望与赏赐');
  await mark('领取四项日常与二阶名望奖',{renown:save().merit.xp,tickets:save().roster.tickets,research:save().roster.insight});
  phase='营建征兵';
  expect(buildBarracks(),'首日募兵营不可扩建');
  expect(command(0,'recruit',save().world.home),'首日征兵未执行');
  await mark('扩建募兵营、征兵',{construction:save().world.construction.at,levy:save().world.armies[0].busy.at});

  const passes=[[13,14,8],[18,19,20,21]],centre=[13,14,15,16,17];
  const captured=new Map();
  for(let visit=1;visit<=90;visit++){
    advanceTo(start+visit*8*hour);
    const w=save().world;
    phase='第 '+(Math.floor((w.now-start)/day)+1)+' 天';
    for(const target of [8,21])if(w.tiles[target].owner==='player'&&!captured.has(target)){
      captured.set(target,true);
      await mark('攻克'+w.tiles[target].name,{tile:target});
    }
    if(w.status!=='playing')break;
    buildBarracks();
    if(visit<60){
      for(const [i,route] of passes.entries()){
        const army=w.armies[i],pass=route.at(-1);
        const next=route.find(id=>w.tiles[id].owner!=='player');
        if(army.troops<Math.min(750,army.capacity*.8))command(i,'recruit',w.home);
        else if(w.tiles[pass].owner==='player' && w.invasion?.tile===pass)command(i,'defend',pass);
        else if(next!==undefined)command(i,w.tiles[next].kind==='city'?'siege':'march',next);
      }
    }else{
      const next=centre.find(id=>w.tiles[id].owner!=='player');
      if(next===w.enemyHome && !command(1,'blockade',next))command(1,'lure',next);
      if(w.armies[0].troops<650)command(0,'recruit',w.home);
      else if(next!==undefined)command(0,next===w.enemyHome?'siege':'march',next);
    }
    await waitPaint();
  }
  const won=save(),w=won.world;
  expect(w.status==='won' && w.tiles[w.enemyHome].owner==='player' && captured.size===2,'双关与都城胜利条件未同时达成');
  clearReport();
  nav('duties');
  expect(find('.ending')?.textContent.includes('川陵平定'),'结算界面缺失');
  await mark('攻克赤旌府、胜利结算',{city:w.tiles[w.enemyHome].name,reports:w.serial,build:w.buildings.barracks});
  click(act('ask-restart'));
  click(act('restart'));
  const next=save();
  expect(next.seasonNumber===2 && next.pastSeasons.at(-1).status==='won','结算归档失败');
  expect(next.world.status==='playing' && next.world.tiles[next.world.enemyHome].owner==='enemy','第二季新局状态');
  expect(next.roster.tickets===won.roster.tickets && next.roster.total===5,'招募资产继承失败');
  expect(JSON.stringify(next.roster.history)===JSON.stringify(won.roster.history),'招募记录继承失败');
  expect(JSON.stringify(next.roster.teams)===JSON.stringify(won.roster.teams),'阵容继承失败');
  expect(next.merit.xp===won.merit.xp && next.merit.rankClaims.includes(2),'名望继承失败');
  expect(Object.values(next.roster.owned).every(c=>c.level===1),'新季武将未重置等级');
  expect(command(0,'scout',13),'第二季首道军令下达失败');
  await mark('下一季可操作',{season:next.seasonNumber,officers:Object.keys(next.roster.owned).length,tickets:next.roster.tickets,renown:next.merit.xp,nextOrder:save().world.armies[0].busy.actionId});
  return {seed:w.seed,commands,steps};
}

async function main() {
  const require=createRequire(import.meta.url);
  const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
  const options=Object.fromEntries(process.argv.slice(2).map(arg=>{const i=arg.indexOf('=');return [arg.slice(2,i),arg.slice(i+1)];}));
  const temp=await fs.mkdtemp(path.join(os.tmpdir(),'chuanling-journey-'));
  let assets=fileURLToPath(new URL('../web/',import.meta.url));
  if(options.apk){
    const entries=execFileSync('unzip',['-Z1',options.apk],{encoding:'utf8'});
    const entry=entries.split('\n').find(x=>/^assets\/(?:(?:campaign|web)\/)?index\.html$/.test(x));
    assert.ok(entry,'APK 缺少战役入口');
    const dir=entry.slice(0,-'index.html'.length);
    execFileSync('unzip',['-q',path.resolve(options.apk),dir+'*','-d',temp]);
    assets=path.join(temp,dir);
  }
  let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,args:['--enable-unsafe-swiftshader']});
    const page=await browser.newPage({viewport:{width:1060,height:600},timezoneId:'Asia/Shanghai'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('http://campaign.test/**',async route=>{
      const name=new URL(route.request().url()).pathname.slice(1)||'index.html';
      const type={'.js':'application/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml'}[path.extname(name)];
      try {await route.fulfill({body:await fs.readFile(path.join(assets,name)),contentType:type});}
      catch {await route.fulfill({status:404,body:''});}
    });
    await page.exposeFunction('noteMilestone',async (label,data)=>{
      console.log(label,JSON.stringify(data));
      if(options.screenshots && ['攻克赤旌府、胜利结算','下一季可操作'].includes(label)){
        await fs.mkdir(options.screenshots,{recursive:true});
        await page.screenshot({path:path.join(options.screenshots,label.startsWith('下一')?'season-two.png':'season-won.png')});
      }
    });
    await page.addInitScript(()=>{
      let now=new Date('2026-12-10T00:00:00+08:00').getTime();
      Date.now=()=>now;
      const original=Crypto.prototype.getRandomValues;
      Crypto.prototype.getRandomValues=function(buffer){
        if(buffer instanceof Uint32Array && buffer.length===1){buffer[0]=77;return buffer;}
        return original.call(this,buffer);
      };
      window.journeyTest={time:value=>{now=value;},read:()=>localStorage.getItem('chuanling.campaign.1'),milestone:window.noteMilestone};
    });
    await page.goto('http://campaign.test/');
    await page.waitForSelector('[data-act="guide-next"]');
    const result=await page.evaluate(playSeason);
    assert.deepEqual(errors,[]);
    if(options.output)await fs.writeFile(options.output,JSON.stringify(result,null,2)+'\n');
    console.log(JSON.stringify(result,null,2));
  } finally {
    await browser?.close();
    await fs.rm(temp,{recursive:true,force:true});
  }
}
if(process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)main().catch(error=>{console.error(error);process.exitCode=1;});
