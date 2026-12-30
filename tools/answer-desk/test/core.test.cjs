'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),c=require('../core.cjs');
const p=c.paper({title:'测试',source:'test',questions:[{id:'A',title:'1',prompt:'题一'},{id:'B',title:'2',prompt:'题二'}]});
test('validates paper and unique identifiers',()=>{assert.equal(p.questions.length,2);assert.throws(()=>c.paper({title:'x',questions:[{id:'../x',title:'a',prompt:'b'}]}));assert.throws(()=>c.paper({title:'x',questions:[p.questions[0],p.questions[0]]}));});
test('does not include solution keys in normalized paper',()=>{const x=c.paper({title:'x',questions:[{id:'A',title:'x',prompt:'x',solution:'secret'}]});assert.equal(x.questions[0].solution,undefined);});
test('optimistic draft revisions and blank submission',()=>{const s=c.createState(p);assert.equal(c.draft(s,p,'A','证明',0),1);assert.throws(()=>c.draft(s,p,'A','race',0));assert.throws(()=>c.submit(s,p));c.submit(s,p,true);assert.equal(s.status,'submitted');assert.throws(()=>c.draft(s,p,'B','x',0));});
test('attachment alone counts as answer',()=>{const s=c.createState(p);s.answers.A.attachments.push({name:'x'});c.draft(s,p,'B','done',0);assert.equal(c.submit(s,p).status,'submitted');});
test('tokens and image magic',()=>{const t=c.token();assert.ok(c.equalsToken(t,t));assert.ok(!c.equalsToken('坏'.repeat(64),t));assert.ok(!c.equalsToken('x',t));assert.equal(c.imageType(Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0])).ext,'png');assert.equal(c.imageType(Buffer.from('<svg></svg>')),null);});
