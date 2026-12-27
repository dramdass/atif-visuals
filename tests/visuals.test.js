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

test('validateFlow enforces privacy floor on observable and unobservable suppressed residuals',()=>{
 const f=fixture()
 // Base fixture has obsRes=0 and unobsRes=10 (>= 5) -> valid
 assert.equal(V.validateFlow(f).ok,true)
 // Differencing leak: obsRes=1 (< 5), unobsRes=9 (>= 5) -> rejected
 const leakObs=structuredClone(f);leakObs.intervention.observable=41
 assert.equal(V.validateFlow(leakObs).ok,false)
 // Differencing leak: obsRes=9 (>= 5), unobsRes=1 (< 5) -> rejected
 const leakUnobs=structuredClone(f);leakUnobs.intervention.observable=49
 assert.equal(V.validateFlow(leakUnobs).ok,false)
 // Valid split inside suppressed pool: obsRes=5, unobsRes=5 -> valid
 const safeSplit=structuredClone(f);safeSplit.intervention.observable=45
 assert.equal(V.validateFlow(safeSplit).ok,true)
 // Tiny single pooled bucket (total < k && paths.length === 1) remains valid
 const tiny=structuredClone(f)
 tiny.intervention={total:3,observable:1,paths:[{intent:'suppressed',capture:'suppressed',action:'suppressed',next_move:'suppressed',count:3}]}
 assert.equal(V.validateFlow(tiny).ok,true)
})

test('digest matches Python ensure_ascii on U+007F, rejects NaN/Infinity/undefined, and catches errors in verifyFlowDigest',async()=>{
 const crypto=require('node:crypto')
 const sem=require('../examples/synthetic-semantic.json')
 const pyStable=x=>Array.isArray(x)?'['+x.map(pyStable).join(',')+']':x&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+pyStable(x[k])).join(',')+'}':JSON.stringify(x)
 const pyHash=x=>crypto.createHash('sha256').update(pyStable(x).replace(/[\x7f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))).digest('hex')

 // U+007F DEL matches Python json.dumps(..., ensure_ascii=True)
 const semDel=structuredClone(sem)
 semDel.sources[0].harness='Claude\x7f'
 const pDel={schema:'atif-analytics/projects-v2',classifier:semDel.classifier,generated_at:semDel.generated_at,inputs:semDel.inputs,sessions:semDel.sessions,coverage:semDel.coverage,privacy:{min_sessions:5,partition_support:'distinct-sessions-v1'},semantic_digest:pyHash(Object.fromEntries(Object.entries(semDel).filter(([k])=>k!=='generated_at'))),projects:[{id:'example-public-project',inputs:25,sessions:5,direct_inputs:10,workspace_inputs:15,interventions:15,observable:10,verification_like:5}],unattributed_inputs:semDel.inputs-25}
 pDel.snapshot_digest=pyHash(Object.fromEntries(Object.entries(pDel).filter(([k])=>!['generated_at','snapshot_digest'].includes(k))))
 assert.equal(await V.verifyProjectDigest(pDel,semDel),true)

 // NaN / Infinity / -Infinity / undefined / -0 must NOT silently serialize as null/0
 for(const bad of [NaN,Infinity,-Infinity,undefined,-0]){
  assert.throws(()=>V.stableJSON({a:bad}),TypeError)
  const semBad=structuredClone(sem);semBad.topics.inference=bad
  assert.equal(await V.verifyProjectDigest(pDel,semBad),false)
 }

 // verifyFlowDigest catches digest errors and returns false instead of rejecting
 const origDigest=globalThis.crypto.subtle.digest
 globalThis.crypto.subtle.digest=async()=>{throw new Error('boom')}
 try{assert.equal(await V.verifyFlowDigest(fixture()),false)}finally{globalThis.crypto.subtle.digest=origDigest}
})

test('bind guards non-Element targets and builds clean ARIA status from td[data-label]',()=>{
 let clickHandler=null
 const status={textContent:''}
 const cells=[
  {getAttribute:k=>k==='data-label'?'Human intervention':null,textContent:'Hypotheses'},
  {getAttribute:k=>k==='data-label'?'Count':null,textContent:'15'},
 ]
 const row={querySelectorAll:sel=>sel==='td[data-label]'?cells:[]}
 let pressed='false'
 const button={
  dataset:{avPath:'0'},
  hasAttribute:()=>false,
  getAttribute:k=>k==='aria-pressed'?pressed:null,
  setAttribute:(k,v)=>{if(k==='aria-pressed')pressed=v},
  closest:sel=>sel==='tr'?row:button,
 }
 const panel={
  dataset:{},
  contains:el=>el===button,
  classList:{toggle:()=>{}},
  querySelector:sel=>sel==='.av-status'?status:null,
  querySelectorAll:sel=>sel==='button[data-av-path]'?[button]:[],
  addEventListener:(ev,fn)=>{if(ev==='click')clickHandler=fn},
 }
 const root={querySelectorAll:sel=>sel==='[data-av-flow]'?[panel]:[]}
 V.bind(root)
 assert.equal(typeof clickHandler,'function')
 // Non-Element target without closest does not throw
 clickHandler({target:null})
 clickHandler({target:{}})
 // Text node target delegates via parentElement and builds clean ARIA summary
 clickHandler({target:{parentElement:button}})
 assert.equal(status.textContent,'Highlighted path 1: Human intervention: Hypotheses, Count: 15')
})

