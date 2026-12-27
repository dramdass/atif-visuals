/* ATIF Visuals 0.1.9 — Apache-2.0. Render closed-label aggregate snapshots only. */
const ATIFVisuals = (() => {
  'use strict'
  const VERSION='0.1.9'
  const COUNT_LIMIT=Number.MAX_SAFE_INTEGER
  const MAP_LIMIT=10000000
  const INTENTS={
    hypothesis:['Hypotheses & alternatives','#a94a27'],
    experimental_design:['Evaluation & experiment design','#365a57'],
    architecture:['Architecture decisions','#667ea3'],
    correction:['Corrections & constraints','#ab7f98'],
    implementation:['Implementation requests','#78844d'],
    question:['Questions','#a18d60'],
    approval:['Approvals & continuations','#c3aa8a'],
    other:['Other intent','#948176'],
    unknown:['Unknown intent','#bdb7ac'],
    none:['No next human input recorded','#c9c5bd'],
    end_of_capture:['End of capture','#c9c5bd'],
    continues_beyond_prefix:['Continues beyond prefix','#667ea3'],
    suppressed:['Other/suppressed','#948176'],
  }
  const ACTIONS={
    verification_like:['Verification-like call','#365a57'],
    tool_activity:['Other tool activity','#78844d'],
    response_only:['Response only','#667ea3'],
    no_response:['No response recorded','#a18d60'],
    not_observable:['Tool activity not observable','#bdb7ac'],
    suppressed:['Other/suppressed','#948176'],
  }
  const CAPTURES={
    full:['Full response trace','#365a57'],
    history_only:['History-only','#bdb7ac'],
    message_only:['Message-only','#a18d60'],
    suppressed:['Other/suppressed','#948176'],
  }
  const INTERVENTION_IDS=['hypothesis','experimental_design','architecture','correction','implementation','suppressed']
  const MOVE_IDS=['hypothesis','experimental_design','architecture','correction','implementation','question','approval','other','unknown','suppressed']
  const TERMINAL_IDS=['end_of_capture','continues_beyond_prefix']
  const COVERAGE_KEYS=['discovered','processed','failed','skipped','pending']
  const SEMANTIC_KEYS=['schema','classifier','generated_at','inputs','sessions','topics','resolution','intents','followthrough','formal','by_intent','sources','coverage']
  const SEMANTIC_V3_KEYS=[...SEMANTIC_KEYS,'privacy']
  const SEMANTIC_TOPICS=['inference','agents','world','cloud','writing','product','career','personal','mixed','coordination','unknown']
  const RESOLUTION_KEYS=['direct','context','adjudicated','mixed','unresolved']
  const SEMANTIC_INTENTS=['hypothesis','experimental_design','correction','architecture','implementation','question','approval','other']
  const SEMANTIC_INTERVENTIONS=['hypothesis','experimental_design','correction','architecture','implementation']
  const FOLLOW_KEYS=['tool_activity','response_only','no_response','history_only','message_only','verification_activity']
  const ADDITIVE_FOLLOW_KEYS=['tool_activity','response_only','no_response','history_only','message_only']
  const SEMANTIC_V3_HARNESSES=['Claude','Claude History','Codex','Pi','Gemini','Antigravity','OTel','ATIF','Harbor','OpenAI','Inspect','Other']
  const FORMAL_KEYS=['inputs','sessions','history_only','model_check_activity']
  const own=(o,k)=>o!==null&&typeof o==='object'&&Object.hasOwn(o,k)
  const dict=o=>o!==null&&typeof o==='object'&&!Array.isArray(o)
  const exactKeys=(o,keys)=>dict(o)&&Object.keys(o).length===keys.length&&keys.every(k=>own(o,k))
  const count=n=>Number.isSafeInteger(n)&&!Object.is(n,-0)&&n>=0&&n<=COUNT_LIMIT
  const keyedCounts=(obj,keys)=>exactKeys(obj,keys)&&keys.every(k=>own(obj,k)&&count(obj[k]))
  const positive=n=>count(n)&&n>0
  const sum=values=>values.reduce((a,b)=>a+b,0)
  const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
  const number=n=>(Object.is(n,-0)?0:Number(n)).toLocaleString('en-US')
  const pct=(n,t)=>t?(100*n/t).toFixed(1)+'%':'—'
  const idSafe=s=>typeof s==='string'&&/^[a-zA-Z][a-zA-Z0-9_-]{0,100}$/.test(s)
  const colorSafe=s=>typeof s==='string'&&/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(s)
  const cls=(base,more)=>{ if(more===undefined||more==='')return base; if(typeof more!=='string'||!more.split(/\s+/).every(idSafe))throw new TypeError('invalid CSS class');return base+' '+more }
  const prefix=(value,fallback)=>{const p=value??fallback;if(!idSafe(p))throw new TypeError('invalid ID prefix');return p}
  const label=(map,key)=>own(map,key)&&typeof map[key]?.[0]==='string'?map[key][0]:String(key)
  const color=(map,key)=>own(map,key)&&colorSafe(map[key]?.[1])?map[key][1]:'#948176'
  const order=(map,key)=>Object.keys(map).indexOf(key)
  const allowed=(map,k)=>typeof k==='string'&&own(map,k)
  const compareKey=(map,a,b)=>order(map,a)-order(map,b)||String(a).localeCompare(String(b),'en')
  function assertRows(rows,total,idRequired,exact=true) {
    if(!Array.isArray(rows)||rows.length>1000||!count(total))throw new TypeError('invalid aggregate chart input')
    const ids=new Set()
    for(const row of rows) {
      if(!row||!count(row.count)||!colorSafe(row.color))throw new TypeError('invalid aggregate chart row')
      if(idRequired){if(!idSafe(row.id)||ids.has(row.id))throw new TypeError('invalid or repeated chart row ID');ids.add(row.id)}
    }
    const s=sum(rows.map(r=>r.count))
    if(!count(s)||s>total||(exact&&s!==total))throw new RangeError('chart counts do not match denominator')
  }
  function renderTopicMap(rows,total,options={}) {
    assertRows(rows,total,true)
    if(total>MAP_LIMIT)throw new RangeError('dot map exceeds 10 million marks')
    const p=prefix(options.idPrefix,'av-map')
    const columns=Math.max(1,Math.ceil(Math.sqrt(total*1.72))),pitch=4,lines=Math.max(1,Math.ceil(total/columns))
    let used=0
    const defs=rows.map(t=>'<pattern id="'+p+'-dots-'+t.id+'" width="4" height="4" patternUnits="userSpaceOnUse"><rect x=".35" y=".35" width="3.3" height="3.3" rx=".45" fill="'+t.color+'"/></pattern>').join('')
    const bands=rows.map(t=>{
      let left=t.count,d=''
      while(left>0){const r=Math.floor(used/columns),c=used%columns,n=Math.min(left,columns-c);d+='M'+(c*pitch)+' '+(r*pitch)+'h'+(n*pitch)+'v'+pitch+'h-'+(n*pitch)+'z ';used+=n;left-=n}
      return '<path data-topic="'+t.id+'" fill="url(#'+p+'-dots-'+t.id+')" d="'+d+'"/>'
    }).join('')
    return '<svg class="'+cls('av-topic-map',options.className)+'" viewBox="0 0 '+columns*pitch+' '+lines*pitch+'" role="img" aria-labelledby="'+p+'-title '+p+'-desc"><title id="'+p+'-title">'+esc(options.title??number(total)+' inputs mapped by topic')+'</title><desc id="'+p+'-desc">'+esc(options.description??'Each mark represents one recorded human input. Grouped by inferred topic, not time. The adjacent legend provides counts and shares.')+'</desc><defs>'+defs+'</defs>'+bands+'</svg>'
  }
  function renderStrip(rows,total,options={}) {
    assertRows(rows,total,false,false)
    let x=0
    const marks=rows.map(t=>{const w=total?t.count/total*1000:0;const mark='<rect x="'+x.toFixed(4)+'" y="0" width="'+w.toFixed(4)+'" height="18" fill="'+t.color+'"/>';x+=w;return mark}).join('')
    return '<svg class="'+cls('av-strip',options.className)+'" viewBox="0 0 1000 18" preserveAspectRatio="none" role="img" aria-label="'+esc(options.description??'Aggregate distribution')+'">'+marks+'</svg>'
  }
  function validateFlow(f) {
    const errors=[]
    const require=(condition,message)=>{if(!condition)errors.push(message);return condition}
    if(!require(dict(f)&&f.schema==='atif-analytics/flow-v1','unsupported or absent flow schema'))return {ok:false,errors}
    require(exactKeys(f,['schema','classifier','generated_at','inputs','sessions','coverage','privacy','intent_resolution','intervention','trajectories','snapshot_digest','semantic_digest']),'unexpected or missing snapshot fields')
    require(typeof f.classifier==='string'&&/^[a-z0-9][a-z0-9._-]{0,95}$/.test(f.classifier),'invalid classifier version')
    require(typeof f.generated_at==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(f.generated_at),'invalid generation timestamp')
    require(typeof f.snapshot_digest==='string'&&/^[0-9a-f]{64}$/.test(f.snapshot_digest),'invalid snapshot digest')
    require(typeof f.semantic_digest==='string'&&/^[0-9a-f]{64}$/.test(f.semantic_digest),'invalid companion semantic digest')
    require(count(f.inputs)&&count(f.sessions)&&f.sessions<=f.inputs,'invalid input or session denominator')
    if(require(keyedCounts(f.coverage,COVERAGE_KEYS),'invalid coverage table'))require(sum(COVERAGE_KEYS.slice(1).map(k=>f.coverage[k]))===f.coverage.discovered&&!f.coverage.pending&&!f.coverage.failed,'incomplete or inconsistent coverage')
    const k=f.privacy?.min_count
    require(exactKeys(f.privacy,['min_count'])&&Number.isSafeInteger(k)&&k>=2,'invalid privacy threshold')
    const q=f.intent_resolution
    if(require(exactKeys(q,['classified','explicit_other','abstained'])&&count(q.classified),'invalid intent resolution table')){
      if(q.explicit_other===null||q.abstained===null){
        require(q.explicit_other===null&&q.abstained===null&&q.classified<f.inputs,'invalid suppressed intent resolution')
      } else {
        require(count(q.explicit_other)&&count(q.abstained)&&q.classified+q.explicit_other+q.abstained===f.inputs,'intent resolution does not conserve inputs')
        require((q.explicit_other===0||q.explicit_other>=k)&&(q.abstained===0||q.abstained>=k),'intent resolution sub-count below privacy threshold')
      }
    }
    const a=f.intervention
    if(require(exactKeys(a,['total','observable','paths'])&&count(a.total)&&count(a.observable)&&a.observable<=a.total&&a.total<=f.inputs&&Array.isArray(a.paths)&&a.paths.length<=10000,'invalid intervention denominator or paths')){
      const keys=new Set(),strata=new Map()
      let knownVisible=0,knownHidden=0
      for(const p of a.paths){
        if(!require(exactKeys(p,['intent','capture','action','next_move','count'])&&INTERVENTION_IDS.includes(p.intent)&&allowed(CAPTURES,p.capture)&&allowed(ACTIONS,p.action)&&([...MOVE_IDS,'none'].includes(p.next_move))&&positive(p.count),'invalid intervention path'))continue
        const key=[p.intent,p.capture,p.action,p.next_move].join('/')
        require(!keys.has(key),'duplicate intervention path');keys.add(key)
        const pooled=[p.intent,p.capture,p.action,p.next_move].every(x=>x==='suppressed')
        require(pooled||!([p.intent,p.capture,p.action].includes('suppressed')),'invalid partially suppressed intervention path')
        require(p.count>=k||(pooled&&a.total<k&&a.paths.length===1),'intervention path below privacy threshold')
        if(!pooled)require((p.action==='not_observable')===(p.capture!=='full'),'invalid capture/action combination')
        const stratum=[p.intent,p.capture,p.action].join('/')
        if(!strata.has(stratum))strata.set(stratum,new Set())
        strata.get(stratum).add(p.next_move)
        if(p.capture==='full')knownVisible+=p.count
        else if(['history_only','message_only'].includes(p.capture))knownHidden+=p.count
      }
      for(const moves of strata.values())require(!moves.has('suppressed')||moves.size===1,'suppressed next-move stratum mixed with released paths')
      require(sum(a.paths.map(p=>p?.count))===a.total,'intervention paths do not conserve counts')
      require(knownVisible<=a.observable&&knownHidden<=a.total-a.observable,'observable denominator contradicts visible paths')
      const obsRes=a.observable-knownVisible,unobsRes=(a.total-a.observable)-knownHidden,tinyPool=a.total<k&&a.paths.length===1
      require((knownVisible===0||obsRes===0||obsRes>=k||tinyPool)&&(knownHidden===0||unobsRes===0||unobsRes>=k||tinyPool),'observable residual below privacy threshold')
    }
    const t=f.trajectories
    if(require(exactKeys(t,['total','max_inputs','paths'])&&count(t.total)&&t.total===f.sessions&&t.max_inputs===4&&Array.isArray(t.paths)&&t.paths.length<=10000,'invalid trajectory denominator or paths')){
      const keys=new Set()
      for(const p of t.paths){
        if(!require(exactKeys(p,['capture','moves','count'])&&allowed(CAPTURES,p.capture)&&Array.isArray(p.moves)&&p.moves.length>0&&p.moves.length<=t.max_inputs+1&&positive(p.count),'invalid trajectory path'))continue
        const key=[p.capture,...p.moves].join('/')
        require(!keys.has(key),'duplicate trajectory path');keys.add(key)
        const pooled=p.moves.length===1&&p.moves[0]==='suppressed'
        if(!pooled) {
          const terminal=p.moves.at(-1)
          require(p.capture!=='suppressed'&&TERMINAL_IDS.includes(terminal)&&p.moves.length>=2&&p.moves.slice(0,-1).every(x=>MOVE_IDS.includes(x)&&x!=='suppressed'),'trajectory path lacks terminal or includes invalid intermediate move')
          require(terminal!=='continues_beyond_prefix'||p.moves.length===t.max_inputs+1,'continued trajectory shorter than prefix')
        }
        require(p.count>=k||(pooled&&p.capture==='suppressed'&&t.total<k&&t.paths.length===1),'trajectory path below privacy threshold')
      }
      require(sum(t.paths.map(p=>p?.count))===t.total,'trajectory paths do not conserve counts')
    }
    return {ok:errors.length===0,errors:[...new Set(errors)]}
  }
  function validateProjects(p) {
    const errors=[]
    const require=(condition,message)=>{if(!condition)errors.push(message);return condition}
    if(!require(exactKeys(p,['schema','classifier','generated_at','inputs','sessions','coverage','privacy','semantic_digest','snapshot_digest','projects','unattributed_inputs'])&&['atif-analytics/projects-v1','atif-analytics/projects-v2'].includes(p.schema),'unsupported project schema'))return {ok:false,errors}
    require(typeof p.classifier==='string'&&/^[a-z0-9._-]{1,100}$/.test(p.classifier),'invalid classifier')
    require(typeof p.generated_at==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(p.generated_at),'invalid date')
    require(count(p.inputs)&&count(p.sessions)&&p.sessions<=p.inputs&&count(p.unattributed_inputs),'invalid population')
    require(exactKeys(p.coverage,COVERAGE_KEYS)&&COVERAGE_KEYS.every(k=>count(p.coverage[k]))&&p.coverage.discovered===sum(COVERAGE_KEYS.slice(1).map(k=>p.coverage[k]))&&!p.coverage.failed&&!p.coverage.pending,'incomplete coverage')
    const k=p.privacy?.min_sessions
    const support=p.schema==='atif-analytics/projects-v2'
      ? exactKeys(p.privacy,['min_sessions','partition_support'])&&p.privacy.partition_support==='distinct-sessions-v1'
      : exactKeys(p.privacy,['min_sessions'])
    if(!require(support&&count(k)&&k>=5&&Array.isArray(p.projects)&&p.projects.length<=1000,'invalid privacy threshold or project count'))return {ok:false,errors}
    const ids=new Set()
    for(const row of p.projects){
      if(!require(exactKeys(row,['id','inputs','sessions','direct_inputs','workspace_inputs','interventions','observable','verification_like'])&&typeof row.id==='string'&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(row.id)&&!ids.has(row.id),'invalid project row'))continue
      ids.add(row.id);const n=row.inputs,ns=row.sessions,d=row.direct_inputs,w=row.workspace_inputs,i=row.interventions,o=row.observable,v=row.verification_like
      require(count(n)&&count(ns)&&k<=ns&&ns<=Math.min(n,p.sessions),'project session floor')
      require((d===null&&w===null)||(count(d)&&count(w)&&d+w===n&&[d,w].every(x=>x===0||x>=k)),'attribution counts')
      require((i===null&&o===null&&v===null)||([i,o,v].every(count)&&0<=v&&v<=o&&o<=i&&i<=n&&[n-i,i-o,o-v,v].every(x=>x===0||x>=k)),'intervention counts')
    }
    require(p.projects.every(r=>dict(r)&&count(r.inputs))&&sum(p.projects.map(r=>r.inputs))+p.unattributed_inputs===p.inputs,'project totals')
    require(p.unattributed_inputs===0||p.unattributed_inputs>=k||(p.projects.length===0&&p.unattributed_inputs===p.inputs),'unattributed inputs below privacy threshold')
    require([p.snapshot_digest,p.semantic_digest].every(d=>typeof d==='string'&&/^[a-f0-9]{64}$/.test(d)),'invalid digest')
    return {ok:errors.length===0,errors}
  }
  function validateSemantic(s) {
    if(!dict(s)||(s.schema!=='atif-analytics/semantic-v2'&&s.schema!=='atif-analytics/semantic-v3'))return false
    const isV3=s.schema==='atif-analytics/semantic-v3'
    if(!exactKeys(s,isV3?SEMANTIC_V3_KEYS:SEMANTIC_KEYS))return false
    if(typeof s.classifier!=='string'||!/^[a-z0-9._-]{1,100}$/.test(s.classifier))return false
    if(typeof s.generated_at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(s.generated_at))return false
    if(!count(s.inputs)||!count(s.sessions)||s.sessions>s.inputs)return false
    if(!keyedCounts(s.topics,SEMANTIC_TOPICS)||sum(SEMANTIC_TOPICS.map(k=>s.topics[k]))!==s.inputs)return false
    if(!keyedCounts(s.resolution,RESOLUTION_KEYS)||sum(RESOLUTION_KEYS.map(k=>s.resolution[k]))!==s.inputs)return false
    if(s.topics.unknown!==s.resolution.unresolved)return false
    if(!keyedCounts(s.intents,SEMANTIC_INTENTS)||sum(SEMANTIC_INTENTS.map(k=>s.intents[k]))!==s.inputs)return false
    if(!keyedCounts(s.followthrough,FOLLOW_KEYS))return false
    if(!exactKeys(s.by_intent,SEMANTIC_INTERVENTIONS))return false
    if(!isV3){
      if(!keyedCounts(s.formal,FORMAL_KEYS)||s.formal.inputs>s.inputs||s.formal.sessions>Math.min(s.formal.inputs,s.sessions)||s.formal.history_only+s.formal.model_check_activity>s.formal.inputs)return false
      for(const k of SEMANTIC_INTERVENTIONS){
        const row=s.by_intent[k]
        if(!keyedCounts(row,FOLLOW_KEYS)||sum(ADDITIVE_FOLLOW_KEYS.map(q=>row[q]))!==s.intents[k]||row.verification_activity>row.tool_activity)return false
      }
      if(!FOLLOW_KEYS.every(q=>sum(SEMANTIC_INTERVENTIONS.map(k=>s.by_intent[k][q]))===s.followthrough[q]))return false
      if(!Array.isArray(s.sources)||s.sources.length>100)return false
      const harnesses=new Set()
      for(const r of s.sources){
        if(!exactKeys(r,['harness','inputs','sessions'])||typeof r.harness!=='string'||!r.harness.length||r.harness.length>100||harnesses.has(r.harness)||!count(r.inputs)||!count(r.sessions)||r.sessions>r.inputs)return false
        harnesses.add(r.harness)
      }
      if(sum(s.sources.map(r=>r.inputs))!==s.inputs||sum(s.sources.map(r=>r.sessions))!==s.sessions)return false
    } else {
      if(!exactKeys(s.privacy,['min_count','min_sessions','cross_artifact']))return false
      const minC=s.privacy.min_count,minS=s.privacy.min_sessions
      if(!count(minC)||minC<5||!count(minS)||minS<5||s.privacy.cross_artifact!=='joint-v1')return false
      if(s.followthrough.verification_activity>s.followthrough.tool_activity)return false
      if(sum(ADDITIVE_FOLLOW_KEYS.map(q=>s.followthrough[q]))!==sum(SEMANTIC_INTERVENTIONS.map(k=>s.intents[k])))return false
      const validCell=v=>v===null||(count(v)&&(v===0||v>=minC))
      if(!exactKeys(s.formal,FORMAL_KEYS))return false
      const fm=s.formal
      if(!count(fm.inputs)||!count(fm.sessions)||fm.inputs>s.inputs||fm.sessions>Math.min(fm.inputs,s.sessions))return false
      if(!validCell(fm.history_only)||!validCell(fm.model_check_activity))return false
      if(fm.inputs===0){if(fm.history_only!==0||fm.model_check_activity!==0)return false}
      else if((fm.inputs>0&&fm.inputs<minC)||(fm.sessions>0&&fm.sessions<minS)){
        if(fm.history_only!==null||fm.model_check_activity!==null)return false
      }
      const fDisclosed=(fm.history_only??0)+(fm.model_check_activity??0)
      if(fDisclosed>fm.inputs)return false
      const fRes=fm.inputs-fDisclosed
      if(fDisclosed>0&&fRes!==0&&fRes<minC)return false
      const activeCols=ADDITIVE_FOLLOW_KEYS.filter(q=>s.followthrough[q]>0).length
      const activeRows=SEMANTIC_INTERVENTIONS.filter(k=>s.intents[k]>0).length
      for(const k of SEMANTIC_INTERVENTIONS){
        const row=s.by_intent[k]
        if(!exactKeys(row,FOLLOW_KEYS)||!FOLLOW_KEYS.every(q=>validCell(row[q])))return false
        if(s.intents[k]===0&&!FOLLOW_KEYS.every(q=>row[q]===0))return false
        if(row.tool_activity===null){if(row.verification_activity!==null)return false}
        else if(row.tool_activity===0){if(row.verification_activity!==0)return false}
        else if(row.verification_activity!==null){
          if(row.verification_activity>row.tool_activity)return false
          const ot=row.tool_activity-row.verification_activity
          if(ot!==0&&ot<minC)return false
        }
        const nullAdd=ADDITIVE_FOLLOW_KEYS.filter(q=>row[q]===null).length
        const disclosed=sum(ADDITIVE_FOLLOW_KEYS.map(q=>row[q]??0))
        const rowRes=s.intents[k]-disclosed
        if(rowRes<0)return false
        if(nullAdd===0){if(rowRes!==0)return false}
        else {
          if(!(rowRes===0||rowRes>=minC||(disclosed===0&&s.intents[k]<minC)))return false
          if(rowRes>0&&activeCols>=2&&nullAdd<2)return false
        }
      }
      for(const q of FOLLOW_KEYS){
        const nullCol=SEMANTIC_INTERVENTIONS.filter(k=>s.by_intent[k][q]===null).length
        const disclosed=sum(SEMANTIC_INTERVENTIONS.map(k=>s.by_intent[k][q]??0))
        const colRes=s.followthrough[q]-disclosed
        if(colRes<0)return false
        if(s.followthrough[q]===0&&q!=='verification_activity'&&nullCol!==0)return false
        if(nullCol===0){if(colRes!==0)return false}
        else {
          if(!(colRes===0||colRes>=minC||(disclosed===0&&s.followthrough[q]<minC)))return false
          if(colRes>0&&activeRows>=2&&nullCol<2)return false
        }
      }
      const totalOt=s.followthrough.tool_activity-s.followthrough.verification_activity
      const nullOt=SEMANTIC_INTERVENTIONS.filter(k=>s.by_intent[k].tool_activity===null||s.by_intent[k].verification_activity===null).length
      const disclosedOt=sum(SEMANTIC_INTERVENTIONS.map(k=>s.by_intent[k].tool_activity!==null&&s.by_intent[k].verification_activity!==null?s.by_intent[k].tool_activity-s.by_intent[k].verification_activity:0))
      const otRes=totalOt-disclosedOt
      if(otRes<0)return false
      if(nullOt===0){if(otRes!==0)return false}
      else {
        if(!(otRes===0||otRes>=minC||(disclosedOt===0&&totalOt<minC)))return false
        if(otRes>0&&activeRows>=2&&nullOt<2)return false
      }
      if(!Array.isArray(s.sources)||s.sources.length>100)return false
      const harnesses=new Set()
      for(const r of s.sources){
        if(!exactKeys(r,['harness','inputs','sessions'])||!SEMANTIC_V3_HARNESSES.includes(r.harness)||harnesses.has(r.harness)||!positive(r.inputs)||!positive(r.sessions)||r.sessions>r.inputs)return false
        const wholeOther=s.sources.length===1&&r.harness==='Other'&&r.inputs===s.inputs&&r.sessions===s.sessions
        if(!((r.inputs>=minC&&r.sessions>=minS)||wholeOther))return false
        harnesses.add(r.harness)
      }
      if(sum(s.sources.map(r=>r.inputs))!==s.inputs||sum(s.sources.map(r=>r.sessions))!==s.sessions)return false
    }
    if(!keyedCounts(s.coverage,COVERAGE_KEYS)||sum(COVERAGE_KEYS.slice(1).map(k=>s.coverage[k]))!==s.coverage.discovered)return false
    return true
  }
  function projectDetailsSupported(p) {return validateProjects(p).ok&&p.schema==='atif-analytics/projects-v2'}
  async function verifyProjectDigest(p,semantic) {
    if(!validateProjects(p).ok||!validateSemantic(semantic)||!globalThis.crypto?.subtle)return false
    if(!['classifier','generated_at','inputs','sessions'].every(k=>p[k]===semantic[k])||!COVERAGE_KEYS.every(k=>p.coverage[k]===semantic.coverage[k]))return false
    const disclosed=p.projects.filter(r=>r.interventions!==null)
    if(disclosed.length){
      const k=p.privacy.min_sessions
      const semI=sum(SEMANTIC_INTERVENTIONS.map(m=>semantic.intents[m]))
      const semO=sum(['tool_activity','response_only','no_response'].map(m=>semantic.followthrough[m]))
      const semV=semantic.followthrough.verification_activity
      const resIn=p.inputs-sum(disclosed.map(r=>r.inputs))
      const resI=semI-sum(disclosed.map(r=>r.interventions))
      const resO=semO-sum(disclosed.map(r=>r.observable))
      const resV=semV-sum(disclosed.map(r=>r.verification_like))
      if(!(0<=resV&&resV<=resO&&resO<=resI&&resI<=resIn))return false
      if(![resI,resO,resV,resI-resO,resO-resV,resIn-resI].every(x=>x===0||x>=k))return false
    }
    const payload=Object.fromEntries(Object.entries(p).filter(([k])=>!['generated_at','snapshot_digest'].includes(k)))
    const companion=Object.fromEntries(Object.entries(semantic).filter(([k])=>k!=='generated_at'))
    try{return await sha256Canonical(payload)===p.snapshot_digest&&await sha256Canonical(companion)===p.semantic_digest}catch{return false}
  }
  function compareCodePoints(a,b) {
    let i=0
    while(i<a.length&&i<b.length) {
      const ca=a.codePointAt(i),cb=b.codePointAt(i)
      if(ca!==cb)return ca-cb
      i+=ca>0xffff?2:1
    }
    return a.length-b.length
  }
  function stableJSON(x) {
    if(x===undefined||(typeof x==='number'&&(!Number.isFinite(x)||Object.is(x,-0))))throw new TypeError('non-JSON value')
    if(Array.isArray(x))return '['+x.map(stableJSON).join(',')+']'
    if(dict(x))return '{'+Object.keys(x).sort(compareCodePoints).map(k=>JSON.stringify(k)+':'+stableJSON(x[k])).join(',')+'}'
    const encoded=JSON.stringify(x)
    if(encoded===undefined)throw new TypeError('non-JSON value')
    return encoded
  }
  async function sha256Canonical(payload) {
    // Python's ensure_ascii=True emits escaped UTF-16 code units in JSON, including U+007F.
    // All current closed labels and field names are ASCII, but retain the
    // same canonical escaping if accepted metadata strings evolve.
    const canonical=stableJSON(payload).replace(/[\x7f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))
    const bytes=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical))
    return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
  }
  async function verifyFlowDigest(f) {
    if(!validateFlow(f).ok||!globalThis.crypto?.subtle)return false
    const payload=Object.fromEntries(Object.entries(f).filter(([k])=>!['generated_at','snapshot_digest'].includes(k)))
    try{return await sha256Canonical(payload)===f.snapshot_digest}catch{return false}
  }
  async function verifySemanticDigest(f,semantic) {
    // This binds the flow to the exact validated semantic aggregate.
    if(!await verifyFlowDigest(f)||!validateSemantic(semantic))return false
    if(!['classifier','generated_at','inputs','sessions'].every(k=>semantic[k]===f[k])||!COVERAGE_KEYS.every(k=>f.coverage[k]===semantic.coverage[k]))return false
    const intentKeys=INTERVENTION_IDS.filter(k=>k!=='suppressed')
    const obsKeys=['tool_activity','response_only','no_response']
    const flowOther=f.intent_resolution.explicit_other===null?f.inputs-f.intent_resolution.classified:f.intent_resolution.explicit_other+f.intent_resolution.abstained
    if(sum(intentKeys.map(k=>semantic.intents[k]))!==f.intervention.total||sum(obsKeys.map(k=>semantic.followthrough[k]))!==f.intervention.observable||semantic.intents.other!==flowOther)return false
    if(semantic.schema==='atif-analytics/semantic-v3'){
      const kCount=Math.max(f.privacy.min_count,semantic.privacy.min_count)
      const kSess=Math.max(f.privacy.min_count,semantic.privacy.min_sessions)
      const flowStrata=new Map()
      let knownObs=0,knownUnobs=0
      for(const p of f.intervention.paths){
        if(p.capture!=='suppressed'){
          const key=p.intent+'/'+p.capture+'/'+p.action
          flowStrata.set(key,(flowStrata.get(key)||0)+p.count)
          if(p.capture==='full')knownObs+=p.count
          else knownUnobs+=p.count
        }
      }
      for(const [key,cnt] of flowStrata){
        const [intent,cap,act]=key.split('/')
        const row=semantic.by_intent[intent]
        let expected
        if(act==='verification_like'||act==='tool_activity'){
          if(row.tool_activity===null||row.verification_activity===null)return false
          expected=act==='verification_like'?row.verification_activity:row.tool_activity-row.verification_activity
        } else {
          const col=act==='not_observable'?cap:act
          if(row[col]===null)return false
          expected=row[col]
        }
        if(cnt!==expected)return false
      }
      let obsLeaked=0,unobsLeaked=0
      for(const intent of SEMANTIC_INTERVENTIONS){
        const row=semantic.by_intent[intent]
        if(row.tool_activity!==null&&row.verification_activity!==null){
          const ver=row.verification_activity,ot=row.tool_activity-ver
          if(ver>0&&!(flowStrata.get(intent+'/full/verification_like')>0))obsLeaked+=ver
          if(ot>0&&!(flowStrata.get(intent+'/full/tool_activity')>0))obsLeaked+=ot
        } else if(row.tool_activity!==null&&row.tool_activity>0){
          obsLeaked+=row.tool_activity
        }
        for(const [col,cap,act] of [['response_only','full','response_only'],['no_response','full','no_response'],['history_only','history_only','not_observable'],['message_only','message_only','not_observable']]){
          const val=row[col]
          if(val!==null&&val>0&&!(flowStrata.get(intent+'/'+cap+'/'+act)>0)){
            if(cap==='full')obsLeaked+=val
            else unobsLeaked+=val
          }
        }
      }
      const obsPool=f.intervention.observable-knownObs
      const unobsPool=(f.intervention.total-f.intervention.observable)-knownUnobs
      const obsRem=obsPool-obsLeaked
      const unobsRem=unobsPool-unobsLeaked
      if(obsRem<0||unobsRem<0)return false
      if((knownObs>0||obsLeaked>0)&&obsRem>0&&obsRem<kCount)return false
      if((knownUnobs>0||unobsLeaked>0)&&unobsRem>0&&unobsRem<kCount)return false
      // Per-capture-kind flow.trajectories vs semantic.sources session residuals
      const harnessCap=h=>h==='Claude History'?'history_only':h==='Antigravity'?'message_only':'full'
      const keptByCap={full:0,history_only:0,message_only:0}
      let otherSess=0
      for(const r of semantic.sources){
        if(r.harness==='Other')otherSess+=r.sessions
        else keptByCap[harnessCap(r.harness)]+=r.sessions
      }
      const flowByCap={full:0,history_only:0,message_only:0}
      let flowSup=0
      for(const p of f.trajectories.paths){
        if(p.capture==='suppressed')flowSup+=p.count
        else flowByCap[p.capture]+=p.count
      }
      let leakedFromOther=0,leakedIntoFlowSup=0
      for(const cap of ['full','history_only','message_only']){
        const fc=flowByCap[cap],kc=keptByCap[cap]
        if(fc>0){
          const diff=fc-kc
          if(Math.abs(diff)>0&&Math.abs(diff)<kSess)return false
          if(diff>0)leakedFromOther+=diff
        } else if(kc>0){
          leakedIntoFlowSup+=kc
        }
      }
      if(leakedFromOther>0){
        const otherRem=otherSess-leakedFromOther
        if(otherRem<0||(otherRem>0&&otherRem<kSess))return false
      }
      if(leakedIntoFlowSup>0){
        const supRem=flowSup-leakedIntoFlowSup
        if(supRem<0||(supRem>0&&supRem<kSess))return false
      }
    }
    const payload=Object.fromEntries(Object.entries(semantic).filter(([k])=>k!=='generated_at'))
    try{return await sha256Canonical(payload)===f.semantic_digest}catch{return false}
  }
  function assertFlow(f){const result=validateFlow(f);if(!result.ok)throw new TypeError('invalid ATIF flow: '+result.errors.join('; '))}
  const sortPaths=(paths,stages)=>paths.sort((a,b)=>{
    for(let i=0;i<stages.length;i++){
      const c=compareKey(stages[i].registry||INTENTS,a.states[i],b.states[i]);if(c)return c
    }
    return compareKey(CAPTURES,a.capture,b.capture)||a.count-b.count
  })
  function interventionModel(f) {
    assertFlow(f)
    const stages=[{id:'intent',label:'Human intervention',registry:INTENTS},{id:'action',label:'Recorded agent action',registry:ACTIONS},{id:'next_move',label:'Next human input',registry:INTENTS}]
    const paths=f.intervention.paths.map(p=>({states:[p.intent,p.action,p.next_move],capture:p.capture,count:p.count,original:[p.intent,p.action,p.next_move]}))
    return {kind:'intervention',total:f.intervention.total,observable:f.intervention.observable,stages,paths:sortPaths(paths,stages)}
  }
  function trajectoryModel(f) {
    assertFlow(f)
    const n=f.trajectories.max_inputs+1
    const stages=Array.from({length:n},(_,i)=>({id:'step-'+(i+1),label:i===n-1?'After input '+i:'Human input '+(i+1),registry:INTENTS}))
    const paths=f.trajectories.paths.map(p=>{
      const states=[...p.moves]
      // Terminal and pooled states carry forward to keep every column's mass
      // conserved. They are not additional observed turns.
      while(states.length<n)states.push(states.at(-1))
      return {states,capture:p.capture,count:p.count,original:[...p.moves]}
    })
    return {kind:'trajectory',total:f.trajectories.total,stages,paths:sortPaths(paths,stages)}
  }
  function layoutSankey(model) {
    if(!dict(model)||!count(model.total)||!Array.isArray(model.stages)||model.stages.length<2||model.stages.length>10||!Array.isArray(model.paths))throw new TypeError('invalid Sankey model')
    if(model.stages.some(s=>!dict(s)||typeof s.label!=='string'||(s.registry!==undefined&&!dict(s.registry))))throw new TypeError('invalid Sankey stages')
    const n=model.stages.length
    if(model.paths.length>10000||model.paths.some(p=>!dict(p)||!positive(p.count)||!Array.isArray(p.states)||p.states.length!==n||p.states.some(s=>!idSafe(s)))||sum(model.paths.map(p=>p.count))!==model.total)throw new TypeError('invalid Sankey paths')
    const width=Math.max(880,n*224),margin=10,nodeWidth=156,top=35,bottom=10,gap=12
    const totals=model.stages.map((s,i)=>{
      const counts=new Map()
      for(const p of model.paths)counts.set(p.states[i],(counts.get(p.states[i])||0)+p.count)
      return [...counts].sort((a,b)=>compareKey(s.registry||INTENTS,a[0],b[0]))
    })
    const massHeight=345
    const scale=model.total?massHeight/model.total:0
    // Cards reserve label space independently from proportional anchors.
    // The ribbon and its edge anchor retain exact mass; card dimensions are
    // typography/layout only, so even tiny published states remain legible.
    const LABEL_WIDTH=17, LABEL_LINE=14, LABEL_TOP=15, COUNT_LINE=15, LABEL_BOTTOM=10
    const labelHeight=lines=>LABEL_TOP+(lines.length-1)*LABEL_LINE+COUNT_LINE+LABEL_BOTTOM
    const slot=(registry,id,c)=>Math.max(c*scale,labelHeight(breakLabel(label(registry,id),LABEL_WIDTH)))
    const extents=totals.map((entries,i)=>sum(entries.map(([id,c])=>slot(model.stages[i].registry||INTENTS,id,c)))+Math.max(0,entries.length-1)*gap)
    const extent=Math.max(massHeight,...extents)
    const height=top+extent+bottom
    const stages=model.stages.map((s,i)=>{
      let y=top;const x=margin+i*((width-margin*2-nodeWidth)/(n-1))
      const nodes=totals[i].map(([id,c])=>{
        const h=c*scale,lines=breakLabel(label(s.registry||INTENTS,id),LABEL_WIDTH)
        const cardH=slot(s.registry||INTENTS,id,c),cardY=y,nodeY=cardY+(cardH-h)/2
        const labelY=cardY+(cardH-labelHeight(lines))/2+LABEL_TOP
        const node={id,label:label(s.registry||INTENTS,id),color:color(s.registry||INTENTS,id),count:c,x,y:nodeY,labelY,h,w:nodeWidth,offset:nodeY,cardY,cardH,lines,labelLine:LABEL_LINE,countLine:COUNT_LINE}
        y+=cardH+gap;return node
      })
      return {...s,x,nodes}
    })
    const stageMaps=stages.map(s=>new Map(s.nodes.map(node=>[node.id,node])))
    const ribbons=model.paths.map((p,index)=>{
      const h=p.count*scale
      const points=p.states.map((id,i)=>{
        const node=stageMaps[i].get(id),y=node.offset;node.offset+=h
        return {x:node.x,y,h,w:node.w}
      })
      const segments=points.slice(0,-1).map((a,i)=>{
        const b=points[i+1],x1=a.x+a.w,x2=b.x,curve=(x1+x2)/2
        const fmt=x=>x.toFixed(4)
        return 'M'+fmt(x1)+' '+fmt(a.y)+'C'+fmt(curve)+' '+fmt(a.y)+' '+fmt(curve)+' '+fmt(b.y)+' '+fmt(x2)+' '+fmt(b.y)+'L'+fmt(x2)+' '+fmt(b.y+h)+'C'+fmt(curve)+' '+fmt(b.y+h)+' '+fmt(curve)+' '+fmt(a.y+h)+' '+fmt(x1)+' '+fmt(a.y+h)+'Z'
      })
      return {...p,index,segments,color:color(model.stages[0].registry||INTENTS,p.states[0])}
    })
    return {width,height,stages,ribbons,total:model.total}
  }
  function breakLabel(str,n=19) {
    const lines=[];let line=''
    for(const word of str.split(' ')){if(line&&line.length+word.length+1>n){lines.push(line);line=word}else line+=(line?' ':'')+word}
    if(line)lines.push(line)
    return lines.slice(0,3)
  }
  function renderSankey(model,options={}) {
    const p=prefix(options.idPrefix,'av-sankey'),title=options.title??'Recorded aggregate paths'
    const l=layoutSankey(model)
    const desc='Each ribbon is an aggregate complete path, not an individual trajectory. Ribbon and colored edge-anchor widths represent count. Cards reserve readable label space and are not proportional. Read the full paths and counts in the adjacent table.'
    const stageHeads=l.stages.map(s=>'<text class="av-stage-label" x="'+s.x.toFixed(2)+'" y="18">'+esc(s.label)+'</text>').join('')
    const ribbons=l.ribbons.map(r=>{
      const description=r.states.map((state,i)=>label(l.stages[i].registry||INTENTS,state)).join(' → ')+' · '+label(CAPTURES,r.capture)+' · '+number(r.count)
      return '<g class="av-ribbon" data-av-ribbon="'+r.index+'" fill="'+r.color+'"><title>'+esc(description)+'</title>'+r.segments.map(d=>'<path d="'+d+'"/>').join('')+'</g>'
    }).join('')
    const nodes=l.stages.map((s,stageIndex)=>s.nodes.map(n=>{
      const f=x=>x.toFixed(4),labelX=f(n.x+12),anchorW=4
      const text='<text class="av-node-label" x="'+labelX+'" y="'+f(n.labelY)+'">'+n.lines.map((line,i)=>'<tspan x="'+labelX+'" dy="'+(i?n.labelLine:'0')+'">'+esc(line)+'</tspan>').join('')+'<tspan class="av-node-count" x="'+labelX+'" dy="'+n.countLine+'">'+number(n.count)+'</tspan></text>'
      const card='<rect class="av-node-card" x="'+f(n.x)+'" y="'+f(n.cardY)+'" width="'+f(n.w)+'" height="'+f(n.cardH)+'" rx="2" fill="'+n.color+'" fill-opacity=".12" stroke="'+n.color+'" stroke-opacity=".55" vector-effect="non-scaling-stroke"/>'
      const anchor=x=>'<rect class="av-node-anchor" x="'+f(x)+'" y="'+f(n.y)+'" width="'+anchorW+'" height="'+f(n.h)+'" fill="'+n.color+'" aria-hidden="true"/>'
      const anchors=(stageIndex>0?anchor(n.x):'')+(stageIndex<l.stages.length-1?anchor(n.x+n.w-anchorW):'')
      return '<g class="av-node"><title>'+esc(n.label+' · '+number(n.count))+'</title>'+card+anchors+text+'</g>'
    }).join('')).join('')
    return '<div class="av-scroll av-plot" tabindex="0" aria-label="'+esc(title+' — scroll horizontally if needed')+'"><svg class="av-sankey" data-av-columns="'+l.stages.length+'" viewBox="0 0 '+l.width+' '+l.height+'" role="img" aria-labelledby="'+p+'-title '+p+'-desc"><title id="'+p+'-title">'+esc(title)+'</title><desc id="'+p+'-desc">'+esc(desc)+'</desc>'+stageHeads+ribbons+nodes+'</svg></div>'
  }
  function renderPathTable(model,id,options={}) {
    const intervention=model.kind==='intervention'
    const rows=model.paths.map((path,i)=>{
      const cells=intervention?path.original.map((s,j)=>'<td role="cell" data-label="'+esc(model.stages[j].label)+'">'+esc(label(model.stages[j].registry||INTENTS,s))+'</td>').join(''):'<td role="cell" data-label="Recorded sequence">'+path.original.map(s=>esc(label(INTENTS,s))).join(' → ')+'</td>'
      return '<tr role="row"><td role="cell"><button type="button" data-av-path="'+i+'" aria-pressed="false" aria-controls="'+id+'">Highlight <span class="av-sr-only">path '+(i+1)+'</span></button></td>'+cells+'<td role="cell" data-label="Capture">'+esc(label(CAPTURES,path.capture))+'</td><td role="cell" class="av-count" data-label="Count">'+number(path.count)+'</td><td role="cell" class="av-count" data-label="Share">'+pct(path.count,model.total)+'</td></tr>'
    }).join('')
    const heads=intervention?model.stages.map(s=>'<th role="columnheader" scope="col">'+esc(s.label)+'</th>').join(''):'<th role="columnheader" scope="col">Recorded sequence</th>'
    return '<details class="av-paths"'+(options.tableOpen?' open':'')+'><summary>Full paths and counts ('+number(model.paths.length)+')</summary><div class="av-table-controls"><button type="button" data-av-reset>Show all paths</button><span class="av-status" aria-live="polite">All '+number(model.total)+' '+(intervention?'windows':'sessions')+'</span></div><div class="av-scroll"><table role="table"><caption class="av-sr-only">Aggregate paths only; no individual transcript or session identifiers</caption><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Chart</th>'+heads+'<th role="columnheader" scope="col">Capture</th><th role="columnheader" scope="col">Count</th><th role="columnheader" scope="col">Share</th></tr></thead><tbody role="rowgroup">'+rows+'</tbody></table></div></details>'
  }
  function flowPanel(model,title,description,p,level,options={}) {
    const empty=model.kind==='intervention'?'No intervention windows in this snapshot.':'No conversation sequences in this snapshot.'
    if(!model.total)return '<section class="av-panel"><h'+level+'>'+title+'</h'+level+'><p>'+empty+'</p></section>'
    return '<section class="av-panel" aria-labelledby="'+p+'-heading"><h'+level+' id="'+p+'-heading">'+title+'</h'+level+'><div class="av-panel-deck">'+description+'</div><div class="av-flow" id="'+p+'" data-av-flow>'+renderSankey(model,{idPrefix:p+'-svg',title})+'<p class="av-note">Ribbon and colored edge-anchor widths represent count; card sizes allow space for labels. Scroll the chart horizontally on smaller screens. Use the path table for exact values and keyboard-accessible highlighting. Smaller groups may be pooled as Other/suppressed.</p>'+renderPathTable(model,p,options)+'</div></section>'
  }
  function renderFlow(f,options={}) {
    const p=prefix(options.idPrefix,'av-flow')
    const level=options.headingLevel??2
    if(![2,3,4,5,6].includes(level))throw new TypeError('invalid heading level')
    if(!validateFlow(f).ok)return '<section class="av-panel av-unavailable"><h'+level+'>Conversation flow</h'+level+'><p>Aggregate flow is currently unavailable. No inferred paths are shown.</p></section>'
    const I=interventionModel(f),T=trajectoryModel(f)
    const resolution=!f.intent_resolution?'':(f.intent_resolution.explicit_other===null||f.intent_resolution.abstained===null
      ?'<p class="av-note">Intent resolution: '+number(f.intent_resolution.classified)+' classified, '+number(f.inputs-f.intent_resolution.classified)+' other or abstained (split withheld for privacy), of '+number(f.inputs)+' recorded inputs.</p>'
      :'<p class="av-note">Intent resolution: '+number(f.intent_resolution.classified)+' classified, '+number(f.intent_resolution.explicit_other)+' explicitly other, '+number(f.intent_resolution.abstained)+' abstained or uncertain, of '+number(f.inputs)+' recorded inputs.</p>')
    const intro='<p class="av-note"><strong>'+number(I.observable)+' of '+number(I.total)+' intervention windows ('+pct(I.observable,I.total)+')</strong> have tool visibility. History- and message-only records cannot establish tool activity. A verification-like call is evidence of an invocation, not success; these paths describe observed behavior, not causal contribution.</p>'+resolution
    const traj='One path per recorded session across its first '+number(f.trajectories.max_inputs)+' human inputs, plus a terminal state. End of capture and suppressed states carry forward solely to preserve counts across columns. Continued prefixes are not complete trajectories or outcomes.'
    return '<div class="av-atlas">'+flowPanel(I,'Intervention → recorded action → next input',intro,p+'-interventions',level,options)+flowPanel(T,'How conversations unfold','<p class="av-note">'+traj+'</p>',p+'-trajectories',level,options)+'</div>'
  }
  function bind(root) {
    if(!root||typeof root.querySelectorAll!=='function')throw new TypeError('expected a DOM root')
    root.querySelectorAll('[data-av-flow]').forEach(panel=>{
      if(panel.dataset.avBound==='1')return
      panel.dataset.avBound='1'
      panel.addEventListener('click',event=>{
        const target=event.target&&typeof event.target.closest==='function'?event.target:event.target?.parentElement
        const button=target&&typeof target.closest==='function'?target.closest('button[data-av-path],button[data-av-reset]'):null
        if(!button||!panel.contains(button))return
        const index=button.hasAttribute('data-av-reset')?null:button.dataset.avPath
        const active=index!==null&&button.getAttribute('aria-pressed')!=='true'?index:null
        panel.classList.toggle('av-has-focus',active!==null)
        panel.querySelectorAll('[data-av-ribbon]').forEach(el=>el.classList.toggle('av-active',el.dataset.avRibbon===active))
        panel.querySelectorAll('button[data-av-path]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.avPath===active)))
        const status=panel.querySelector('.av-status')
        if(status){
          if(active===null)status.textContent='All paths shown'
          else {
            const row=button.closest('tr')
            const cells=row?[...row.querySelectorAll('td[data-label]')].map(td=>{
              const k=(td.getAttribute('data-label')||'').trim(),v=(td.textContent||'').trim()
              return k&&v?k+': '+v:v
            }).filter(Boolean).join(', '):''
            status.textContent='Highlighted path '+(Number(active)+1)+(cells?': '+cells:'')
          }
        }
      })
    })
  }
  if(typeof document!=='undefined'){
    const ready=()=>bind(document)
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});else ready()
  }
  return Object.freeze({version:VERSION,validateFlow,validateSemantic,verifyFlowDigest,verifySemanticDigest,validateProjects,projectDetailsSupported,verifyProjectDigest,stableJSON,renderTopicMap,renderStrip,interventionModel,trajectoryModel,layoutSankey,renderSankey,renderFlow,bind})
})()
if(typeof module==='object'&&module.exports)module.exports=ATIFVisuals
