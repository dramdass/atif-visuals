const test=require('node:test')
const assert=require('node:assert/strict')
const {validateReplay,renderReplay,bindReplay}=require('../atif-replay.js')
const fixture=require('../examples/replay/fixture.json')
test('synthetic replay checked normalization and outside-verifier outcomes',()=>{
 assert.equal(validateReplay(fixture),true)
 assert.deepEqual(fixture.full.windows.map(w=>w.action),['verification_like','response_only'])
 assert.deepEqual(fixture.history.windows.map(w=>w.action),['not_observable','not_observable'])
 assert.equal(fixture.visible.passed,true);assert.equal(fixture.independent.passed,false)
 const html=renderReplay(fixture)
 assert.equal(html,renderReplay(fixture))
 assert.match(html,/Independent verification \(outside trajectory\)/)
 assert.match(html,/No outcome in this capture/)
 assert.match(html,/aria-live="polite"/)
 assert.match(html,/&quot; HELLO &quot;/)
})
test('reject unsafe or unsupported shape and escape synthetic text',()=>{
 for(const mutate of [f=>f.synthetic=false,f=>f.history.windows[0].action='tool_activity',f=>f.independent.passed=true,f=>f.full.events[0].kind='unknown',f=>f.full.windows[0].step=999,f=>f.raw='unexpected']){
  const f=structuredClone(fixture);mutate(f);assert.equal(validateReplay(f),false);assert.throws(()=>renderReplay(f))
 }
 const x=structuredClone(fixture);x.history.events[0].text=x.full.events[0].text='<img src=x onerror=alert(1)>'
 assert.match(renderReplay(x),/&lt;img /);assert.doesNotMatch(renderReplay(x),/<img /)
 assert.throws(()=>renderReplay(fixture,{idPrefix:'x" onclick="bad'}))
})

test('history must be the same ordered human input projection, regardless of renumbering',()=>{
 for(const mutate of [
  f=>f.history.events[0].text='unrelated prompt',
  f=>f.history.events[1].text=f.history.events[0].text,
  f=>{f.history.events.pop();f.history.windows.pop()},
  f=>{const [a,b]=f.history.events;[a.text,b.text]=[b.text,a.text]}
 ]){
  const f=structuredClone(fixture);mutate(f)
  assert.equal(validateReplay(f),false)
  assert.throws(()=>renderReplay(f))
 }
})

test('renderReplay rejects non-string or overlong idPrefix',()=>{
 for(const bad of [null,123,true,['ok'],{toString:()=>'ok'},'','a'.repeat(129)]){
  assert.throws(()=>renderReplay(fixture,{idPrefix:bad}),TypeError)
 }
 assert.match(renderReplay(fixture,{idPrefix:'a'.repeat(128)}),new RegExp('id="'+'a'.repeat(128)+'-title"'))
})

test('bindReplay validates DOM root',()=>{
 for(const bad of [null,undefined,{},'document',42]){
  assert.throws(()=>bindReplay(bad),TypeError)
 }
 bindReplay({querySelectorAll:()=>[]})
})
