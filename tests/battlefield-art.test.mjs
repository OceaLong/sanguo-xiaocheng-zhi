import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';

test('the offline battlefield, officer portraits and fallback forces have decodable WebP containers',async()=>{
  const web=new URL('../web/',import.meta.url);
  const sources=(await readdir(web,{recursive:true})).filter(name=>/\.(css|js)$/.test(name));
  const paths=new Set();
  for(const name of sources){
    const file=new URL(name,web);
    const source=await readFile(file,'utf8');
    // CSS URLs resolve from the stylesheet. Generated DOM attributes resolve from the entry page.
    const base=name.endsWith('.css')?file:web;
    for(const [,path] of source.matchAll(/['"](\.{1,2}\/art\/[^'"]+\.webp)['"]/g)){
      paths.add(new URL(path,base).href);
    }
  }
  for(const name of ['chuanling-valley','field-forces','portraits-wei','portraits-shu','portraits-wu','portraits-han','portraits-qun']){
    assert.ok(paths.has(new URL('art/'+name+'.webp',web).href),name+' is referenced by the game');
  }
  for(const path of paths){
    const file=await readFile(new URL(path));
    assert.equal(file.toString('ascii',0,4),'RIFF',path);
    assert.equal(file.toString('ascii',8,12),'WEBP',path);
    assert.equal(file.readUInt32LE(4)+8,file.length,path+' complete encoded file');
  }
});
