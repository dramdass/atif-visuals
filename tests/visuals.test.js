const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const V = require('../atif-visuals.js')
const fixture = () => JSON.parse(fs.readFileSync(require.resolve('../examples/synthetic-flow.json')))
test('valid flow retains exact totals and observable denominator', () => {
  const f = fixture()
  assert.equal(V.validateFlow(f).ok, true)
  const m = V.interventionModel(f)
  assert.equal(m.total, 65)
  assert.equal(m.observable, 40)
  assert.equal(m.paths.reduce((n,p)=>n+p.count,0),65)
  assert.deepEqual(m.paths[0].states,['hypothesis','verification_like','correction'])
  const layout=V.layoutSankey(m)
  for(const stage of layout.stages) assert.equal(stage.nodes.reduce((n,x)=>n+x.count,0),65)
  assert.equal(layout.ribbons.length,m.paths.length)
  assert.ok(layout.ribbons.every(p=>p.segments.length===2))
})
test('trajectory repeats use stage-local nodes and terminal/carry states',()=>{
 const m=V.trajectoryModel(fixture())
 const l=V.layoutSankey(m)
 assert.equal(m.total,20)
 assert.equal(m.stages.length,5)
 assert.deepEqual(m.paths[0].states,['hypothesis','correction','correction','end_of_capture','end_of_capture'])
 assert.equal(l.stages[1].nodes.find(n=>n.id==='correction').count,10)
 assert.equal(l.stages[2].nodes.find(n=>n.id==='correction').count,10)
 assert.ok(l.stages.every(s=>s.nodes.reduce((a,n)=>a+n.count,0)===20))
 assert.notEqual(l.stages[1].nodes.find(n=>n.id==='correction').x,l.stages[2].nodes.find(n=>n.id==='correction').x)
})
test('reject broken totals, duplicates, unknown labels, unsafe counts and impossible action',()=>{
 for(const mutate of [
  f=>f.intervention.total++,
  f=>f.intervention.observable=66,
  f=>f.intervention.paths.push({...f.intervention.paths[0]}),
  f=>f.intervention.paths[0].intent='<img onerror=x>',
  f=>f.intervention.paths[0].count=1.5,
  f=>f.intervention.paths[0].action='not_observable',
  f=>f.intervention.paths[0].count=-1,
  f=>f.intervention.paths[0].count=Number.MAX_SAFE_INTEGER+1,
  f=>f.trajectories.paths[0].moves=['correction','end_of_capture','approval'],
  f=>f.trajectories.paths[0].moves=['correction'],
  f=>f.coverage.discovered++,
  f=>f.intent_resolution.abstained++,
  f=>f.privacy.min_count=20,
 ]) { const f=fixture(); mutate(f); assert.equal(V.validateFlow(f).ok,false,JSON.stringify(f)); }
})
test('flow HTML has readable denominators, exclusive states and path tables; no raw extensions',()=>{
 const f=fixture()
 const html=V.renderFlow(f,{idPrefix:'demo'})
 const bad={...f,raw:'PRIVATE_TEXT_NOT_FOR_RENDER'}
 assert.equal(V.validateFlow(bad).ok,false)
 assert.match(V.renderFlow(bad),/unavailable/)
 assert.doesNotMatch(V.renderFlow(bad),/PRIVATE_TEXT_NOT_FOR_RENDER/)
 assert.match(html,/40 of 65/)
 assert.match(html,/Tool activity not observable/)
 assert.match(html,/Verification-like call/)
 assert.match(html,/No next human input recorded/)
 assert.match(html,/Unknown intent/)
 assert.match(html,/Other\/suppressed/)
 assert.match(html,/<table role="table"/)
 assert.match(html,/data-av-path=/)
 assert.match(html,/aria-pressed="false"/)
 assert.doesNotMatch(html,/PRIVATE_TEXT_NOT_FOR_RENDER/)
 assert.doesNotMatch(html,/NaN|Infinity|onclick=|style=/)
 assert.match(V.renderFlow(null),/unavailable/)
})
test('empty flow is valid and renders explicit empty state',()=>{
 const f=fixture(); f.inputs=0; f.sessions=0; f.intervention={total:0,observable:0,paths:[]};f.trajectories={total:0,max_inputs:4,paths:[]}; f.intent_resolution={classified:0,explicit_other:0,abstained:0}
 assert.equal(V.validateFlow(f).ok,true)
 assert.match(V.renderFlow(f),/No intervention windows/)
})
test('compact chart renders legacy CSS hooks and escapes labels',()=>{
 const rows=[{id:'a',name:'A',count:12,color:'#a34'},{id:'b',name:'<B>',count:8,color:'#334455'}]
 const svg=V.renderTopicMap(rows,20,{idPrefix:'chat-map',className:'chat-topic-map'})
 assert.match(svg,/class="av-topic-map chat-topic-map"/)
 assert.match(svg,/data-topic="a"/)
 assert.match(svg,/id="chat-map-title"/)
 assert.match(svg,/viewBox=/)
 assert.match(V.renderStrip(rows,20,{description:'<unsafe &>',className:'chat-steer-strip'}),/&lt;unsafe &amp;&gt;/)
 assert.throws(()=>V.renderTopicMap(rows,21))
 assert.throws(()=>V.renderTopicMap([{...rows[0],color:'red" onclick="evil()'}],12))
 assert.throws(()=>V.renderTopicMap([{...rows[0],id:'bad"'}],12))
 assert.throws(()=>V.renderTopicMap(rows,20,{idPrefix:'oops"'}))
 assert.throws(()=>V.renderStrip(rows,19))
})
test('deterministic SVG independent of input order and no overflow on tiny values',()=>{
 const f=fixture();const a=V.renderFlow(f);f.intervention.paths.reverse();f.trajectories.paths.reverse();assert.equal(V.renderFlow(f),a)
 const tiny={total:1,observable:1,stages:[{label:'a',id:'a'},{label:'b',id:'b'}],paths:[{states:['a','b'],count:1}]}
 assert.equal(V.layoutSankey(tiny).ribbons[0].segments.length,1)
})

