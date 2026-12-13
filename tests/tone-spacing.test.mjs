import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
function simulate(code){
 const page=new JSDOM(readFileSync('tone.html','utf8'),{url:'https://guard.test/',runScripts:'dangerously',beforeParse(w){
  w.requestAnimationFrame=()=>1;w.cancelAnimationFrame=()=>{};w.setTimeout=()=>0;
 }});
 try{return page.window.eval(`audioOn=false;drawActors=()=>{};updateHUD=()=>{};showBanner=()=>{};build=()=>{};end=win=>{state.result=win?'win':'lost'}; `+code)}
 finally{page.window.close()}
}
test('Every stage can spawn its full roster and transition after the last defeat',()=>{
 for(let stage=1;stage<=7;stage++){
 const count=simulate(`
 state=fresh();let s=state;s.wave=${stage};s.running=true;s.waveSize=levels[s.wave-1].count;spawn();
 let count=0;
 for(let i=0;i<16000&&s.wave===${stage}&&!s.result;i++){
  if(s.enemies.length){count++;place(0,s.enemies[0].card[2]);s.enemies=[]}
  tick(.05)
 }
 count`);
 assert.equal(count,[6,15,28,45,66,91,30][stage-1]);
 }
});
test('No automatic timeout, wait for correct feedback and only consume one placement',()=>{
 assert.equal(simulate(`
 state=fresh();Object.assign(state,{wave:1,waveSize:3,running:true});
 let done;say=(q,cb)=>{done=cb};spawn();done();
 for(let i=0;i<2000;i++)tick(.05);
 if(state.spawned!==1||state.lives!==10)throw Error('unanswered timeout');
 place(0,state.enemies[0].card[2]);place(1,1);tick(.05);
 if(state.spawned!==1)throw Error('feedback interrupted');
 done();tick(.05);tick(.05);state.spawned`),2);
});
test('Early wrong answer waits for speech, feedback and entrance clearance',()=>{
 assert.equal(simulate(`
 state=fresh();Object.assign(state,{wave:1,waveSize:3,running:true});
 let done;say=(q,cb)=>{done=cb};spawn();place(0,state.enemies[0].card[2]%5+1);
 if(state.spawnDue!=null)throw Error('early answer');
 done();done();tick(.05);if(state.spawned!==1)throw Error('crowded');
 state.enemies[0].progress=.9;tick(.05);state.spawned`),2);
});