test('wave3: validateFlow parity with flow.py when knownVisible===0 or knownHidden===0',()=>{
 // Valid snapshot with 0 < observable < k (knownVisible === 0) and unobsRes = 18 - 13 = 5 >= k
 const fObsSmall=fixture()
 fObsSmall.intervention={
  total:20,
  observable:2,
  paths:[
   {intent:'architecture',capture:'history_only',action:'not_observable',next_move:'correction',count:13},
   {intent:'suppressed',capture:'suppressed',action:'suppressed',next_move:'suppressed',count:7},
  ],
 }
 assert.equal(V.validateFlow(fObsSmall).ok,true)

 // Same observable=2 but unobsRes = 18 - 15 = 3 < k with knownHidden > 0 -> still rejected
 const fObsSmallLeakUnobs=fixture()
 fObsSmallLeakUnobs.intervention={
  total:20,
  observable:2,
  paths:[
   {intent:'architecture',capture:'history_only',action:'not_observable',next_move:'correction',count:15},
   {intent:'suppressed',capture:'suppressed',action:'suppressed',next_move:'suppressed',count:5},
  ],
 }
 assert.equal(V.validateFlow(fObsSmallLeakUnobs).ok,false)

 // Valid snapshot with 0 < total - observable < k (knownHidden === 0) and obsRes = 18 - 13 = 5 >= k
 const fUnobsSmall=fixture()
 fUnobsSmall.intervention={
  total:20,
  observable:18,
  paths:[
   {intent:'hypothesis',capture:'full',action:'verification_like',next_move:'correction',count:13},
   {intent:'suppressed',capture:'suppressed',action:'suppressed',next_move:'suppressed',count:7},
  ],
 }
 assert.equal(V.validateFlow(fUnobsSmall).ok,true)

 // Differencing leak still rejected when knownVisible > 0 and 0 < obsRes < k
 const fLeakObs=fixture()
 fLeakObs.intervention={
  total:25,
  observable:12,
  paths:[
   {intent:'hypothesis',capture:'full',action:'verification_like',next_move:'correction',count:10},
   {intent:'architecture',capture:'history_only',action:'not_observable',next_move:'correction',count:8},
   {intent:'suppressed',capture:'suppressed',action:'suppressed',next_move:'suppressed',count:7},
  ],
 }
 assert.equal(V.validateFlow(fLeakObs).ok,false)
})

test('wave3: reject negative zero -0 in counts across validators and charts',()=>{
 const f=fixture()
 f.coverage.failed=-0
 assert.equal(V.validateFlow(f).ok,false)
 const f2=fixture()
 f2.inputs=-0
 assert.equal(V.validateFlow(f2).ok,false)
 assert.throws(()=>V.renderTopicMap([{id:'a',count:-0,color:'#334455'}],0))
 assert.throws(()=>V.renderStrip([{count:-0,color:'#334455'}],0))
 const sem=require('../examples/synthetic-semantic.json')
 const p={schema:'atif-analytics/projects-v1',classifier:sem.classifier,generated_at:sem.generated_at,inputs:sem.inputs,sessions:sem.sessions,coverage:sem.coverage,privacy:{min_sessions:5},semantic_digest:'0'.repeat(64),snapshot_digest:'0'.repeat(64),projects:[],unattributed_inputs:-0}
 assert.equal(V.validateProjects(p).ok,false)
})

test('wave3: stableJSON sorts keys by Unicode code point matching Python sort_keys=True',()=>{
 // U+FF00 (65280) < U+1F600 (128512) by code point, whereas UTF-16 puts 0xD83D < 0xFF00
 const obj={'\u{1F600}':1,'\uFF00':2,'\uE000':3,'z':4}
 assert.equal(V.stableJSON(obj),'{"z":4,"\uE000":3,"\uFF00":2,"\u{1F600}":1}')
})

test('wave3: layoutSankey scales linearly on large path counts',()=>{
 const n=5000
 const paths=Array.from({length:n},(_,i)=>({states:['s_'+i,'t_'+i],capture:'full',count:1}))
 const model={total:n,stages:[{id:'a',label:'A'},{id:'b',label:'B'}],paths}
 const t0=Date.now()
 const layout=V.layoutSankey(model)
 const elapsed=Date.now()-t0
 assert.equal(layout.ribbons.length,n)
 assert.equal(layout.stages[0].nodes.length,n)
 assert.ok(elapsed<5000,`layoutSankey took ${elapsed}ms`)
})

