/* Optional real-browser smoke test. Use a caller-installed Playwright package. */
const assert=require('node:assert/strict')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright')
const url=pathToFileURL(path.join(__dirname,'../examples/demo.html')).href
;(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})})
 try{
   for(const width of [320,390,768,1440]){
     const page=await browser.newPage({viewport:{width,height:900}})
     const errors=[]
     page.on('pageerror',error=>errors.push(error.message))
     await page.goto(url)
     assert.equal(await page.locator('.av-sankey').count(),2)
     assert.equal(await page.locator('.av-paths table').count(),2)
     assert.equal(await page.locator('.av-ribbon').count(),9)
     assert.equal(await page.locator('.av-flow[data-av-bound="1"]').count(),2)
     const dims=await page.evaluate(()=>({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}))
     assert.ok(dims.scroll<=dims.client+1,JSON.stringify({width,dims}))
     const intersectingLabels=await page.locator('.av-node').evaluateAll(nodes=>nodes.flatMap(n=>{
       const card=n.querySelector('.av-node-card').getBBox(), label=n.querySelector('.av-node-label').getBBox()
       const inside=label.x>=card.x+5&&label.x+label.width<=card.x+card.width-5&&label.y>=card.y+1&&label.y+label.height<=card.y+card.height-1
       const overlap=[...n.querySelectorAll('.av-node-anchor')].some(a=>{const b=a.getBBox();return label.x<b.x+b.width&&label.x+label.width>b.x&&label.y<b.y+b.height&&label.y+label.height>b.y})
       return inside&&!overlap?[]:[n.querySelector('title').textContent]
     }))
     assert.deepEqual(intersectingLabels,[],'node cards and proportional edge anchors must not intersect labels')
     const first=page.locator('.av-flow').first()
     const highlight=first.locator('button[data-av-path]').first()
     await highlight.focus()
     await highlight.press('Enter')
     assert.equal(await highlight.getAttribute('aria-pressed'),'true')
     assert.equal(await first.locator('.av-ribbon.av-active').count(),1)
     await first.getByRole('button',{name:'Show all paths'}).click()
     assert.equal(await highlight.getAttribute('aria-pressed'),'false')
     assert.equal(await first.locator('.av-ribbon.av-active').count(),0)
     assert.deepEqual(errors,[])
     if(process.env.SCREENSHOT_DIR&&[390,1440].includes(width))await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'atif-visuals-'+width+'.png'),fullPage:true})
     console.log('PASS viewport '+width+', exact tables, keyboard selection/reset, no page overflow/errors')
     await page.close()
   }
   const page=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}})
   await page.goto(url)
   assert.equal(await page.locator('.av-paths table').count(),2)
   assert.equal(await page.locator('.av-sankey').count(),2)
   console.log('PASS JavaScript disabled: rendered SVG and exact path tables')
   await page.close()
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
