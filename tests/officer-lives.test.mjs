import test from 'node:test';
import assert from 'node:assert/strict';
import {GENERALS} from '../web/domain/officers/roster.js';
import {officerLives,renderOfficerLife} from '../web/ui/officers/officer-lives.js';

test('all officers have individual offline biographies with a named source',()=>{
  const ids=Object.keys(GENERALS);
  assert.deepEqual(Object.keys(officerLives).sort(),ids.sort());
  assert.equal(new Set(ids.map(id=>officerLives[id][0])).size,ids.length);
  for(const id of ids){
    const [heading,first,second,source]=officerLives[id];
    assert.ok(first.length>=33 && second.length>=33,id);
    assert.ok(source.includes('《') && source.includes('》'),id);
    const article=renderOfficerLife(id);
    for(const part of [heading,first,second,source]) assert.ok(article.includes(part),id);
  }
});
test('biographies distinguish literary characters, recorded names and uncertain identity',()=>{
  assert.match(renderOfficerLife('zhoucang'),/演义人物/);
  assert.match(renderOfficerLife('shendu'),/原创客将/);
  assert.match(renderOfficerLife('sunshangxiang'),/通称/);
  assert.match(renderOfficerLife('huangyueying'),/黄承彦之女/);
  assert.match(renderOfficerLife('wufu'),/身份疑问/);
  assert.equal(renderOfficerLife('absent'),'');
});