test('wave3: verifyProjectDigest and verifySemanticDigest strictly validate nested semantic tables',async()=>{
 const crypto=require('node:crypto')
 const f=fixture(),sem=require('../examples/synthetic-semantic.json')
 const pyHash=x=>crypto.createHash('sha256').update(V.stableJSON(x).replace(/[\x7f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))).digest('hex')
 const makeProject=s=>{
  const p={schema:'atif-analytics/projects-v2',classifier:s.classifier,generated_at:s.generated_at,inputs:s.inputs,sessions:s.sessions,coverage:s.coverage,privacy:{min_sessions:5,partition_support:'distinct-sessions-v1'},semantic_digest:pyHash(Object.fromEntries(Object.entries(s).filter(([k])=>k!=='generated_at'))),projects:[{id:'example-public-project',inputs:25,sessions:5,direct_inputs:10,workspace_inputs:15,interventions:15,observable:10,verification_like:5}],unattributed_inputs:s.inputs-25}
  p.snapshot_digest=pyHash(Object.fromEntries(Object.entries(p).filter(([k])=>!['generated_at','snapshot_digest'].includes(k))))
  return p
 }
 const makeFlow=s=>{
  const fl=structuredClone(f)
  fl.semantic_digest=pyHash(Object.fromEntries(Object.entries(s).filter(([k])=>k!=='generated_at')))
  fl.snapshot_digest=pyHash(Object.fromEntries(Object.entries(fl).filter(([k])=>!['generated_at','snapshot_digest'].includes(k))))
  return fl
 }

 const mutations=[
  s=>{s.topics.smuggled=0},
  s=>{s.resolution.smuggled=0},
  s=>{s.intents.smuggled=0},
  s=>{s.followthrough.smuggled=0},
  s=>{s.formal.smuggled=0},
  s=>{s.by_intent.smuggled={tool_activity:0,response_only:0,no_response:0,history_only:0,message_only:0,verification_activity:0}},
  s=>{s.by_intent.hypothesis.smuggled=0},
  s=>{s.sources[0].x=null},
  s=>{s.sources[0].extra='leak'},
  s=>{s.coverage.extra=0},
  s=>{s.topics.inference=10}, // breaks sum === inputs
  s=>{s.topics.unknown=22;s.topics.inference=43}, // breaks unknown === unresolved
  s=>{s.by_intent.hypothesis.verification_activity=16}, // > tool_activity
  s=>{s.formal.inputs=101}, // > inputs
 ]
 for(const mutate of mutations){
  const badSem=structuredClone(sem)
  mutate(badSem)
  const p=makeProject(badSem)
  const fl=makeFlow(badSem)
  assert.equal(await V.verifyProjectDigest(p,badSem),false,mutate.toString())
  assert.equal(await V.verifySemanticDigest(fl,badSem),false,mutate.toString())
 }
})