test('cryptographic digest matches producer canonical payload and rejects tampering',async()=>{
 const f=fixture();assert.equal(await V.verifyFlowDigest(f),true)
 f.classifier='modified';assert.equal(V.validateFlow(f).ok,true);assert.equal(await V.verifyFlowDigest(f),false)
})

test('direct generic Sankey rendering cannot inject SVG attributes from a custom registry',()=>{
 const model={total:2,stages:[{id:'a',label:'<stage>',registry:{a:['<unsafe>','red" onclick="evil()']}},{id:'b',label:'b'}],paths:[{states:['a','b'],capture:'full',count:2}]}
 const html=V.renderSankey(model);assert.doesNotMatch(html,/onclick=|<unsafe>|<stage>/);assert.match(html,/&lt;unsafe&gt;/)
})

test('flow binds the exact semantic-v2 snapshot, including coverage and every aggregate',async()=>{
 const f=fixture(), sem=require('../examples/synthetic-semantic.json')
 assert.equal(await V.verifyFlowDigest(f),true)
 assert.equal(await V.verifySemanticDigest(f,sem),true)
 const tampered=structuredClone(sem);tampered.topics.inference++;tampered.topics.agents--
 assert.equal(await V.verifySemanticDigest(f,tampered),false)
 assert.equal(await V.verifySemanticDigest(f,{...sem,generated_at:'2026-12-25T00:00:00Z'}),false)
 assert.equal(await V.verifySemanticDigest(f,{...sem,raw:'private text'}),false)
 const bad=structuredClone(f);delete bad.semantic_digest
 assert.equal(V.validateFlow(bad).ok,false)
 assert.equal(await V.verifySemanticDigest(bad,sem),false)
})
test('tiny published states reserve a full card while exact anchors conserve mass',()=>{
 const model={total:10000,stages:[{id:'s1',label:'Start'},{id:'s2',label:'End'}],paths:[
   {states:['correction','implementation'],capture:'full',count:9988},
   {states:['hypothesis','none'],capture:'full',count:7},
   {states:['experimental_design','unknown'],capture:'full',count:5},
 ]}
 const layout=V.layoutSankey(model)
 const tiny=layout.stages[0].nodes.find(n=>n.id==='hypothesis')
 assert.ok(tiny.cardH>40)
 assert.ok(tiny.y>=tiny.cardY)
 assert.ok(tiny.y+tiny.h<=tiny.cardY+tiny.cardH+1e-8)
 assert.ok(Math.abs(tiny.h-345*7/10000)<1e-8)
 for(const stage of layout.stages){
   assert.ok(Math.abs(stage.nodes.reduce((a,n)=>a+n.h,0)-345)<1e-8)
   for(let i=0;i<stage.nodes.length;i++){
     const n=stage.nodes[i]
     assert.ok(n.cardH>=n.h)
     if(i)assert.ok(n.cardY>=stage.nodes[i-1].cardY+stage.nodes[i-1].cardH)
   }
 }
 const svg=V.renderSankey(model)
 assert.match(svg,/class="av-node-card"/)
 assert.match(svg,/class="av-node-anchor"/)
})

