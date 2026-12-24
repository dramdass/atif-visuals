const fs=require('node:fs')
const path=require('node:path')
const V=require('../atif-visuals.js')
const flow=require('./synthetic-flow.json')
const rows=[{id:'inference',count:42,color:'#a94a27'},{id:'agents',count:35,color:'#365a57'},{id:'unknown',count:23,color:'#bdb7ac'}]
const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ATIF Visuals · Synthetic example</title><link rel="stylesheet" href="../atif-visuals.css"><style>body{font:1rem/1.55 system-ui,sans-serif;margin:0;background:#f7f6f2;color:#201e1a}main{width:min(100% - 2rem,72rem);margin:2rem auto}figure{margin:1rem 0;max-width:38rem}h1{font-size:clamp(1.55rem,4vw,2.8rem);line-height:1.2}figcaption{font-size:.85rem}</style><main><h1>ATIF Visuals</h1><p>Entirely synthetic aggregate fixture. No personal data, prompts, session IDs or raw traces.</p><figure>'+V.renderTopicMap(rows,100,{idPrefix:'demo-topics'})+'<figcaption>Inference 42 · Agents 35 · Unknown 23.</figcaption>'+V.renderStrip(rows,100,{description:'Synthetic topic distribution'})+'</figure>'+V.renderFlow(flow,{idPrefix:'demo',tableOpen:true})+'</main><script src="../atif-visuals.js" defer></script></html>'
fs.writeFileSync(path.join(__dirname,'demo.html'),html)
console.log('Wrote examples/demo.html with synthetic fixture')