test('wave4: semantic-v3 joint k-anonymity validation, digests, and negative rejections',async()=>{
 const crypto=require('node:crypto')
 const pyHash=x=>crypto.createHash('sha256').update(V.stableJSON(x).replace(/[\x7f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))).digest('hex')
 const makeTriple=sem=>{
  const fl={
   schema:'atif-analytics/flow-v1',
   classifier:sem.classifier,
   generated_at:sem.generated_at,
   inputs:sem.inputs,
   sessions:sem.sessions,
   coverage:sem.coverage,
   privacy:{min_count:5},
   intent_resolution:{classified:sem.inputs-sem.intents.other,explicit_other:5,abstained:sem.intents.other-5},
   semantic_digest:pyHash(Object.fromEntries(Object.entries(sem).filter(([k])=>k!=='generated_at'))),
   intervention:{
    total:125,
    observable:77,
    paths:[
     {intent:'hypothesis',capture:'full',action:'verification_like',next_move:'suppressed',count:10},
     {intent:'hypothesis',capture:'full',action:'tool_activity',next_move:'suppressed',count:10},
     {intent:'hypothesis',capture:'history_only',action:'not_observable',next_move:'suppressed',count:10},
     {intent:'experimental_design',capture:'full',action:'response_only',next_move:'suppressed',count:10},
     {intent:'experimental_design',capture:'history_only',action:'not_observable',next_move:'suppressed',count:10},
     {intent:'correction',capture:'full',action:'verification_like',next_move:'suppressed',count:10},
     {intent:'correction',capture:'full',action:'tool_activity',next_move:'suppressed',count:10},
     {intent:'correction',capture:'full',action:'response_only',next_move:'suppressed',count:10},
     {intent:'correction',capture:'history_only',action:'not_observable',next_move:'suppressed',count:10},
     {intent:'implementation',capture:'full',action:'no_response',next_move:'suppressed',count:10},
     {intent:'implementation',capture:'history_only',action:'not_observable',next_move:'suppressed',count:10},
     {intent:'suppressed',capture:'suppressed',action:'suppressed',next_move:'suppressed',count:15},
    ],
   },
   trajectories:{
    total:sem.sessions,
    max_inputs:4,
    paths:[{capture:'suppressed',moves:['suppressed'],count:sem.sessions}],
   },
  }
  fl.snapshot_digest=pyHash(Object.fromEntries(Object.entries(fl).filter(([k])=>!['generated_at','snapshot_digest'].includes(k))))
  const proj={
   schema:'atif-analytics/projects-v2',
   classifier:sem.classifier,
   generated_at:sem.generated_at,
   inputs:sem.inputs,
   sessions:sem.sessions,
   coverage:sem.coverage,
   privacy:{min_sessions:5,partition_support:'distinct-sessions-v1'},
   semantic_digest:fl.semantic_digest,
   projects:[{id:'example-public-project',inputs:40,sessions:8,direct_inputs:20,workspace_inputs:20,interventions:25,observable:15,verification_like:10}],
   unattributed_inputs:sem.inputs-40,
  }
  proj.snapshot_digest=pyHash(Object.fromEntries(Object.entries(proj).filter(([k])=>!['generated_at','snapshot_digest'].includes(k))))
  return {fl,proj}
 }

 // Valid semantic-v3 snapshot with 2D-suppressed by_intent nulls, formal null, and pooled 'Other' source:
 // Hidden cells: hypothesis.no_response(4) + hypothesis.message_only(1) -> row res = 5;
 //               experimental_design.no_response(3) + experimental_design.message_only(7) -> row res = 10;
 //               col no_response res = 4+3 = 7 (>=5, 2 nulls); col message_only res = 1+7 = 8 (>=5, 2 nulls);
 //               flow suppressed pool = 7 (obs) + 8 (unobs) = 15.
 const semV3={
  schema:'atif-analytics/semantic-v3',
  classifier:'bge-small-en-v1.5-qwen4b-context-v7',
  generated_at:'2026-12-26T00:00:00Z',
  privacy:{min_count:5,min_sessions:5,cross_artifact:'joint-v1'},
  inputs:200,
  sessions:40,
  topics:{inference:80,agents:80,world:0,cloud:0,writing:0,product:0,career:0,personal:0,mixed:0,coordination:0,unknown:40},
  resolution:{direct:160,context:0,adjudicated:0,mixed:0,unresolved:40},
  intents:{hypothesis:35,experimental_design:30,correction:40,architecture:0,implementation:20,question:25,approval:20,other:30},
  followthrough:{tool_activity:40,response_only:20,no_response:17,history_only:40,message_only:8,verification_activity:20},
  formal:{inputs:30,sessions:10,history_only:20,model_check_activity:null},
  by_intent:{
   hypothesis:{tool_activity:20,response_only:0,no_response:null,history_only:10,message_only:null,verification_activity:10},
   experimental_design:{tool_activity:0,response_only:10,no_response:null,history_only:10,message_only:null,verification_activity:0},
   correction:{tool_activity:20,response_only:10,no_response:0,history_only:10,message_only:0,verification_activity:10},
   architecture:{tool_activity:0,response_only:0,no_response:0,history_only:0,message_only:0,verification_activity:0},
   implementation:{tool_activity:0,response_only:0,no_response:10,history_only:10,message_only:0,verification_activity:0},
  },
  sources:[
   {harness:'Claude',inputs:100,sessions:20},
   {harness:'Claude History',inputs:80,sessions:13},
   {harness:'Other',inputs:20,sessions:7},
  ],
  coverage:{discovered:40,processed:40,failed:0,skipped:0,pending:0},
 }
 const {fl,proj}=makeTriple(semV3)
 assert.equal(V.validateSemantic(semV3),true)
 assert.equal(await V.verifySemanticDigest(fl,semV3),true)
 assert.equal(await V.verifyProjectDigest(proj,semV3),true)
 // Legacy semantic-v2 fixture remains accepted alongside semantic-v3.
 assert.equal(V.validateSemantic(require('../examples/synthetic-semantic.json')),true)

 // Whole-corpus tiny (<k) semantic-v3 with single 'Other' source and all non-zero by_intent suppressed is valid.
 const tinyV3={
  schema:'atif-analytics/semantic-v3',
  classifier:'bge-small-en-v1.5-qwen4b-context-v7',
  generated_at:'2026-12-26T00:00:00Z',
  privacy:{min_count:5,min_sessions:5,cross_artifact:'joint-v1'},
  inputs:2,
  sessions:1,
  topics:{inference:2,agents:0,world:0,cloud:0,writing:0,product:0,career:0,personal:0,mixed:0,coordination:0,unknown:0},
  resolution:{direct:2,context:0,adjudicated:0,mixed:0,unresolved:0},
  intents:{hypothesis:0,experimental_design:0,correction:0,architecture:0,implementation:2,question:0,approval:0,other:0},
  followthrough:{tool_activity:2,response_only:0,no_response:0,history_only:0,message_only:0,verification_activity:2},
  formal:{inputs:1,sessions:1,history_only:null,model_check_activity:null},
  by_intent:{
   hypothesis:{tool_activity:0,response_only:0,no_response:0,history_only:0,message_only:0,verification_activity:0},
   experimental_design:{tool_activity:0,response_only:0,no_response:0,history_only:0,message_only:0,verification_activity:0},
   correction:{tool_activity:0,response_only:0,no_response:0,history_only:0,message_only:0,verification_activity:0},
   architecture:{tool_activity:0,response_only:0,no_response:0,history_only:0,message_only:0,verification_activity:0},
   implementation:{tool_activity:null,response_only:0,no_response:0,history_only:0,message_only:0,verification_activity:null},
  },
  sources:[{harness:'Other',inputs:2,sessions:1}],
  coverage:{discovered:1,processed:1,failed:0,skipped:0,pending:0},
 }
 assert.equal(V.validateSemantic(tinyV3),true)

 // Negative semantic-v3 rejections:
 const badMutations=[
  ['missing privacy',s=>{delete s.privacy}],
  ['min_count < 5',s=>{s.privacy.min_count=4}],
  ['min_sessions < 5',s=>{s.privacy.min_sessions=4}],
  ['wrong cross_artifact',s=>{s.privacy.cross_artifact='legacy'}],
  ['extra privacy key',s=>{s.privacy.extra=1}],
  ['sub-k by_intent cell',s=>{s.by_intent.hypothesis.no_response=4;s.by_intent.hypothesis.message_only=1}],
  ['sub-k row residual',s=>{s.intents.hypothesis=34;s.intents.question=26;s.followthrough.no_response=16}],
  ['sub-k col residual',s=>{s.by_intent.implementation.no_response=14;s.intents.implementation=24;s.intents.question=21}],
  ['single null cell in row/col with disclosed>0',s=>{s.by_intent.correction.response_only=null}],
  ['tool_activity null with non-null verification',s=>{s.by_intent.correction.tool_activity=null}],
  ['sub-k other_tool (tool - ver)',s=>{s.by_intent.correction.verification_activity=17;s.followthrough.verification_activity=27}],
  ['sub-k formal model_check_activity',s=>{s.formal.model_check_activity=2}],
  ['sub-k formal complementary residual',s=>{s.formal.history_only=28}],
  ['non-null formal subcount when formal.inputs < k',s=>{s.formal={inputs:2,sessions:2,history_only:0,model_check_activity:null}}],
  ['sub-k source row (Pi: 1)',s=>{s.sources[0].inputs=99;s.sources[0].sessions=19;s.sources.push({harness:'Pi',inputs:1,sessions:1})}],
  ['sub-k Other source alongside kept sources',s=>{s.sources[0].inputs=116;s.sources[0].sessions=24;s.sources[2]={harness:'Other',inputs:4,sessions:3}}],
  ['unknown source harness in v3',s=>{s.sources[0].harness='CustomHarness'}],
 ]
 for(const [label,mutate] of badMutations){
  const bad=structuredClone(semV3)
  mutate(bad)
  assert.equal(V.validateSemantic(bad),false,label)
  const {fl:badFl,proj:badProj}=makeTriple(bad)
  assert.equal(await V.verifySemanticDigest(badFl,bad),false,label+' (flow)')
  assert.equal(await V.verifyProjectDigest(badProj,bad),false,label+' (proj)')
 }

 // Flow disclosing a stratum that semantic-v3 suppressed to null must be rejected by verifySemanticDigest!
 // (Give leakFlow unobsRes=0 and obsRes=7>=5 so validateFlow itself passes, proving verifySemanticDigest catches the semantic-v3 coupling!)
 const leakFlow=structuredClone(fl)
 leakFlow.intervention.paths=leakFlow.intervention.paths.filter(p=>p.capture!=='suppressed')
 leakFlow.intervention.paths.push(
  {intent:'experimental_design',capture:'message_only',action:'not_observable',next_move:'suppressed',count:8},
  {intent:'suppressed',capture:'suppressed',action:'suppressed',next_move:'suppressed',count:7},
 )
 leakFlow.snapshot_digest=pyHash(Object.fromEntries(Object.entries(leakFlow).filter(([k])=>!['generated_at','snapshot_digest'].includes(k))))
 assert.equal(V.validateFlow(leakFlow).ok,true)
 assert.equal(await V.verifySemanticDigest(leakFlow,semV3),false)
})