test('project aggregate is strictly bound to semantic data and privacy floors',async()=>{
 const sem=require('../examples/synthetic-semantic.json')
 const crypto=require('node:crypto')
 const stable=x=>Array.isArray(x)?'['+x.map(stable).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}':JSON.stringify(x)
 const hash=x=>crypto.createHash('sha256').update(stable(x)).digest('hex')
 const p={schema:'atif-analytics/projects-v1',classifier:sem.classifier,generated_at:sem.generated_at,inputs:sem.inputs,sessions:sem.sessions,coverage:sem.coverage,privacy:{min_sessions:5},semantic_digest:hash(Object.fromEntries(Object.entries(sem).filter(([k])=>k!=='generated_at'))),projects:[{id:'example-public-project',inputs:25,sessions:5,direct_inputs:10,workspace_inputs:15,interventions:15,observable:10,verification_like:5}],unattributed_inputs:sem.inputs-25}
 p.snapshot_digest=hash(Object.fromEntries(Object.entries(p).filter(([k])=>k!=='generated_at')))
 assert.equal(V.validateProjects(p).ok,true)
 assert.equal(V.projectDetailsSupported(p),false)
 const v2={...p,schema:'atif-analytics/projects-v2',privacy:{min_sessions:5,partition_support:'distinct-sessions-v1'}}
 v2.snapshot_digest=hash(Object.fromEntries(Object.entries(v2).filter(([k])=>!['generated_at','snapshot_digest'].includes(k))))
 assert.equal(V.projectDetailsSupported(v2),true)
 assert.equal(await V.verifyProjectDigest(v2,sem),true)
 assert.equal(V.validateProjects({...v2,privacy:{min_sessions:5}}).ok,false)
 assert.equal(V.projectDetailsSupported({...v2,privacy:{min_sessions:5,partition_support:'input-count'}}),false)
 assert.equal(await V.verifyProjectDigest(p,sem),true)
 const q=structuredClone(p);q.projects[0].sessions=4
 assert.equal(V.validateProjects(q).ok,false)
 const raw=structuredClone(p);raw.projects[0].path='/private/file'
 assert.equal(V.validateProjects(raw).ok,false)
 const different=structuredClone(sem);different.topics.agents++;different.topics.inference--
 assert.equal(await V.verifyProjectDigest(p,different),false)
})

test('version matches package.json, projects array is bounded, and verifyProjectDigest fails closed',async()=>{
 const pkg=require('../package.json')
 assert.equal(V.version,pkg.version)
 const sem=require('../examples/synthetic-semantic.json')
 const crypto=require('node:crypto')
 const stable=x=>Array.isArray(x)?'['+x.map(stable).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}':JSON.stringify(x)
 const hash=x=>crypto.createHash('sha256').update(stable(x)).digest('hex')
 const projects=Array.from({length:1001},(_,i)=>({id:`proj-${i}`,inputs:5,sessions:5,direct_inputs:null,workspace_inputs:null,interventions:null,observable:null,verification_like:null}))
 const big={schema:'atif-analytics/projects-v1',classifier:sem.classifier,generated_at:sem.generated_at,inputs:1001*5,sessions:5,coverage:sem.coverage,privacy:{min_sessions:5},semantic_digest:'0'.repeat(64),snapshot_digest:'0'.repeat(64),projects,unattributed_inputs:0}
 assert.equal(V.validateProjects(big).ok,false)
 const validP={schema:'atif-analytics/projects-v2',classifier:sem.classifier,generated_at:sem.generated_at,inputs:sem.inputs,sessions:sem.sessions,coverage:sem.coverage,privacy:{min_sessions:5,partition_support:'distinct-sessions-v1'},semantic_digest:hash(Object.fromEntries(Object.entries(sem).filter(([k])=>k!=='generated_at'))),projects:[{id:'example-public-project',inputs:25,sessions:5,direct_inputs:10,workspace_inputs:15,interventions:15,observable:10,verification_like:5}],unattributed_inputs:sem.inputs-25}
 validP.snapshot_digest=hash(Object.fromEntries(Object.entries(validP).filter(([k])=>!['generated_at','snapshot_digest'].includes(k))))
 assert.equal(await V.verifyProjectDigest(validP,sem),true)
 // Extra key in semantic must be rejected even if digest matched
 const extraSem={...sem,raw:'private'}
 const validPExtra={...validP,semantic_digest:hash(Object.fromEntries(Object.entries(extraSem).filter(([k])=>k!=='generated_at')))}
 validPExtra.snapshot_digest=hash(Object.fromEntries(Object.entries(validPExtra).filter(([k])=>!['generated_at','snapshot_digest'].includes(k))))
 assert.equal(await V.verifyProjectDigest(validPExtra,extraSem),false)
 // Missing key in semantic rejected
 const missingSem=structuredClone(sem);delete missingSem.sources
 assert.equal(await V.verifyProjectDigest(validP,missingSem),false)
 // Extra key in semantic.coverage rejected
 const badCov=structuredClone(sem);badCov.coverage.extra=0
 assert.equal(await V.verifyProjectDigest(validP,badCov),false)
 // Non-serializable semantic value returns false instead of throwing
 const circular=structuredClone(sem);circular.topics.self=circular
 assert.equal(await V.verifyProjectDigest(validP,circular),false)
 const bigintSem=structuredClone(sem);bigintSem.topics.bad=1n
 assert.equal(await V.verifyProjectDigest(validP,bigintSem),false)
})
