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
  if(s.enemies.length){count++;s.enemies=[]}
  tick(.05)
 }
 count`);
 assert.equal(count,[6,15,28,45,66,91,30][stage-1]);
 }
});
test('Prompt, feedback and crowded entrance delay the next spawn without a tower trigger',()=>{
 assert.equal(simulate(`
 state=fresh();Object.assign(state,{wave:1,waveSize:3,running:true});
 let done;say=(q,cb)=>{done=cb};spawn();tick(.05);
 if(state.spawnDue!=null)throw Error('counted during speech');
 done();if(state.spawnDue!==4.25)throw Error('thinking time');
 state.fireClock=5;tick(.01);if(state.spawned!==1)throw Error('crowding');
 state.enemies[0].progress=.2;state.feedback=1;state.feedbackLimit=10;
 tick(.01);if(state.spawned!==1)throw Error('interrupted');
 state.feedback=null;tick(.01);state.spawned`),2);
});
test('Matching a missed enemy enables tower fire without awarding castle help',()=>{
 assert.equal(simulate(`
 state=fresh();Object.assign(state,{wave:1,waveSize:3,running:true});spawn();
 const old=state.enemies[0];old.progress=.4;state.fireClock=5;tick(.01);
 if(old.towerActionDone)throw Error('attack before placement');
 changeTowerTone(999,1);
 place(0,old.card[2]);
 old.towerActionDone&&!old.castleAttackReady&&!old.castleAttackUsed`),true);
});