test('validateProjects unattributed floor and verifyProjectDigest cross-snapshot residual k-anonymity',async()=>{
 const crypto=require('node:crypto')
 const sem=require('../examples/synthetic-semantic.json')
 // sem has inputs=100, semI=65, semO=40, semV=15, k=5
 const pyHash=x=>crypto.createHash('sha256').update(V.stableJSON(x).replace(/[\x7f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))).digest('hex')
 const semDigest=pyHash(Object.fromEntries(Object.entries(sem).filter(([k])=>k!=='generated_at')))
 const buildProject=(projects,unattributed,overrides={})=>{
  const p={
   schema:'atif-analytics/projects-v2',
   classifier:sem.classifier,
   generated_at:sem.generated_at,
   inputs:sem.inputs,
   sessions:sem.sessions,
   coverage:sem.coverage,
   privacy:{min_sessions:5,partition_support:'distinct-sessions-v1'},
   semantic_digest:semDigest,
   projects,
   unattributed_inputs:unattributed,
   ...overrides,
  }
  p.snapshot_digest=pyHash(Object.fromEntries(Object.entries(p).filter(([k])=>!['generated_at','snapshot_digest'].includes(k))))
  return p
 }

 // 1. validateProjects enforces unattributed_inputs === 0 || >= k || (projects.length === 0 && unattributed === inputs).
 const subKUnattr=buildProject(
  [{id:'proj-a',inputs:97,sessions:15,direct_inputs:50,workspace_inputs:47,interventions:null,observable:null,verification_like:null}],
  3,
 )
 assert.equal(V.validateProjects(subKUnattr).ok,false)
 assert.equal(await V.verifyProjectDigest(subKUnattr,sem),false)

 const zeroUnattr=buildProject(
  [{id:'proj-a',inputs:100,sessions:20,direct_inputs:50,workspace_inputs:50,interventions:null,observable:null,verification_like:null}],
  0,
 )
 assert.equal(V.validateProjects(zeroUnattr).ok,true)
 assert.equal(await V.verifyProjectDigest(zeroUnattr,sem),true)

 const tinyEmpty=buildProject([],3,{inputs:3,sessions:2})
 assert.equal(V.validateProjects(tinyEmpty).ok,true)

 // 2. verifyProjectDigest enforces cross-snapshot residual k-anonymity across (resIn, resI, resO, resV).
 // All-zero residual when single disclosed project accounts for entire population -> valid.
 const exactAll=buildProject(
  [{id:'proj-a',inputs:100,sessions:20,direct_inputs:50,workspace_inputs:50,interventions:65,observable:40,verification_like:15}],
  0,
 )
 assert.equal(V.validateProjects(exactAll).ok,true)
 assert.equal(await V.verifyProjectDigest(exactAll,sem),true)

 // Safe residuals (>= 5 across every bin): resIn=30, resI=20, resO=10, resV=5 (diffs: 10, 10, 5, 5) -> valid.
 const safeRes=buildProject(
  [{id:'proj-a',inputs:70,sessions:12,direct_inputs:35,workspace_inputs:35,interventions:45,observable:30,verification_like:10}],
  30,
 )
 assert.equal(V.validateProjects(safeRes).ok,true)
 assert.equal(await V.verifyProjectDigest(safeRes,sem),true)

 const badResidualCases=[
  // resV = 15 - 12 = 3 (< 5)
  ['sub-k resV', [{id:'proj-a',inputs:70,sessions:12,direct_inputs:35,workspace_inputs:35,interventions:45,observable:30,verification_like:12}], 30],
  // resO - resV = (40-32) - (15-10) = 8 - 5 = 3 (< 5)
  ['sub-k resO-resV', [{id:'proj-a',inputs:70,sessions:12,direct_inputs:35,workspace_inputs:35,interventions:45,observable:32,verification_like:10}], 30],
  // resI - resO = (65-52) - (40-30) = 13 - 10 = 3 (< 5)
  ['sub-k resI-resO', [{id:'proj-a',inputs:70,sessions:12,direct_inputs:35,workspace_inputs:35,interventions:52,observable:30,verification_like:10}], 30],
  // resIn - resI = (100-72) - (65-40) = 28 - 25 = 3 (< 5)
  ['sub-k resIn-resI', [{id:'proj-a',inputs:72,sessions:12,direct_inputs:36,workspace_inputs:36,interventions:40,observable:30,verification_like:10}], 28],
  // resV = 15 - 20 = -5 (< 0)
  ['negative resV', [{id:'proj-a',inputs:70,sessions:12,direct_inputs:35,workspace_inputs:35,interventions:45,observable:30,verification_like:20}], 30],
  // resI = 65 - 62 = 3 (< 5)
  ['sub-k resI', [{id:'proj-a',inputs:80,sessions:15,direct_inputs:40,workspace_inputs:40,interventions:62,observable:40,verification_like:15}], 20],
 ]
 for(const [label,rows,unattr] of badResidualCases){
  const bad=buildProject(rows,unattr)
  assert.equal(V.validateProjects(bad).ok,true,label+' should pass standalone schema check')
  assert.equal(await V.verifyProjectDigest(bad,sem),false,label+' must be rejected by cross-snapshot residual check')
 }

 // CI workflow has top-level concurrency block.
 const ci=fs.readFileSync(require.resolve('../.github/workflows/ci.yml'),'utf8')
 assert.match(ci,/\nconcurrency:\n/)
})

