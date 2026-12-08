import assert from 'node:assert/strict';
import test from 'node:test';
import { CARDS, CHARACTERS, ITEMS, TILES, computerAction, itemAvailability, loadGame, makeGame, makePracticeQuestion, reduceGame, scoreGame } from '../src/dream-city/model.ts';

const rng = (seed) => () => {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const fixed = 0.02;
const use = (state, item, value) => reduceGame(state, {type:'useItem',item,value}, () => fixed);
const act = (state, action) => reduceGame(state, action, () => fixed);
const answer = (state) => act(state, {type:'answer',answer:state.question.answer});
const validateQuestion = (q) => {
  assert.ok(q && q.prompt.length>10);
  assert.equal(q.choices.length,4);
  assert.equal(new Set(q.choices).size,4);
  assert.ok(q.choices.includes(q.answer));
  assert.ok([...q.numbers,...q.choices].every(value=>value>=0&&value<=100&&value%10===0));
  let total=q.numbers[0];
  for(const value of q.numbers.slice(1)){
    total=q.kind==='addition'?total+value:total-value;
    assert.ok(total>=0&&total<=100);
  }
  assert.equal(total,q.answer);
};
function finishMoving(state) {
  for(let i=0;state.phase==='moving'&&i<41;i++)state=act(state,{type:'move'});
  assert.notEqual(state.phase,'moving');
  return state;
}
function landOn(tile, state=makeGame()) {
  const player=state.players[state.turn];
  player.position=(tile+39)%40;
  player.inventory.fixedDie=1;
  return finishMoving(use(state,'fixedDie',1));
}

test('40 ordered tiles, eight characters, 30+ cards and all ten items',()=>{
  assert.deepEqual(TILES.map(t=>t.id),Array.from({length:40},(_,i)=>i));
  assert.equal(TILES[0].name,'夢想城市起點');
  assert.equal(TILES[39].name,'彩虹城堡');
  assert.equal(CHARACTERS.length,8);
  assert.ok(CARDS.length>=30);
  assert.equal(new Set(CARDS.map(c=>c.title)).size,CARDS.length);
  assert.equal(Object.keys(ITEMS).length,10);
  for(const tile of TILES){
    const state=landOn(tile.id);
    assert.equal(state.phase,'question',tile.name);
    validateQuestion(state.question);
  }
});

test('random practice questions stay inside 100 with valid arithmetic and four unique choices',()=>{
  const random=rng(6543);
  for(const kind of ['addition','subtraction','change']) {
    for(const advanced of [false,true]) {
      for(let i=0;i<1000;i++)validateQuestion(makePracticeQuestion(kind,advanced,random));
    }
  }
});

test('buy, upgrade and rent require correct answers, cannot double-charge and survive a reload',()=>{
  let state=landOn(1);
  assert.equal(state.players[0].cash,100);
  const tooEarly=act(state,{type:'choose',id:'buy'});
  assert.equal(tooEarly,state);
  const wrong=act(state,{type:'answer',answer:state.question.choices.find(value=>value!==state.question.answer)});
  assert.equal(wrong.players[0].cash,100);
  assert.equal(wrong.players[0].stats.wrong,1);
  assert.equal(wrong.players[0].stats.mistakes.length,1);
  state=answer(wrong);
  assert.equal(state.phase,'choice');
  state=act(state,{type:'choose',id:'buy'});
  assert.equal(state.players[0].cash,80);
  assert.equal(act(state,{type:'choose',id:'buy'}),state);
  assert.deepEqual(state.properties[1],{owner:0,level:1});
  state=act(state,{type:'next'});
  state=landOn(1,state);
  assert.equal(state.players[1].cash,100);
  state=answer(loadGame(JSON.stringify(state)));
  assert.equal(state.players[1].cash,90);
  assert.equal(state.players[0].cash,90);
  assert.equal(act(state,{type:'answer',answer:state.question.answer}),state);
  state=act(state,{type:'next'});
  state=landOn(1,state);
  state=answer(state);
  state=act(state,{type:'choose',id:'upgrade'});
  assert.deepEqual(state.properties[1],{owner:0,level:2});
  assert.equal(state.players[0].cash,70);
  assert.equal(scoreGame(state).find(score=>score.index===0).propertyValue,40);
});

test('bank rescue covers insufficent rent without premature elimination',()=>{
  const base=makeGame();
  base.players[0].cash=10;
  base.properties[1]={owner:1,level:4};
  let state=landOn(1,base);
  state=answer(state);
  assert.equal(state.event.title,'銀行救援');
  validateQuestion(state.question);
  assert.equal(state.players[0].cash,10);
  state=answer(state);
  assert.equal(state.players[0].cash,20);
  assert.equal(state.players[1].cash,140);
  assert.equal(state.phase,'summary');
});

test('all inventory items activate only once per turn and preserve whole tens',()=>{
  for(const item of Object.keys(ITEMS)) {
    let state=makeGame();
    state.players[0].inventory[item]=1;
    const available=itemAvailability(state,item);
    assert.ok(available.available);
    if(available.values)assert.equal(use(state,item,-1),state);
    state=use(state,item,available.values?.[0]);
    assert.equal(state.players[0].inventory[item],0,item);
    assert.equal(itemAvailability(state,item).available,false,item);
    if(state.phase==='moving')state=finishMoving(state);
    if(state.phase==='question')validateQuestion(state.question);
  }
});

test('2–4 CPU players run to the turn limit on many seeded boards with valid questions',()=>{
  for(const total of [2,3,4])for(let seed=1;seed<=8;seed++){
    let state=makeGame({rounds:10,advanced:seed%2===0,players:Array.from({length:total},(_,i)=>({
      name:`電腦 ${i+1}`,character:i,controller:['easy','normal','hard'][i%3]
    }))});
    const random=rng(seed);
    let steps=0;
    while(state.phase!=='finished'&&steps++<2000){
      if(state.phase==='question')validateQuestion(state.question);
      const action=computerAction(state,random);
      assert.ok(action,`seed ${seed}: ${state.phase}`);
      const next=reduceGame(state,action,random);
      assert.notEqual(next,state,`seed ${seed} stalled: ${state.phase}`);
      state=next;
      assert.ok(state.players.every(p=>p.cash>=0&&p.cash%10===0));
    }
    assert.equal(state.phase,'finished',`seed ${seed}, ${total} players`);
    assert.equal(state.round,10);
    assert.ok(scoreGame(state).some(score=>score.player.stats.badges.includes('大富翁冠軍')));
    assert.ok(scoreGame(state).some(score=>score.player.stats.badges.includes('數學冠軍')));
  }
});
