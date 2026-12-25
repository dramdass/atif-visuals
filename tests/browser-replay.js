// No browser automation driver or network dependency: use local Chrome CDP.
const {spawn}=require('node:child_process')
const fs=require('node:fs/promises')
const os=require('node:os')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
async function main(){
 const bin=process.env.CHROME_BIN||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'google-chrome')
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'atif-replay-browser-'))
 const args=['--headless=new','--disable-background-networking','--disable-gpu','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank']
 if(process.env.CI)args.push('--no-sandbox','--disable-dev-shm-usage')
 const browser=spawn(bin,args,{stdio:['ignore','ignore','pipe']})
 let diagnostic='',launchError
 browser.stderr.on('data',chunk=>{diagnostic=(diagnostic+chunk).slice(-4000)})
 browser.on('error',err=>{launchError=err})
 let ws
 try{
  let port
  for(let i=0;i<400;i++){if(launchError||browser.exitCode!==null)break;try{port=(await fs.readFile(path.join(dir,'DevToolsActivePort'),'utf8')).split('\n')[0];if(port)break}catch{}await new Promise(r=>setTimeout(r,50))}
  assert.ok(port,'Chrome did not start: '+(launchError||diagnostic||browser.exitCode))
  const targets=await(await fetch('http://127.0.0.1:'+port+'/json')).json()
  ws=new WebSocket(targets[0].webSocketDebuggerUrl)
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true})})
  let seq=0;const pending=new Map()
  ws.addEventListener('message',ev=>{const data=JSON.parse(ev.data);const p=pending.get(data.id);if(p){pending.delete(data.id);data.error?p.reject(Error(JSON.stringify(data.error))):p.resolve(data.result)}})
  function cmd(method,params={}){return new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))})}
  async function read(expression){const r=await cmd('Runtime.evaluate',{expression,returnByValue:true});if(r.exceptionDetails)throw Error('Runtime evaluation failed');return r.result.value}
  await cmd('Page.enable')
  await cmd('Page.navigate',{url:pathToFileURL(path.resolve(__dirname,'../examples/replay/demo.html')).href})
  for(let i=0;i<100&&!await read('!!document.querySelector("[data-ar-bound]")');i++)await new Promise(r=>setTimeout(r,50))
  assert.equal(await read('document.querySelector("[data-ar-replay]").dataset.arBound'),'1')
  const state=()=>read(`({mode:document.querySelector('[data-ar-pane]:not([hidden])').dataset.arPane,active:document.querySelector('[aria-current="step"]').hidden,visible:[...document.querySelectorAll('[data-ar-pane]:not([hidden]) [data-ar-event]')].filter(e=>!e.hidden).length,summary:document.querySelector('[data-ar-pane]:not([hidden]) [data-ar-summary]').hidden,reveal:document.querySelector('[data-ar-reveal]').disabled,verdict:document.querySelector('[data-ar-verifier]').hidden,status:document.querySelector('[data-ar-status]').textContent})`)
  for(const width of [320,768,1440]){
   await cmd('Emulation.setDeviceMetricsOverride',{width,height:920,deviceScaleFactor:1,mobile:false})
   assert.ok(await read('document.documentElement.scrollWidth<=innerWidth'),'overflow at '+width)
   await read('document.querySelector("[data-ar-mode=full]").click()')
   assert.equal((await state()).visible,1)
   // Native keyboard activation of the focused Next button.
   await read('document.querySelector("[data-ar-next]").focus()');assert.equal(await read('document.activeElement.hasAttribute("data-ar-next")'),true)
   await cmd('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space',windowsVirtualKeyCode:32})
   await cmd('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32})
   assert.equal((await state()).visible,2)
   await read('for(let i=0;i<8;i++)document.querySelector("[data-ar-next]").click()')
   let s=await state();assert.equal(s.visible,7);assert.equal(s.summary,false);assert.equal(s.reveal,false);assert.equal(s.verdict,true)
   await read('document.querySelector("[data-ar-reveal]").click()')
   s=await state();assert.equal(s.verdict,false);assert.match(s.status,/verifier revealed/)
   assert.ok(await read('document.documentElement.scrollWidth<=innerWidth'),'verifier overflow at '+width)
   await read('document.querySelector("[data-ar-mode=history]").click();document.querySelector("[data-ar-next]").click()')
   s=await state();assert.equal(s.mode,'history');assert.equal(s.visible,2);assert.equal(s.summary,false)
   assert.equal(await read('document.querySelector("[data-ar-reveal]").hidden'),true)
   await read('document.querySelector("[data-ar-reset]").click()')
   assert.equal((await state()).visible,1)
   console.log('Replay browser verified at '+width+'px')
  }
 }finally{ws?.close();browser.kill();await new Promise(r=>setTimeout(r,250));await fs.rm(dir,{recursive:true,force:true})}
}
main().catch(err=>{console.error(err);process.exitCode=1})
