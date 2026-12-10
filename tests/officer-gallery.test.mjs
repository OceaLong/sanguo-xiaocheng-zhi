import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoster,GENERALS,divisionStrength} from '../web/domain/officers/roster.js';
import {createSeasonWorld} from '../web/domain/campaign/world.js';
import {renderMuster,handleMuster,backFromMuster} from '../web/ui/officers/muster.js';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

function setup() {
  const state={roster:createRoster(3),world:createSeasonWorld(100000,35)};
  const ui={musterSection:'officers'},ctx={ui,state,render(){}};
  const act=(action,dataset={},value='')=>handleMuster(ctx,action,{dataset,value});
  return {state,ui,act,page:()=>renderMuster(ctx,'army')};
}
const cardIds=html=>[...html.matchAll(/class="muster-entry" data-act="m-inspect" data-id="([^"]+)"/g)].map(row=>row[1]);

test('the gallery searches names and skills and filters actual roster deployments and leader strengths',()=>{
  const {state,ui,act,page}=setup();
  assert.equal(cardIds(page()).length,6);
  state.roster.allocations[0]='lead';
  state.world.armies[0].troops=1111;
  assert.match(page(),new RegExp('第一军 · 主将</span><b>'+divisionStrength(state.roster,0,1111)[0]+' 兵'));
  act('m-catalog',{filter:'all'});assert.equal(cardIds(page()).length,76);
  act('m-gallery-faction',{faction:'川陵'});assert.deepEqual(cardIds(page()),['shendu']);
  act('m-gallery-faction',{faction:'吴'});assert.equal(cardIds(page()).length,15);
  act('m-gallery-posted');assert.deepEqual(cardIds(page()),state.roster.teams[1]);
  act('m-officer-search',{},'  鲁肃 ');assert.deepEqual(cardIds(page()),['lusu']);
  act('m-gallery-clear');act('m-officer-search',{},GENERALS.zhaoyun.signature);assert.ok(cardIds(page()).includes('zhaoyun'));
  act('m-officer-search',{},'<img onerror=alert(1)>');assert.match(page(),/没有符合条件/);assert.ok(!page().includes('value="<img'));assert.match(page(),/&lt;img/);
  assert.equal(ui.musterAll,true);
});

test('both recruited and unowned officers can open their full painting, switch framing and read the correct biography',()=>{
  for(const id of ['lusu','zhenshi']){
    const {ui,act,page}=setup();act('m-catalog',{filter:'all'});act('m-inspect',{id});act('m-painting',{id});
    assert.match(page(),new RegExp('class="painting-stage"><img src="./art/officer-'+id+'\\.webp"'));
    assert.match(page(),new RegExp(GENERALS[id].signature));act('m-paint-zoom');assert.match(page(),/painting-close/);
    assert.equal(backFromMuster(ui),true);assert.match(page(),/id="officer-detail"/);
    act('m-painting',{id});act('m-life',{id});assert.match(page(),/officer-life/);assert.match(page(),new RegExp(GENERALS[id].name+'列传'));
    act('m-painting',{id});act('m-close-inspection');assert.match(page(),/officer-life/);
    act('m-close-inspection');assert.match(page(),/id="officer-detail"/);
    act('m-close-inspection');assert.match(page(),/class="officer-gallery"/);
  }
});

function webpSize(image) {
  for(let offset=12;offset+8<=image.length;){
    const type=image.toString('ascii',offset,offset+4),data=offset+8;
    if(type==='VP8X')return [image.readUIntLE(data+4,3)+1,image.readUIntLE(data+7,3)+1];
    if(type==='VP8 ')return [image.readUInt16LE(data+6)&0x3fff,image.readUInt16LE(data+8)&0x3fff];
    if(type==='VP8L'){
      const packed=image.readUInt32LE(data+1);
      return [(packed&0x3fff)+1,((packed>>>14)&0x3fff)+1];
    }
    const bytes=image.readUInt32LE(offset+4);
    offset=data+bytes+(bytes%2);
  }
  throw Error('Missing WebP dimensions.');
}

test('all officers have distinct upright paintings, with full-resolution artwork for the opening teams',async()=>{
  const opening=new Set(createRoster(0).teams.flat());
  const digests=await Promise.all(Object.keys(GENERALS).map(async id=>{
    const image=await readFile(new URL('../web/art/officer-'+id+'.webp',import.meta.url));
    assert.equal(image.toString('ascii',8,12),'WEBP',id);
    assert.equal(image.readUInt32LE(4)+8,image.length,id);
    const [width,height]=webpSize(image);
    assert.ok(height>width && width>=375,id+' needs its own upright illustration');
    if(opening.has(id))assert.ok(height>=1300,id+' needs a full-size opening portrait');
    return createHash('sha256').update(image).digest('hex');
  }));
  assert.equal(new Set(digests).size,Object.keys(GENERALS).length);
});