test('round2: single-null zero-cell rejection, cross-artifact pool/source checks, intent_resolution null, and layoutSankey shape',async()=>{
 const crypto=require('node:crypto')
 const pyHash=x=>crypto.createHash('sha256').update(V.stableJSON(x).replace(/[\x7f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))).digest('hex')
 const sem={
  schema:'atif-analytics/semantic-v3',
  classifier:'bge-small-en-v1.5-qwen4b-context-v7',
  generated_at:'2026-12-27T00:00:00Z',
  privacy:{min_count:5,min_sessions:5,cross_artifact:'joint-v1'},
  inputs:120,
  sessions:30,
  topics:{inference:60,agents:60,world:0,cloud:0,writing:0,product:0,career:0,personal:0,mixed:0,coordination:0,unknown:0},
  resolution:{direct:120,context:0,adjudicated:0,mixed:0,unresolved:0},
  intents:{hypothesis:10,experimental_design:0,correction:40,architecture:0,implementation:40,question:10,approval:10,other:10},
  followthrough:{tool_activity:40,response_only:40,no_response:10,history_only:0,message_only:0,verification_activity:20},
  formal:{inputs:0,sessions:0,history_only:0,model_check_activity:0},
  by_intent:{
   hypothesis:{tool_activity:0,response_only:null,no_response:null,history_only:0,message_only:0,verification_activity:0},
   experimental_design:{tool_activity:0,response_only:0,no_response:0,history_only:0,message_only:0,verification_activity:0},
   correction:{tool_activity:20,response_only:20,no_response:0,history_only:0,message_only:0,verification_activity:10},
   architecture:{tool_activity:0,response_only:0,no_response:0,history_only:0,message_only:0,verification_activity:0},
   implementation:{tool_activity:20,response_only:null,no_response:null,history_only:0,message_only:0,verification_activity:10},
  },
  sources:[
   {harness:'Claude History',inputs:40,sessions:10},
   {harness:'Other',inputs:80,sessions:20},
  ],
  coverage:{discovered:30,processed:30,failed:0,skipped:0,pending:0},
 }
 // 1. Single-null zero-cell subtraction leak (disclosed === 0, activeCols >= 2, nullAdd === 1) must be rejected.
 const singleNullRow=structuredClone(sem)
 singleNullRow.intents.hypothesis=2
 singleNullRow.intents.question=18
 singleNullRow.followthrough.no_response=2
 singleNullRow.by_intent.hypothesis={tool_activity:0,response_only:0,no_response:null,history_only:0,message_only:0,verification_activity:0}
 singleNullRow.by_intent.implementation={tool_activity:20,response_only:20,no_response:0,history_only:0,message_only:0,verification_activity:10}
 assert.equal(V.validateSemantic(singleNullRow),false)

 // Single-null in virtual other_tool column with disclosedOt === 0 and activeRows >= 2 must be rejected.
 const singleNullOt=structuredClone(sem)
 singleNullOt.followthrough.verification_activity=38
 singleNullOt.by_intent.hypothesis={tool_activity:0,response_only:0,no_response:10,history_only:0,message_only:0,verification_activity:0}
 singleNullOt.by_intent.correction={tool_activity:20,response_only:20,no_response:0,history_only:0,message_only:0,verification_activity:null}
 singleNullOt.by_intent.implementation={tool_activity:20,response_only:20,no_response:0,history_only:0,message_only:0,verification_activity:20}
 assert.equal(V.validateSemantic(singleNullOt),false)

 // Valid semantic-v3 passes.
 assert.equal(V.validateSemantic(sem),true)

 const makeFlow=(overrides={})=>{
  const fl={
   schema:'atif-analytics/flow-v1',
   classifier:sem.classifier,
   generated_at:sem.generated_at,
   inputs:sem.inputs,
   sessions:sem.sessions,
   coverage:sem.coverage,
   privacy:{min_count:5},
   intent_resolution:{classified:110,explicit_other:null,abstained:null},
   semantic_digest:pyHash(Object.fromEntries(Object.entries(sem).filter(([k])=>k!=='generated_at'))),
   intervention:{
    total:90,
    observable:90,
    paths:[
     {intent:'correction',capture:'full',action:'verification_like',next_move:'suppressed',count:10},
     {intent:'correction',capture:'full',action:'tool_activity',next_move:'suppressed',count:10},
     {intent:'correction',capture:'full',action:'response_only',next_move:'suppressed',count:20},
     {intent:'implementation',capture:'full',action:'verification_like',next_move:'suppressed',count:10},
     {intent:'implementation',capture:'full',action:'tool_activity',next_move:'suppressed',count:10},
     {intent:'suppressed',capture:'suppressed',action:'suppressed',next_move:'suppressed',count:30},
    ],
   },
   trajectories:{
    total:30,
    max_inputs:4,
    paths:[
     {capture:'history_only',moves:['suppressed'],count:10},
     {capture:'suppressed',moves:['suppressed'],count:20},
    ],
   },
   ...overrides,
  }
  fl.snapshot_digest=pyHash(Object.fromEntries(Object.entries(fl).filter(([k])=>!['generated_at','snapshot_digest'].includes(k))))
  return fl
 }

 // 2. Suppressed intent_resolution (null, null) validates, verifies digest, and renders cleanly.
 const validFl=makeFlow()
 assert.equal(V.validateFlow(validFl).ok,true)
 assert.equal(await V.verifySemanticDigest(validFl,sem),true)
 const html=V.renderFlow(validFl)
 assert.match(html,/split withheld for privacy/)
 assert.doesNotMatch(html,/null|NaN/)

 // Single-null or sub-k non-null intent_resolution rejected by validateFlow.
 for(const badIr of [
  {classified:110,explicit_other:null,abstained:8},
  {classified:110,explicit_other:2,abstained:8},
  {classified:120,explicit_other:null,abstained:null},
 ]){
  assert.equal(V.validateFlow(makeFlow({intent_resolution:badIr})).ok,false)
 }

 // 3. Cross-artifact obsRem < k leak:
 //    sem has followthrough.no_response=2 (whole column < 5, 2 nulls in hyp & impl) and
 //    discloses correction.response_only=20. Flow pools correction.response_only(20) + no_response(2) + message_only(8) = 30
 //    so obsPool=22 (>=5) and unobsPool=8 (>=5), passing validateFlow individually,
 //    yet obsRem = obsPool(22) - obsLeaked(20) = 2 < 5 -> verifySemanticDigest MUST REJECT!
 const obsRemSem=structuredClone(sem)
 obsRemSem.intents={hypothesis:5,experimental_design:0,correction:40,architecture:0,implementation:45,question:10,approval:10,other:10}
 obsRemSem.followthrough={tool_activity:40,response_only:40,no_response:2,history_only:0,message_only:8,verification_activity:20}
 obsRemSem.by_intent={
  hypothesis:{tool_activity:0,response_only:0,no_response:null,history_only:0,message_only:null,verification_activity:0},
  experimental_design:{tool_activity:0,response_only:0,no_response:0,history_only:0,message_only:0,verification_activity:0},
  correction:{tool_activity:20,response_only:20,no_response:0,history_only:0,message_only:0,verification_activity:10},
  architecture:{tool_activity:0,response_only:0,no_response:0,history_only:0,message_only:0,verification_activity:0},
  implementation:{tool_activity:20,response_only:20,no_response:null,history_only:0,message_only:null,verification_activity:10},
 }
 assert.equal(V.validateSemantic(obsRemSem),true)
 const obsRemFl={
  schema:'atif-analytics/flow-v1',
  classifier:obsRemSem.classifier,
  generated_at:obsRemSem.generated_at,
  inputs:obsRemSem.inputs,
  sessions:obsRemSem.sessions,
  coverage:obsRemSem.coverage,
  privacy:{min_count:5},
  intent_resolution:{classified:110,explicit_other:5,abstained:5},
  semantic_digest:pyHash(Object.fromEntries(Object.entries(obsRemSem).filter(([k])=>k!=='generated_at'))),
  intervention:{
   total:90,
   observable:82,
   paths:[
    {intent:'correction',capture:'full',action:'verification_like',next_move:'suppressed',count:10},
    {intent:'correction',capture:'full',action:'tool_activity',next_move:'suppressed',count:10},
    {intent:'implementation',capture:'full',action:'verification_like',next_move:'suppressed',count:10},
    {intent:'implementation',capture:'full',action:'tool_activity',next_move:'suppressed',count:10},
    {intent:'implementation',capture:'full',action:'response_only',next_move:'suppressed',count:20},
    {intent:'suppressed',capture:'suppressed',action:'suppressed',next_move:'suppressed',count:30},
   ],
  },
  trajectories:{total:30,max_inputs:4,paths:[{capture:'history_only',moves:['suppressed'],count:10},{capture:'suppressed',moves:['suppressed'],count:20}]},
 }
 obsRemFl.snapshot_digest=pyHash(Object.fromEntries(Object.entries(obsRemFl).filter(([k])=>!['generated_at','snapshot_digest'].includes(k))))
 assert.equal(V.validateFlow(obsRemFl).ok,true)
 assert.equal(await V.verifySemanticDigest(obsRemFl,obsRemSem),false)

 // 4. Per-capture-kind flow.trajectories vs semantic.sources residual leak rejected by verifySemanticDigest!
 //    sem.sources has Claude History (10) + Other (20); if flow releases message_only (19) and history_only (10)? No, total=30:
 //    Give sem.sources: Claude (10), Claude History (10), Other (10) -> kept full=10, history=10, other=10.
 //    Flow trajectories releases full=11 (diff=1 < 5!), history_only=10, message_only=9 -> MUST BE REJECTED!
 const srcLeakSem=structuredClone(sem)
 srcLeakSem.sources=[
  {harness:'Claude',inputs:40,sessions:10},
  {harness:'Claude History',inputs:40,sessions:10},
  {harness:'Other',inputs:40,sessions:10},
 ]
 assert.equal(V.validateSemantic(srcLeakSem),true)
 const srcLeakFl=makeFlow({
  semantic_digest:pyHash(Object.fromEntries(Object.entries(srcLeakSem).filter(([k])=>k!=='generated_at'))),
  trajectories:{
   total:30,
   max_inputs:4,
   paths:[
    {capture:'full',moves:['suppressed'],count:11},
    {capture:'history_only',moves:['suppressed'],count:10},
    {capture:'message_only',moves:['suppressed'],count:9},
   ],
  },
 })
 assert.equal(V.validateFlow(srcLeakFl).ok,true)
 assert.equal(await V.verifySemanticDigest(srcLeakFl,srcLeakSem),false)

 // 5. layoutSankey rejects malformed stage/path element shapes with clean TypeError.
 for(const badModel of [
  null,
  [],
  {total:2,stages:[null,{label:'B'}],paths:[{states:['a','b'],count:2}]},
  {total:2,stages:[{id:'a'},{label:'B'}],paths:[{states:['a','b'],count:2}]},
  {total:2,stages:[{label:123},{label:'B'}],paths:[{states:['a','b'],count:2}]},
  {total:2,stages:[{label:'A',registry:[]},{label:'B'}],paths:[{states:['a','b'],count:2}]},
  {total:2,stages:[{label:'A'},{label:'B'}],paths:[null]},
  {total:2,stages:[{label:'A'},{label:'B'}],paths:['bad']},
 ]){
  assert.throws(()=>V.layoutSankey(badModel),TypeError)
 }
})
