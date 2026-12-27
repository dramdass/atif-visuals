/* ATIF Visuals synthetic replay component — Apache-2.0. Never render private logs publicly. */
;(function(root,factory){
  const api=factory()
  if(typeof module==='object'&&module.exports)module.exports=api
  else {
    root.ATIFReplay=api
    if(root.document){
      const ready=()=>api.bindReplay(root.document)
      if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',ready,{once:true})
      else ready()
    }
  }
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict'
  const LABELS={'human':'Human input','agent':'Recorded agent response','tool-call':'Recorded tool call','tool-result':'Recorded tool result'}
  const ACTIONS={'verification_like':'Verification-like call recorded','tool_activity':'Other tool activity recorded','response_only':'Response recorded, no tool activity','no_response':'No response recorded','not_observable':'Not observable'}
  const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x))
  const str=x=>typeof x==='string'&&x.length<=4000
  const step=x=>Number.isSafeInteger(x)&&x>0
  const enc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  function validRun(run,kind){
    if(!keys(run,['capture','events','windows'])||run.capture!==kind||!Array.isArray(run.events)||!Array.isArray(run.windows)||run.events.length<1||run.events.length>100)return false
    if(!run.events.every((e,i)=>keys(e,['kind','step','text'])&&Object.hasOwn(LABELS,e.kind)&&step(e.step)&&str(e.text)&&(!i||e.step>=run.events[i-1].step)&&(kind==='full'||e.kind==='human')))return false
    const human=run.events.filter(e=>e.kind==='human').map(e=>e.step)
    if(new Set(human).size!==human.length||run.windows.length!==human.length)return false
    return run.windows.every((w,i)=>keys(w,['step','action'])&&w.step===human[i]&&Object.hasOwn(ACTIONS,w.action)&&(kind==='full'?w.action!=='not_observable':w.action==='not_observable'))
  }
  function validResult(r){
    return keys(r,['case','input','expected','actual','passed'])&&['case','input','expected','actual'].every(k=>str(r[k]))&&typeof r.passed==='boolean'&&r.passed===(r.expected===r.actual)
  }
  function validateReplay(f){
    const valid=!!(keys(f,['schema','synthetic','task','candidate','full','history','visible','independent'])&&f.schema==='atif-visuals/synthetic-replay-v1'&&f.synthetic===true&&str(f.task)&&str(f.candidate)&&validRun(f.full,'full')&&validRun(f.history,'history_only')&&validResult(f.visible)&&validResult(f.independent))
    if(!valid)return false
    // A history projection renumbers steps but preserves every human input in order.
    const human=f.full.events.filter(e=>e.kind==='human')
    return human.length===f.history.events.length&&human.every((e,i)=>e.text===f.history.events[i].text)
  }
  function result(r){
    return '<article class="ar-result"><h4>'+enc(r.case)+'</h4><p class="ar-verdict">'+(r.passed?'Pass':'Fail')+'</p><dl><dt>Input</dt><dd><code>'+enc(JSON.stringify(r.input))+'</code></dd><dt>Expected</dt><dd><code>'+enc(JSON.stringify(r.expected))+'</code></dd><dt>Actual</dt><dd><code>'+enc(JSON.stringify(r.actual))+'</code></dd></dl></article>'
  }
  function pane(run,key,f,id){
    const events=run.events.map((e,i)=>'<li data-ar-event="'+i+'"><div class="ar-event-heading"><strong>'+enc(LABELS[e.kind])+'</strong><span>ATIF step '+e.step+'</span></div><p>'+enc(e.text)+'</p></li>').join('')
    const summary='<section class="ar-summary" data-ar-summary><h4>Response window classification</h4><p>Every human input is assigned one observable action using ATIF-evals.</p><ul>'+run.windows.map(w=>'<li>Human step '+w.step+': <strong>'+enc(ACTIONS[w.action])+'</strong></li>').join('')+'</ul></section>'
    const verdict=key==='full'?'<section data-ar-verifier class="ar-verifier"><h4>Independent verification (outside trajectory)</h4><p>Both deterministic checks were executed on this synthetic candidate. The recorded call and the agent’s claim are not the independent verdict.</p><p>Candidate <code>'+enc(f.candidate)+'</code></p><div class="ar-results">'+result(f.visible)+result(f.independent)+'</div></section>':'<section class="ar-verifier"><h4>No outcome in this capture</h4><p>Tool activity, candidate output and verifier evidence are not supplied by a human-input-only history projection. The missing evidence does not prove failure or success.</p></section>'
    return '<section class="ar-pane" data-ar-pane="'+key+'" id="'+id+'-'+key+'" aria-labelledby="'+id+'-'+key+'-title"><h3 id="'+id+'-'+key+'-title">'+(key==='full'?'Full recorded capture':'Human-input-only history')+'</h3><ol class="ar-events">'+events+'</ol>'+summary+verdict+'</section>'
  }
  function renderReplay(f,{idPrefix='atif-replay'}={}){
    if(!validateReplay(f)||typeof idPrefix!=='string'||idPrefix.length>128||!/^[-A-Za-z0-9_]+$/.test(idPrefix))throw new TypeError('invalid synthetic replay fixture')
    const id=idPrefix
    return '<section class="ar-replay" data-ar-replay aria-labelledby="'+id+'-title"><h2 id="'+id+'-title">Synthetic ATIF trajectory replay</h2><p class="ar-task"><strong>Task:</strong> '+enc(f.task)+'</p><p>Compare the same interaction represented in a full capture and a human-input-only projection. This is a synthetic example, not a performance result.</p><div class="ar-choices" data-ar-controls hidden role="group" aria-label="Capture mode"><button type="button" data-ar-mode="full" aria-controls="'+id+'-full" aria-pressed="true">Full capture</button><button type="button" data-ar-mode="history" aria-controls="'+id+'-history" aria-pressed="false">History only</button></div><div class="ar-navigation" data-ar-controls hidden role="group" aria-label="Replay navigation"><button type="button" data-ar-prev>Previous</button><button type="button" data-ar-next>Next</button><button type="button" data-ar-reset>Reset</button><span data-ar-status role="status" aria-live="polite" tabindex="-1"></span></div>'+pane(f.full,'full',f,id)+pane(f.history,'history',f,id)+'<div data-ar-controls hidden><button type="button" data-ar-reveal>Reveal independent verifier</button></div><p class="ar-note">Replay windows describe recorded activity; they do not establish task completion or causation. No raw user logs are included.</p></section>'
  }
  function bindReplay(root){
    if(!root||typeof root.querySelectorAll!=='function')throw new TypeError('expected a DOM root')
    const replays=[...(typeof root.matches==='function'&&root.matches('[data-ar-replay]')?[root]:[]),...root.querySelectorAll('[data-ar-replay]')]
    for(const el of replays){
      if(el.dataset.arBound==='1')continue
      el.dataset.arBound='1'
      const q=s=>el.querySelector(s),all=s=>[...el.querySelectorAll(s)]
      const panes=all('[data-ar-pane]'),buttons=all('[data-ar-mode]')
      let mode='full',index=0,revealed=false
      function draw(){
        const active=panes.find(p=>p.dataset.arPane===mode)
        const ev=[...active.querySelectorAll('[data-ar-event]')]
        const finished=index===ev.length-1
        for(const p of panes)p.hidden=p!==active
        for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.arMode===mode))
        ev.forEach((e,i)=>{e.hidden=i>index;if(i===index)e.setAttribute('aria-current','step');else e.removeAttribute('aria-current')})
        active.querySelector('[data-ar-summary]').hidden=!finished
        const verifier=active.querySelector('[data-ar-verifier]')
        if(verifier)verifier.hidden=!finished||!revealed
        q('[data-ar-prev]').disabled=index===0
        q('[data-ar-next]').disabled=finished
        const reveal=q('[data-ar-reveal]')
        reveal.hidden=mode!=='full';reveal.disabled=!finished||revealed
        q('[data-ar-status]').textContent='Recorded event '+(index+1)+' of '+ev.length+(finished?' · End of capture':'')+(revealed?' · Independent verifier revealed':'')
      }
      all('[data-ar-controls]').forEach(c=>{c.hidden=false})
      for(const b of buttons)b.addEventListener('click',()=>{mode=b.dataset.arMode;index=0;revealed=false;draw()})
      q('[data-ar-prev]').addEventListener('click',()=>{index=Math.max(0,index-1);revealed=false;draw()})
      q('[data-ar-next]').addEventListener('click',()=>{const count=panes.find(p=>p.dataset.arPane===mode).querySelectorAll('[data-ar-event]').length;index=Math.min(count-1,index+1);draw()})
      q('[data-ar-reset]').addEventListener('click',()=>{index=0;revealed=false;draw()})
      q('[data-ar-reveal]').addEventListener('click',()=>{revealed=true;draw();q('[data-ar-status]').focus?.()})
      draw()
    }
  }
  return Object.freeze({validateReplay,renderReplay,bindReplay})
})
