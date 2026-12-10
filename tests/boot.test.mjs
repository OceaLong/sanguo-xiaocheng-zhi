import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function boot({modules = true, hit = [], missingHasOwn = false} = {}) {
  const events = [], timers = new Map(), listeners = {};
  let timerId = 0, reloads = 0;
  function element(tagName) {
    const children = [];
    return {tagName: tagName.toUpperCase(), children, textContent: '', className: '',
      appendChild(node) { children.push(node); return node; },
      setAttribute() {}, addEventListener(type, fn) { this['on' + type] = fn; }
    };
  }
  const root = element('div'), head = element('head'), stage = element('p');
  const document = {head, elementsFromPoint() { return hit; }, querySelector() { return null; },
    getElementById(id) { return id === 'game' ? root : stage; },
    createElement(tag) {
      const node = element(tag);
      if (tag === 'script' && modules) node.noModule = false;
      return node;
    }
  };
  const window = {document, location: {reload() { reloads++; }},
    setTimeout(fn) { timers.set(++timerId, fn); return timerId; },
    clearTimeout(id) { timers.delete(id); },
    addEventListener(type, fn) { listeners[type] = fn; },
    NativeBoot: {phase: value=>events.push(['phase',value]),ready: ()=>events.push(['ready']),
      unansweredTaps: ()=>events.push(['unansweredTaps']),
      failed: (stage,detail)=>events.push(['failed',stage,detail])}
  };
  const context=vm.createContext({window,document});
  if(missingHasOwn) vm.runInContext('delete Object.hasOwn',context);
  vm.runInContext(readFileSync(new URL('../web/boot.js', import.meta.url),'utf8'),context);
  return {context,window,head,root,timers,events,listeners,get reloads() { return reloads; }};
}

test('module-capable WebViews missing Object.hasOwn can check game actions',()=>{
  const {context}=boot({missingHasOwn:true});
  assert.equal(vm.runInContext("Object.hasOwn({scout:1},'scout')",context),true);
  assert.equal(vm.runInContext("Object.hasOwn({scout:1},'constructor')",context),false);
  assert.equal(vm.runInContext("Object.hasOwn(Object.create(null),'scout')",context),false);
});
test('unsupported WebView gets a retry screen before module load',()=>{
  const env=boot({modules:false});
  assert.equal(env.head.children.length,0);
  assert.deepEqual(env.events.at(-1).slice(0,2),['failed','检查游戏脚本支持']);
  const screen=env.root.children.at(-1);
  screen.children.find(node=>node.tagName==='BUTTON').onclick();
  assert.equal(env.reloads,1);
});

test('three missed taps on enabled controls raise a native diagnostic exactly once',()=>{
  const button={tagName:'BUTTON',hasAttribute: name=>name==='data-act'};
  const env=boot({hit:[{tagName:'DIV'},button]});
  env.window.GameBoot.ready();
  for(let i=0;i<4;i++) {
    env.window.GameBoot.checkTap(.5,.25);
    const pending=[...env.timers.values()];
    env.timers.clear();
    pending.forEach(fn=>fn());
  }
  assert.equal(env.events.filter(([type])=>type==='unansweredTaps').length,1);
});

test('successful dispatch, disabled controls and text never raise a missed-tap alert',()=>{
  for(const hit of [[],[{tagName:'BUTTON',disabled:true}],[{tagName:'BUTTON',hasAttribute:()=>true}]]) {
    const env=boot({hit});
    env.window.GameBoot.ready();
    for(let i=0;i<3;i++) {
      env.window.GameBoot.checkTap(.5,.25);
      if(hit[0] && !hit[0].disabled) env.window.GameBoot.interaction();
      Array.from(env.timers.values()).forEach(fn=>fn());
      env.timers.clear();
    }
    assert.deepEqual(env.events.at(-1),['ready']);
  }
});
test('missing entry, evaluation failure and stalled startup each expose their stage',()=>{
  const missing=boot();
  missing.head.children[0].onerror();
  assert.deepEqual(missing.events.at(-1).slice(0,2),['failed','载入游戏脚本']);
  const syntax=boot();
  syntax.listeners.error({message:'Unexpected token',target:syntax.window});
  assert.match(syntax.events.at(-1)[2],/Unexpected token/);
  const stalled=boot();
  stalled.window.GameBoot.opening();
  Array.from(stalled.timers.values()).at(-1)();
  assert.deepEqual(stalled.events.at(-1).slice(0,2),['failed','打开战局']);
  assert.match(stalled.events.at(-1)[2],/超时/);
  stalled.window.GameBoot.ready();
  assert.equal(stalled.events.at(-1)[0],'failed');
});
test('first render disarms startup watchdog and ignores later errors',()=>{
  const env=boot();
  env.window.GameBoot.opening();
  env.window.GameBoot.ready();
  env.listeners.error({target:env.window,message:'late'});
  assert.deepEqual(env.events.at(-1),['ready']);
  assert.equal(env.timers.size,0);
});
