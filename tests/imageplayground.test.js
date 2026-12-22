import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createCodec} from '../dist/apps/imageplayground/src/codec.js';
import {createProject,add,parameters,step,plan} from '../dist/apps/imageplayground/src/project.js';
import {checksum,uploadBackup,downloadBackup,downloadBinaryAsset} from '../dist/shared-profiles/sync.js';
import {describeBinaryAsset} from '../dist/shared-profiles/binary-assets.js';
test('ImagePlayground offline distribution contains code, including the render worker',()=>{
 const inventory=JSON.parse(fs.readFileSync(new URL('../dist/offline-inventory.json',import.meta.url)));
 for(const name of ['app.js','src/app.js','src/render-worker.js','src/cloud.js','src/codec.js','style.css'])
  assert.ok(inventory.some(a=>a.path==='./apps/imageplayground/'+name&&a.groups.includes('app:imageplayground')),name);
 assert.ok(inventory.some(a=>a.path==='./shared-profiles/binary-assets.js'&&a.groups.includes('shell')));
});
test('hosted codec and real shared sync round trip through a simulated Drive API',async()=>{
 const old=globalThis.fetch,objects=new Map(),assets=new Map();let head=null,putCount=0;
 globalThis.fetch=async(url,opts)=>{
  if(url.endsWith('/head'))return Response.json({head});
  if(url.endsWith('/objects/batch')){for(const x of JSON.parse(opts.body).objects)objects.set(x.hash,JSON.parse(x.content));return Response.json({created:1});}
  if(url.endsWith('/objects/read-batch'))return Response.json({objects:Object.fromEntries(JSON.parse(opts.body).hashes.map(h=>[h,objects.get(h)]))});
  if(url.includes('/binary/')){const hash=url.split('/').pop();if(opts.method==='PUT'){putCount++;assets.set(hash,opts.body);return Response.json({hash,size:opts.body.size});}return new Response(assets.get(hash));}
  if(url.endsWith('/commit')){const body=JSON.parse(opts.body);assert.equal(body.expected,head?.id??null);head=body.revision;return Response.json({head});}
  throw Error('Unexpected request '+url);
 };
 try{
  const codec=createCodec({checksum,describeBinaryAsset}),p=createProject('p','Image','source');
  for(let i=1;i<=5;i++)add(p,'l'+i,'brightness',{amount:1});
  const source=new Blob([new Uint8Array([255,0,42])],{type:'image/png'});
  const backup={projects:[p],blobs:new Map([['source',source]])};
  assert.equal((await uploadBackup('profile','imageplayground',backup,null,{codec})).status,'committed');
  const cursor={head:head.id};parameters(p,'l2',{amount:1.5});
  assert.equal((await uploadBackup('profile','imageplayground',backup,cursor,{codec})).status,'committed');assert.equal(putCount,1);
  const downloaded=await downloadBackup('profile','imageplayground',head,()=>{},{codec});
  assert.deepEqual(downloaded.projects,backup.projects);
  const restored=await downloadBinaryAsset('profile','imageplayground',downloaded.files.get('source'));
  assert.deepEqual(new Uint8Array(await restored.arrayBuffer()),new Uint8Array([255,0,42]));
  step(downloaded.projects[0],'l2','undo');assert.equal(plan(downloaded.projects[0]).length,5);assert.equal(plan(downloaded.projects[0])[1].params.amount,1);
  assert.equal((await uploadBackup('profile','imageplayground',backup,cursor,{codec})).status,'divergent');
 }finally{globalThis.fetch=old;}
});
