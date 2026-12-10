// Run both client entry points with the Chromium version pinned by Playwright.
import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import {createSeasonWorld,advance,order} from '../web/domain/campaign/world.js';
import {createRoster} from '../web/domain/officers/roster.js';
import {acknowledgeReport} from '../web/ui/reports/result-inbox.js';

const webRoot=new URL('../web/',import.meta.url);

function savedCampaign(){
  const state={version:2,world:createSeasonWorld(1700000000000,77),roster:createRoster(77)};
  for(const team of [0,1])assert.ok(order(state,'march',{tile:13,team}).ok);
  advance(state,Math.max(...state.world.armies.map(a=>a.busy.at)));
  acknowledgeReport(state.world,state.world.reports.find(r=>r.battle).id);
  const unread=state.world.reports.find(r=>r.orderUnread);
  assert.ok(unread && !unread.battle);
  return {raw:JSON.stringify(state),now:state.world.now,unreadId:unread.id};
}

for(const legacyField of [false,true]){
  test((legacyField?'legacy field return':'Godot dock')+' exposes an unread receipt despite a previous favorites filter',async()=>{
    const browser=await chromium.launch();
    try{
      const page=await browser.newPage({viewport:{width:1000,height:550}});
      const seed=savedCampaign();
      const errors=[];
      page.on('pageerror',err=>errors.push(err.message));
      await page.route('https://campaign.test/**',async route=>{
        const name=new URL(route.request().url()).pathname.slice(1);
        const types={html:'text/html',js:'application/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
        await route.fulfill({body:await readFile(new URL(name,webRoot)),contentType:types[name.split('.').pop()]});
      });
      await page.addInitScript(({raw,now,legacyField})=>{
        let save=raw,frame=null,session='',pending='';
        window.NativeGame={
          readSave:()=>save,writeSave:value=>{save=value;return true;},clock:()=>now,
          fieldAvailable:()=>legacyField,
          openField:value=>{session=JSON.parse(value).session;return true;},
          consumeFieldAction:()=>{const action=pending;pending='';return action;},
          publishFrame:value=>{frame=JSON.parse(value);}
        };
        window.controls={
          ready:()=>legacyField?!!session:!!frame,
          openReports:()=>{
            if(legacyField){
              pending=JSON.stringify({action:'nav',tab:'report',session});
              window.dispatchEvent(new Event('gameresume'));
            }else window.CampaignNative.input({revision:frame.revision,id:'nav:report'});
          },
          action:(command,args={})=>{
            if(legacyField){
              const element=[...document.querySelectorAll('[data-act]')].find(el=>
                el.dataset.act===command && Object.keys(args).every(k=>el.dataset[k]===String(args[k])));
              if(!element)throw Error('missing control '+command);
              element.click();
            }else{
              const item=command==='nav'?{id:'nav:'+args.tab}:frame.sections.flatMap(s=>s.rows).find(r=>
                r.command===command && Object.keys(args).every(k=>r.args[k]===String(args[k])));
              if(!item)throw Error('missing command '+command);
              window.CampaignNative.input({revision:frame.revision,id:item.id});
            }
          },
          selected:()=>legacyField?
            document.querySelector('[data-act="report-filter"][aria-pressed="true"]')?.dataset.filter:
            frame.sections.flatMap(s=>s.rows).find(r=>r.command==='report-filter' && r.active)?.args.filter
        };
      },{...seed,legacyField});
      await page.goto('https://campaign.test/'+(legacyField?'index.html':'campaign-native.html'));
      await page.waitForFunction(()=>window.controls?.ready());
      await page.evaluate(()=>window.controls.openReports());
      assert.equal(await page.evaluate(()=>window.controls.selected()),'all');
      async function reopen(){
        await page.evaluate(()=>window.controls.action('report-filter',{filter:'favorites'}));
        assert.equal(await page.evaluate(()=>window.controls.selected()),'favorites');
        await page.evaluate(()=>window.controls.action('nav',{tab:'map'}));
        await page.evaluate(()=>window.controls.openReports());
      }
      await reopen();
      assert.equal(await page.evaluate(()=>window.controls.selected()),'all');
      await page.evaluate(id=>window.controls.action('open-order-report',{id}),seed.unreadId);
      await page.evaluate(()=>window.controls.action('report-list'));
      await reopen();
      assert.equal(await page.evaluate(()=>window.controls.selected()),'favorites');
      assert.deepEqual(errors,[]);
    }finally{await browser.close();}
  });
}
