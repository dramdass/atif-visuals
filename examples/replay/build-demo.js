const fs=require('node:fs')
const path=require('node:path')
const {renderReplay}=require('../../atif-replay.js')
const fixture=require('./fixture.json')
const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ATIF · Synthetic trajectory replay</title><link rel="stylesheet" href="../../atif-replay.css"><style>body{font:1rem/1.55 system-ui,sans-serif;margin:0;background:#f7f6f2;color:#201e1a}main{width:min(100% - 2rem,55rem);margin:2rem auto}</style><main>'+renderReplay(fixture,{idPrefix:'demo-replay'})+'</main><script src="../../atif-replay.js" defer></script></html>\n'
fs.writeFileSync(path.join(__dirname,'demo.html'),html)
console.log('Wrote examples/replay/demo.html')
