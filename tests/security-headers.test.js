import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

// Parse each Cloudflare path block independently: a worker policy must not
// accidentally satisfy an assertion intended for the launcher document.
function policyFor(headers, path){
 const blocks=headers.split(/\r?\n(?=\S)/).filter(block=>block.split(/\r?\n/,1)[0]===path);
 assert.equal(blocks.length,1,`Expected one header block for ${path}`);
 const policies=blocks[0].split(/\r?\n/).filter(line=>/^\s+Content-Security-Policy:/i.test(line));
 assert.equal(policies.length,1,`Expected one CSP for ${path}`);
 const directives=new Map();
 for(const part of policies[0].replace(/^\s+Content-Security-Policy:\s*/i,'').split(';')){
  const [name,...values]=part.trim().split(/\s+/);
  if(!name)continue;
  assert.ok(!directives.has(name),`Duplicate CSP directive ${name} for ${path}`);
  directives.set(name,values);
 }
 return directives;
}
function assertScriptPolicy(policy){
 // The launcher mounts CharacterManager in its own document, so SQLite WASM
 // needs compilation here too. This does NOT authorize string evaluation.
 assert.deepEqual(policy.get('script-src'),["'self'","'wasm-unsafe-eval'"]);
 for(const name of ['script-src-elem','script-src-attr'])assert.ok(!policy.has(name),`Unexpected override ${name}`);
}

test('packaged launcher permits WASM but enforces same-origin scripts and required app resource classes',()=>{
 const source=read('_headers'),packaged=read('dist/_headers');assert.equal(packaged,source);
 const root=policyFor(packaged,'/*');assertScriptPolicy(root);
 for(const name of ['object-src','base-uri','frame-ancestors','frame-src'])assert.deepEqual(root.get(name),["'none'"]);
 assert.deepEqual(root.get('default-src'),["'self'"]);
 assert.deepEqual(root.get('worker-src'),["'self'",'blob:']);
 assert.deepEqual(root.get('font-src'),["'self'",'data:','blob:']);
 assert.deepEqual(root.get('connect-src'),["'self'",'https://cdn.jsdelivr.net','https://*.tts.speech.microsoft.com']);
 const html=read('dist/index.html');for(const match of html.matchAll(/<script\b([^>]*)>/gi))assert.match(match[1],/\bsrc=/i);assert.doesNotMatch(html,/\bon(?:click|load|error)\s*=/i);
});

test('CharacterManager Python worker retains its restrictive resource policy',()=>{
 const worker=policyFor(read('dist/_headers'),'/apps/charactermanager/python-worker.js');
 assertScriptPolicy(worker);
 assert.deepEqual(worker.get('default-src'),["'none'"]);
 assert.deepEqual(worker.get('connect-src'),["'self'"]);
 assert.deepEqual(worker.get('worker-src'),["'none'"]);
 assert.deepEqual(worker.get('object-src'),["'none'"]);
});

test('script policy rejects unsafe JavaScript evaluation, inline scripts and directive overrides',()=>{
 for(const token of ["'unsafe-eval'","'unsafe-inline'",'https:','*']){
  assert.throws(()=>assertScriptPolicy(new Map([['script-src',["'self'","'wasm-unsafe-eval'",token]]])));
 }
 for(const directive of ['script-src-elem','script-src-attr']){
  assert.throws(()=>assertScriptPolicy(new Map([['script-src',["'self'","'wasm-unsafe-eval'"]],[directive,["'unsafe-inline'"]]])));
 }
 assert.throws(()=>assertScriptPolicy(new Map([['script-src',["'self'"]]])));
});
