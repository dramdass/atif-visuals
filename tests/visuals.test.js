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
