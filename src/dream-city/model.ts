import {BUILDINGS,CARDS,CHARACTERS,DISTRICTS,ITEM_IDS,ITEMS,START_BONUS,TILES} from './city-data.ts';
import {fromOperation,makePracticeQuestion,pick,randomInt} from './city-questions.ts';
import type {CityCard,ItemId,Tile} from './city-data.ts';
import type {Question,QuestionKind,Random} from './city-questions.ts';

export {BUILDINGS,CARDS,CHARACTERS,DISTRICTS,ITEMS,TILES,START_BONUS,makePracticeQuestion};
export type {ItemId,Question,QuestionKind,Tile};
export type Controller = 'human'|'easy'|'normal'|'hard';
export type Phase = 'roll'|'moving'|'question'|'choice'|'summary'|'finished';
export type VisualEffect = 'coin'|'build'|'pay'|'chest'|'wheel'|'card'|'item'|'win'|null;
export interface PlayerConfig {name:string; character:number; controller:Controller;}
export interface GameConfig {players:PlayerConfig[]; rounds:number; advanced?:boolean;}
export interface Mistake {question:Question; attempts:number;}
export interface LearningStats {
  asked:number;
  wrong:number;
  correct:number;
  firstCorrect:number;
  stars:number;
  streak:number;
  longestStreak:number;
  kinds:Record<QuestionKind,{asked:number;correct:number}>;
  mistakes:Mistake[];
  badges:string[];
}
type PassiveItem = 'doubleDice'|'freeRent'|'halfPrice'|'coupon'|'upgrade'|'shield'|'doubleGold';
export interface Player extends PlayerConfig {
  position:number;
  cash:number;
  stats:LearningStats;
  inventory:Partial<Record<ItemId,number>>;
  activeItems:Partial<Record<PassiveItem,boolean>>;
}
export interface Property {owner:number; level:number;}
export interface GameOption {id:string; title:string; price?:number; disabled?:boolean;}
type Transfer = {type:'transfer';amount:number;receiver?:number;consume?:PassiveItem;reason:string;};
type Outcome =
  | Transfer
  | {type:'land';at:number;subtype:'buy'|'upgrade';amount:number;consume?:PassiveItem}
  | {type:'reward';amount:number;effect:'coin'|'chest'|'wheel';consume?:PassiveItem;item?:ItemId}
  | {type:'item';item:ItemId}
  | {type:'freeBuild'}
  | {type:'move';steps:number}
  | {type:'extraRoll'}
  | {type:'teleport'}
  | {type:'shop'}
  | {type:'buyItem';item:ItemId;amount:number;consume?:PassiveItem}
  | {type:'rescue';amount:number;settlement:Transfer}
  | {type:'complete';message:string;effect?:VisualEffect};
export interface GameEvent {
  title:string;
  description:string;
  options:GameOption[];
  outcome:Outcome;
}
export interface GameState {
  version:1;
  settings:GameConfig;
  players:Player[];
  properties:Record<number,Property>;
  phase:Phase;
  round:number;
  turn:number;
  dice:number[];
  moves:number;
  moveSource:'dice'|'travel'|'card';
  question:Question|null;
  event:GameEvent|null;
  attempts:number;
  message:string;
  history:string[];
  effect:VisualEffect;
  recentQuestions:string[];
  recentCards:number[];
  itemUsed:boolean;
  extraRolled:boolean;
}
export type GameAction = {type:'roll'} | {type:'move'} | {type:'answer';answer:number}
  | {type:'choose';id:string} | {type:'next'} | {type:'finish'} | {type:'useItem';item:ItemId;value?:number};
export interface GameScore {
  player:Player;index:number;cash:number;propertyCount:number;buildingCount:number;propertyValue:number;total:number;accuracy:number;
}

const controllers:Controller[]=['human','easy','normal','hard'];
const kinds:QuestionKind[]=['addition','subtraction','change'];
const defaultSettings:GameConfig={players:[
  {name:'玩家 1',character:0,controller:'human'},
  {name:'玩家 2',character:1,controller:'easy'}
],rounds:10,advanced:false};
const landRent=(level:number)=>level*10;
const nextBuildCost=(level:number)=>(level+1)*10;
export const rentForLevel=landRent;
export const costToUpgrade=nextBuildCost;
const activePlayer=(state:GameState)=>state.players[state.turn];
const wrapPosition=(value:number)=>(value+TILES.length)%TILES.length;
const copyGame=(state:GameState):GameState=>JSON.parse(JSON.stringify(state));
const freshStats=():LearningStats=>({asked:0,wrong:0,correct:0,firstCorrect:0,stars:0,streak:0,longestStreak:0,kinds:{
  addition:{asked:0,correct:0},subtraction:{asked:0,correct:0},change:{asked:0,correct:0}
},mistakes:[],badges:[]});

export function makeGame(config:GameConfig=defaultSettings):GameState {
  const used=new Set<number>();
  const players = (Array.isArray(config.players)&&config.players.length>=2 ? config.players : defaultSettings.players)
    .slice(0,4).map((entry,index):Player=>{
      const character = CHARACTERS.some(item=>item.id===entry.character)&&!used.has(entry.character)
        ? entry.character : CHARACTERS.find(item=>!used.has(item.id))!.id;
      used.add(character);
      return {
        name:entry.name?.trim().slice(0,18)||`玩家 ${index+1}`,
        controller:controllers.includes(entry.controller)?entry.controller:'human', character,
        cash:100, position:0, inventory:{}, activeItems:{}, stats:freshStats()
      };
    });
  const settings={
    players:players.map(({name,controller,character})=>({name,controller,character})),
    rounds:[0,10,20,30].includes(config.rounds)?config.rounds:10,
    advanced:Boolean(config.advanced)
  };
  return {version:1,settings,players,properties:{},phase:'roll',round:1,turn:0,dice:[],moves:0,
    moveSource:'dice',question:null,event:null,attempts:0,message:`輪到 ${players[0].name} 擲骰子。`,
    history:[],effect:null,recentQuestions:[],recentCards:[],itemUsed:false,extraRolled:false};
}

function log(state:GameState,text:string){
  state.history.push(text);
  if(state.history.length>150)state.history.shift();
}

function summary(state:GameState,text:string,effect:VisualEffect=null){
  state.phase='summary';
  state.message=text;
  state.effect=effect;
  log(state,text);
}

function awardBadge(player:Player,name:string){
  if(!player.stats.badges.includes(name))player.stats.badges.push(name);
}
function giveItem(player:Player,item:ItemId){
  player.inventory[item]=(player.inventory[item]??0)+1;
}

function beginQuestion(state:GameState,title:string,description:string,outcome:Outcome,make:()=>Question,effect:VisualEffect=null){
  let question=make();
  for(let tries=0;tries<8&&state.recentQuestions.includes(question.id);tries++)question=make();
  state.recentQuestions=[...state.recentQuestions,question.id].slice(-36);
  state.question=question;
  state.event={title,description,options:[],outcome};
  state.attempts=0;
  state.phase='question';
  state.effect=effect;
  state.message=description;
  const player=activePlayer(state);
  player.stats.asked++;
  player.stats.kinds[question.kind].asked++;
}

function relevantQuestion(state:GameState,random:Random):Question {
  const stats=activePlayer(state).stats;
  if(stats.mistakes.length&&random()<.35){
    const redo=pick(stats.mistakes,random).question;
    if(!state.recentQuestions.slice(-5).includes(redo.id))return redo;
  }
  const weakest=[...kinds].sort((a,b)=>{
    const score=(kind:QuestionKind)=>stats.kinds[kind].asked ? stats.kinds[kind].correct/stats.kinds[kind].asked : .7;
    return score(a)-score(b);
  })[0];
  return makePracticeQuestion(random()<.45 ? weakest:undefined,state.settings.advanced,random);
}

function effectivePrice(player:Player,base:number,discount?:'freeRent'|'coupon'|'upgrade'|'shield'){
  if(discount&&player.activeItems[discount]){
    return {amount:discount==='coupon'?Math.max(0,base-10):0,consume:discount};
  }
  if(base>0&&base%20===0&&player.activeItems.halfPrice)return {amount:base/2,consume:'halfPrice' as const};
  return {amount:base,consume:undefined};
}

function purchaseQuestion(label:string,base:number,amount:number,random:Random):Question {
  if(base>amount){
    return fromOperation('subtraction',`${label}原價 ${base} 元，使用道具減免 ${base-amount} 元，實際需要付多少元？`,[base,base-amount],random);
  }
  if(random()<.35){
    const paid=randomInt(amount/10+1,10,random)*10;
    return fromOperation('subtraction',`${label}時，你交出 ${paid} 元，找回 ${paid-amount} 元。實際花了多少元？`,[paid,paid-amount],random);
  }
  const prep=randomInt(1,Math.max(1,Math.min(2,amount/10-1)),random)*10;
  const prompt=pick([
    `${label}基本費 ${amount-prep} 元，準備費 ${prep} 元，總共要付多少元？`,
    `${label}的費用是 ${amount-prep} 元加上 ${prep} 元。把兩筆費用加起來是多少元？`,
    `${label}要分兩次付錢，先付 ${amount-prep} 元，再付 ${prep} 元。一共要付多少元？`,
  ],random);
  return fromOperation('addition',prompt,[amount-prep,prep],random);
}

function paymentQuestion(label:string,base:number,amount:number,random:Random):Question {
  if(amount!==base)return purchaseQuestion(label,base,amount,random);
  const paid=randomInt(amount/10+1,10,random)*10;
  if(random()<.7)return fromOperation('change',`${label}需要 ${amount} 元，這次付 ${paid} 元，要找回多少元？`,[paid,amount],random);
  return fromOperation('subtraction',`這次準備 ${paid} 元，${label}需要 ${amount} 元，用完還剩多少元？`,[paid,amount],random);
}

function rewardQuestion(label:string,amount:number,random:Random):Question {
  const part=randomInt(1,Math.max(1,Math.min(amount/10-1,3)),random)*10;
  return fromOperation('addition',`${label}有兩袋獎金，分別是 ${amount-part} 元和 ${part} 元。合起來是多少元？`,[amount-part,part],random);
}

function startReward(state:GameState,title:string,description:string,amount:number,random:Random,effect:'coin'|'chest'|'wheel'='coin',item?:ItemId,arrival:VisualEffect=null){
  const doubled=activePlayer(state).activeItems.doubleGold&&amount*2<=100;
  const total=doubled?amount*2:amount;
  const story=doubled?`${description} 金幣加倍卡已生效。`:description;
  beginQuestion(state,title,story,{type:'reward',amount:total,effect,item,consume:doubled?'doubleGold':undefined},
    ()=>doubled
      ? fromOperation('addition',`${title}原有 ${amount} 元獎金，金幣加倍卡再加 ${amount} 元。共能拿到多少元？`,[amount,amount],random)
      : rewardQuestion(title,total,random),arrival);
}

function startTransfer(state:GameState,title:string,story:string,base:number,receiver:number|undefined,random:Random,card=false){
  const {amount,consume}=effectivePrice(activePlayer(state),base,receiver!==undefined?'freeRent':'shield');
  const description=amount===base?story:`${story} 這次有道具折扣，實際只付 ${amount} 元。`;
  beginQuestion(state,title,description,{type:'transfer',amount,receiver,consume,reason:title},
    ()=>paymentQuestion(title,base,amount,random),card?'card':null);
}

function startLand(state:GameState,tile:Tile,random:Random){
  const player=activePlayer(state);
  const property=state.properties[tile.id];
  if(!property){
    const {amount,consume}=effectivePrice(player,tile.price,'coupon');
    beginQuestion(state,tile.name,`這塊地還沒有主人。答題後可以決定要不要花 ${amount} 元購買。`,
      {type:'land',at:tile.id,subtype:'buy',amount,consume},
      ()=>purchaseQuestion(`買下${tile.name}`,tile.price,amount,random));
    return;
  }
  if(property.owner!==state.turn){
    startTransfer(state,`${tile.name}租金`,`這是 ${state.players[property.owner].name} 的土地。答對後支付租金。`,
      landRent(property.level),property.owner,random);
    return;
  }
  if(property.level<4){
    const base=nextBuildCost(property.level);
    const {amount,consume}=effectivePrice(player,base,'upgrade');
    const next=BUILDINGS[property.level+1];
    beginQuestion(state,tile.name,`這是你的地。答對之後可以選擇花 ${amount} 元升級成${next}。`,
      {type:'land',at:tile.id,subtype:'upgrade',amount,consume},()=>purchaseQuestion(`升級${next}`,base,amount,random));
    return;
  }
  beginQuestion(state,tile.name,'這棟豪華商場已經是最高等級，一起練習經營算術。',
    {type:'complete',message:'你的豪華商場今天也順利營業！'},()=>relevantQuestion(state,random));
}

function drawCard(state:GameState,random:Random):CityCard {
  let eligible=CARDS.map((_,i)=>i).filter(i=>!state.recentCards.includes(i));
  if(!eligible.length)eligible=CARDS.map((_,i)=>i);
  const selected=pick(eligible,random);
  state.recentCards=[...state.recentCards,selected].slice(-16);
  return CARDS[selected];
}

function startCard(state:GameState,tile:Tile,random:Random){
  const {title,story,outcome}=drawCard(state,random);
  const name=`${tile.name}・${title}`;
  if(outcome.type==='reward')startReward(state,name,story,outcome.amount,random,'coin',undefined,'card');
  else if(outcome.type==='fee')startTransfer(state,name,story,outcome.amount,undefined,random,true);
  else if(outcome.type==='extraRoll'&&state.extraRolled)startReward(state,name,'已用過加擲機會，改領 20 元獎勵。',20,random,'coin',undefined,'card');
  else beginQuestion(state,name,story,outcome,()=>relevantQuestion(state,random),'card');
}

function arrive(state:GameState,random:Random){
  const tile=TILES[activePlayer(state).position];
  if(tile.kind==='land')return startLand(state,tile,random);
  if(tile.kind==='chance'||tile.kind==='fate')return startCard(state,tile,random);
  if(tile.kind==='start')return startReward(state,tile.name,'回到起點了！完成這道題來領取抵達獎勵。',20,random);
  if(tile.kind==='reward'){
    if(tile.art==='chest')return startReward(state,tile.name,'答對就能開寶箱、領金幣。',30,random,'chest',pick(ITEM_IDS,random));
    return startReward(state,tile.name,'答題完成就能領到城市送你的獎金。',tile.art==='fountain'?30:20,random);
  }
  if(tile.kind==='challenge'){
    const description=tile.art==='school'?'和老師一起練習，完成就能拿到學習獎金。':'解開一題生活數學，就能領取學習獎金。';
    return beginQuestion(state,tile.name,description,{type:'reward',amount:20,effect:'coin'},()=>relevantQuestion(state,random));
  }
  switch(tile.art){
    case 'spinner': return startReward(state,tile.name,'先算好獎金，再轉動幸運轉盤。',randomInt(2,5,random)*10,random,'wheel');
    case 'shop': return beginQuestion(state,tile.name,'答對一題後，就能在商店購買道具。',{type:'shop'},()=>makePracticeQuestion('change',state.settings.advanced,random));
    case 'bank': return startReward(state,tile.name,'完成存錢挑戰，銀行會發送獎勵。',30,random);
    case 'hospital': return startTransfer(state,tile.name,'做完健康檢查，算一算這次的費用。',20,undefined,random);
    case 'post': return startTransfer(state,tile.name,'寄一張卡片給朋友，算一算郵資。',10,undefined,random);
    case 'police': return beginQuestion(state,tile.name,'幫忙完成任務，警察會送你一面盾牌。',{type:'item',item:'shield'},()=>relevantQuestion(state,random));
    default: return beginQuestion(state,tile.name,'停車場免費，算完一題再出發。',{type:'complete',message:'免費停車完成！'},()=>relevantQuestion(state,random));
  }
}

function attemptAnswer(state:GameState,answer:number,random:Random){
  const question=state.question!;
  const player=activePlayer(state);
  const stats=player.stats;
  if(answer!==question.answer){
    state.attempts++;
    stats.wrong++;
    stats.streak=0;
    const previous=stats.mistakes.find(mistake=>mistake.question.id===question.id);
    if(previous)previous.attempts++;
    else stats.mistakes.push({question,attempts:1});
    state.effect=null;
    state.message=state.attempts===1?'再想想，你還可以試一次！':state.attempts===2?'用十元金幣或數線看看。':'跟著解題步驟一起算，再選一次答案。';
    return;
  }
  stats.correct++;
  stats.stars++;
  if(!state.attempts){
    stats.firstCorrect++;
    stats.kinds[question.kind].correct++;
    stats.streak++;
    stats.longestStreak=Math.max(stats.longestStreak,stats.streak);
    if(stats.streak===3){player.cash+=10;log(state,`${player.name} 連對 3 題，獲得 10 元！`);}
    if(stats.streak===5){giveItem(player,'luckyChest');log(state,`${player.name} 連對 5 題，獲得幸運寶箱！`);}
    if(stats.streak===10)awardBadge(player,'數學高手');
  }
  if(stats.kinds.addition.correct>=10)awardBadge(player,'加法達人');
  if(stats.kinds.subtraction.correct>=10)awardBadge(player,'減法達人');
  if(stats.kinds.change.correct>=10)awardBadge(player,'找錢高手');
  completeOutcome(state,state.event!.outcome,random);
}

function payTransfer(state:GameState,outcome:Transfer){
  const player=activePlayer(state);
  if(outcome.consume)delete player.activeItems[outcome.consume];
  player.cash-=outcome.amount;
  const recipient=outcome.receiver===undefined?undefined:state.players[outcome.receiver];
  if(recipient)recipient.cash+=outcome.amount;
  summary(state,outcome.amount===0?`${outcome.reason} 本次免付，${player.name} 完成了數學任務。`
    :`${player.name} 支付 ${outcome.amount} 元${recipient?`給 ${recipient.name}`:''}，完成${outcome.reason}。`,'pay');
}

function shopChoices(state:GameState):GameOption[]{
  const player=activePlayer(state);
  return [
    ...ITEM_IDS.map(id=>{
      const {amount}=effectivePrice(player,ITEMS[id].price);
      return {id,title:ITEMS[id].name,price:amount,disabled:player.cash<amount};
    }),
    {id:'skip',title:'先不買'}
  ];
}

function completeOutcome(state:GameState,outcome:Outcome,random:Random){
  const player=activePlayer(state);
  switch(outcome.type){
    case 'land':
      state.phase='choice';
      state.message=player.cash<outcome.amount?'你的現金不夠，可以先等下一次機會。':'答對了！現在可以決定要怎麼做。';
      state.event!.options=[
        {id:outcome.subtype,title:outcome.subtype==='buy'?'買下土地':'升級建築',price:outcome.amount,disabled:player.cash<outcome.amount},
        {id:'skip',title:outcome.subtype==='buy'?'先不買':'先不升級'}
      ];
      return;
    case 'reward':
      if(outcome.consume)delete player.activeItems[outcome.consume];
      player.cash+=outcome.amount;
      if(outcome.item)giveItem(player,outcome.item);
      return summary(state,`${player.name} 獲得 ${outcome.amount} 元${outcome.item?`和${ITEMS[outcome.item].name}`:''}！`,outcome.effect);
    case 'transfer':{
      if(player.cash>=outcome.amount)return payTransfer(state,outcome);
      const budgetBefore=player.cash;
      const aid=outcome.amount-budgetBefore+20;
      return beginQuestion(state,'銀行救援',`付款前先完成救援題，銀行會補助你 ${aid} 元。`,{type:'rescue',amount:aid,settlement:outcome},
        ()=>fromOperation('subtraction',`這次準備 ${outcome.amount+20} 元，手上有 ${budgetBefore} 元，銀行還要補多少元？`,[outcome.amount+20,budgetBefore],random));
    }
    case 'rescue':
      player.cash+=outcome.amount;
      log(state,`${player.name} 完成救援題，拿到 ${outcome.amount} 元補助。`);
      payTransfer(state,outcome.settlement);
      state.message=`銀行補助 ${outcome.amount} 元。 ${state.message}`;
      return;
    case 'item':
      giveItem(player,outcome.item);
      return summary(state,`${player.name} 拿到「${ITEMS[outcome.item].name}」！`,'item');
    case 'freeBuild':{
      const properties=Object.entries(state.properties).filter(([,land])=>land.owner===state.turn&&land.level<4);
      if(!properties.length){
        giveItem(player,'upgrade');
        return summary(state,'目前沒有可升級的土地，你得到一張建築升級卡。','item');
      }
      const [at,land]=pick(properties,random);
      land.level++;
      awardBadge(player,'建築大師');
      return summary(state,`${TILES[Number(at)].name} 免費升級成${BUILDINGS[land.level]}！`,'build');
    }
    case 'move':
      return startMove(state,outcome.steps,'card',[],outcome.steps>0?`往前走 ${outcome.steps} 格。`:`往後走 ${-outcome.steps} 格。`);
    case 'teleport':{
      const target=wrapPosition(player.position+randomInt(1,39,random));
      player.position=target;
      return summary(state,`${player.name} 搭電車到了${TILES[target].name}！`,'card');
    }
    case 'extraRoll':
      state.extraRolled=true;
      state.question=null;
      state.event=null;
      state.phase='roll';
      state.effect='card';
      state.message='答對了！你可以再擲一次骰子。';
      log(state,state.message);
      return;
    case 'shop':
      state.phase='choice';
      state.message='答對了！挑一個想買的道具。';
      state.event!.options=shopChoices(state);
      return;
    case 'buyItem':
      if(player.cash<outcome.amount)return summary(state,'現金不夠買道具，下次再來。');
      if(outcome.consume)delete player.activeItems[outcome.consume];
      player.cash-=outcome.amount;
      giveItem(player,outcome.item);
      return summary(state,`${player.name} 花 ${outcome.amount} 元買下「${ITEMS[outcome.item].name}」。`,'item');
    case 'complete': return summary(state,outcome.message,outcome.effect);
  }
}

function makeChoice(state:GameState,id:string,random:Random){
  const player=activePlayer(state);
  const event=state.event!;
  const option=event.options.find(item=>item.id===id);
  if(!option||option.disabled)return;
  if(id==='skip')return summary(state,`${player.name} 完成答題，先保留金幣。`);
  const outcome=event.outcome;
  if(outcome.type==='land'){
    if(player.cash<outcome.amount)return;
    const property=state.properties[outcome.at];
    if(outcome.subtype==='buy'){
      if(property)return;
      state.properties[outcome.at]={owner:state.turn,level:1};
      awardBadge(player,'小小地主');
    }else{
      if(!property||property.owner!==state.turn||property.level>=4)return;
      property.level++;
      awardBadge(player,'建築大師');
    }
    player.cash-=outcome.amount;
    if(outcome.consume)delete player.activeItems[outcome.consume];
    const built=state.properties[outcome.at];
    const place=TILES[outcome.at].name;
    return summary(state,outcome.subtype==='buy'?`${player.name} 花 ${outcome.amount} 元買下${place}！`:`${place} 升級成${BUILDINGS[built.level]}，下次收租 ${landRent(built.level)} 元。`,'build');
  }
  if(outcome.type==='shop'&&ITEM_IDS.includes(id as ItemId)){
    const item=id as ItemId;
    const base=ITEMS[item].price;
    const {amount,consume}=effectivePrice(player,base);
    if(player.cash<amount)return;
    beginQuestion(state,ITEMS[item].name,`答對後付 ${amount} 元，購買這個道具。`,
      {type:'buyItem',item,amount,consume},()=>paymentQuestion(`購買${ITEMS[item].name}`,base,amount,random));
  }
}

function startMove(state:GameState,steps:number,source:GameState['moveSource'],dice:number[],message:string){
  state.dice=dice;
  state.moves=steps;
  state.moveSource=source;
  state.question=null;
  state.event=null;
  state.phase='moving';
  state.message=message;
  state.effect=source==='card'?'card':null;
}

function roll(state:GameState,random:Random,fixed?:number){
  const player=activePlayer(state);
  const dice=fixed===undefined?[randomInt(1,6,random)]:[fixed];
  if(fixed===undefined&&player.activeItems.doubleDice){dice.push(randomInt(1,6,random));delete player.activeItems.doubleDice;}
  const total=dice.reduce((sum,die)=>sum+die,0);
  startMove(state,total,'dice',dice,`${player.name} 擲出 ${dice.join(' ＋ ')} 點，往前走 ${total} 格。`);
}

function moveOne(state:GameState,random:Random){
  if(state.moves){
    const player=activePlayer(state);
    const direction=Math.sign(state.moves);
    state.moves-=direction;
    player.position=wrapPosition(player.position+direction);
    if(state.moveSource!=='travel'&&player.position===0&&direction>0){
      player.cash+=START_BONUS;
      log(state,`${player.name} 經過起點，領到 ${START_BONUS} 元。`);
      state.effect='coin';
    }
  }
  if(state.moves)return;
  if(state.moveSource==='card')return summary(state,`${activePlayer(state).name} 抵達${TILES[activePlayer(state).position].name}。`,'card');
  arrive(state,random);
}

export function itemAvailability(state:GameState,item:ItemId):{available:boolean;reason:string;values?:number[]}{
  const player=activePlayer(state);
  if(!ITEM_IDS.includes(item))return {available:false,reason:'沒有這種道具。'};
  if(state.phase!=='roll')return {available:false,reason:'只能在擲骰前使用。'};
  if(state.itemUsed)return {available:false,reason:'這個回合已經用過道具。'};
  if(!player.inventory[item])return {available:false,reason:'背包沒有這個道具。'};
  if(ITEMS[item].target==='die')return {available:true,reason:ITEMS[item].description,values:[1,2,3,4,5,6]};
  if(ITEMS[item].target==='tile')return {available:true,reason:ITEMS[item].description,values:TILES.map(tile=>tile.id).filter(id=>id!==player.position)};
  if(item!=='luckyChest'&&player.activeItems[item as PassiveItem])return {available:false,reason:'這個道具已啟用，等它生效後再用。'};
  return {available:true,reason:ITEMS[item].description};
}

function useItem(state:GameState,item:ItemId,random:Random,value?:number){
  const player=activePlayer(state);
  const check=itemAvailability(state,item);
  if(!check.available||(check.values&&!check.values.includes(value as number)))return false;
  player.inventory[item]=player.inventory[item]!-1;
  state.itemUsed=true;
  log(state,`${player.name} 使用了${ITEMS[item].name}。`);
  if(item==='fixedDie')roll(state,random,value);
  else if(item==='teleport'){
    const forward=wrapPosition(value!-player.position);
    const steps=forward>20?forward-TILES.length:forward;
    startMove(state,steps,'travel',[],`傳送前往${TILES[value!].name}。`);
  }else if(item==='luckyChest'){
    startReward(state,ITEMS[item].name,'答對後就能打開寶箱領獎。',30,random,'chest');
  }else{
    player.activeItems[item]=true;
    state.message=`${ITEMS[item].name}已啟用。${ITEMS[item].description}`;
    state.effect='item';
  }
  return true;
}

export function scoreGame(state:GameState):GameScore[] {
  return state.players.map((player,index)=>{
    const land=Object.entries(state.properties).filter(([,property])=>property.owner===index);
    const propertyValue=land.reduce((sum,[at,property])=>{
      let value=TILES[Number(at)].price;
      for(let level=1;level<property.level;level++)value+=nextBuildCost(level);
      return sum+value;
    },0);
    return {player,index,cash:player.cash,propertyCount:land.length,buildingCount:land.filter(([,p])=>p.level>1).length,
      propertyValue,total:player.cash+propertyValue,accuracy:player.stats.asked?Math.round(player.stats.firstCorrect/player.stats.asked*100):0};
  }).sort((a,b)=>b.total-a.total||b.propertyCount-a.propertyCount||b.accuracy-a.accuracy||a.index-b.index);
}

function finish(state:GameState){
  const scores=scoreGame(state);
  const best=scores[0].total;
  const studied=scores.filter(score=>score.player.stats.asked>0);
  const highest=Math.max(0,...studied.map(score=>score.accuracy));
  for(const score of scores){
    if(score.total===best)awardBadge(score.player,'大富翁冠軍');
    if(score.player.stats.asked&&score.accuracy===highest)awardBadge(score.player,'數學冠軍');
  }
  state.phase='finished';
  state.message='夢想城市的旅程結束了！';
  state.question=null;
  state.event=null;
  state.moves=0;
  state.effect='win';
}

function nextTurn(state:GameState){
  if(state.turn===state.players.length-1){
    if(state.settings.rounds&&state.round>=state.settings.rounds)return finish(state);
    state.round++;
  }
  state.turn=(state.turn+1)%state.players.length;
  state.phase='roll';
  state.question=null;
  state.event=null;
  state.dice=[];
  state.effect=null;
  state.attempts=0;
  state.message=`輪到 ${activePlayer(state).name} 擲骰子。`;
  state.itemUsed=false;
  state.extraRolled=false;
}

export function reduceGame(previous:GameState,action:GameAction,random:Random=Math.random):GameState {
  const phase=previous.phase;
  if(phase==='finished')return previous;
  if((action.type==='roll'||action.type==='useItem')&&phase!=='roll')return previous;
  if(action.type==='move'&&phase!=='moving')return previous;
  if(action.type==='answer'&&(phase!=='question'||!Number.isInteger(action.answer)||action.answer<0||action.answer>100))return previous;
  if(action.type==='choose'&&(phase!=='choice'||!previous.event?.options.some(option=>option.id===action.id&&!option.disabled)))return previous;
  if(action.type==='next'&&phase!=='summary')return previous;
  const state=copyGame(previous);
  switch(action.type){
    case 'roll': roll(state,random); break;
    case 'move': moveOne(state,random); break;
    case 'answer': attemptAnswer(state,action.answer,random); break;
    case 'choose': makeChoice(state,action.id,random); break;
    case 'next': nextTurn(state); break;
    case 'finish': finish(state); break;
    case 'useItem': if(!useItem(state,action.item,random,action.value))return previous; break;
  }
  return state;
}

function preferredDie(state:GameState,random:Random){
  const player=activePlayer(state);
  if(player.controller==='easy')return randomInt(1,6,random);
  const legal=Array.from({length:6},(_,i)=>i+1);
  const value=(steps:number)=>{
    const target=wrapPosition(player.position+steps);
    const tile=TILES[target],property=state.properties[target];
    if(tile.kind==='land'&&!property&&player.cash>=tile.price+30)return tile.price+20;
    if(property&&property.owner!==state.turn)return -landRent(property.level);
    if(tile.kind==='reward'||tile.kind==='start')return 40;
    if(property&&property.owner===state.turn&&property.level<4)return 25;
    return 10;
  };
  return legal.sort((a,b)=>value(b)-value(a)||a-b)[0];
}

export function computerAction(state:GameState,random:Random=Math.random):GameAction|null{
  const player=activePlayer(state);
  if(player.controller==='human'||state.phase==='finished')return null;
  if(state.phase==='moving')return {type:'move'};
  if(state.phase==='summary')return {type:'next'};
  if(state.phase==='question'&&state.question){
    const correctChance=player.controller==='hard'?.97:player.controller==='normal'?.86:.7;
    const answer=state.attempts>0||random()<correctChance?state.question.answer
      :pick(state.question.choices.filter(choice=>choice!==state.question!.answer),random);
    return {type:'answer',answer};
  }
  if(state.phase==='choice'&&state.event){
    const cashFloor=player.controller==='hard'?20:player.controller==='normal'?30:40;
    const options=state.event.options.filter(option=>option.id!=='skip'&&!option.disabled
      && player.cash-(option.price??0)>=cashFloor);
    if(state.event.outcome.type==='shop'){
      const supplies=[...options].sort((a,b)=>(player.inventory[a.id as ItemId]??0)-(player.inventory[b.id as ItemId]??0)
        ||(a.price??0)-(b.price??0));
      return {type:'choose',id:supplies[0]?.id??'skip'};
    }
    const valuable=state.event.outcome.type==='land'&&TILES[state.event.outcome.at].price>=30;
    return {type:'choose',id:options.length&&(valuable||player.controller!=='easy'||random()<.7)?options[0].id:'skip'};
  }
  if(state.phase==='roll'){
    for(const item of ['fixedDie','teleport','upgrade','coupon','freeRent','halfPrice','shield','doubleGold','doubleDice','luckyChest'] as const){
      const check=itemAvailability(state,item);
      if(!check.available)continue;
      const value=item==='fixedDie'?preferredDie(state,random):item==='teleport'?pick(check.values!,random):undefined;
      return {type:'useItem',item,value};
    }
    return {type:'roll'};
  }
  return null;
}

export function loadGame(raw:string|null):GameState|null {
  if(!raw)return null;
  try{
    const state=JSON.parse(raw) as GameState;
    if(state?.version!==1||!['roll','moving','question','choice','summary','finished'].includes(state.phase)
      ||!Array.isArray(state.players)||state.players.length<2||state.players.length>4
      ||!Number.isInteger(state.turn)||state.turn<0||state.turn>=state.players.length
      ||!Number.isInteger(state.round)||state.round<1||!state.settings||!state.properties
      ||!Array.isArray(state.recentQuestions)||!Array.isArray(state.recentCards)||!Array.isArray(state.history)
      ||!state.players.every(player=>player.stats&&player.inventory&&player.activeItems
        &&Number.isInteger(player.position)&&player.position>=0&&player.position<TILES.length&&Number.isFinite(player.cash)&&player.cash>=0))return null;
    if(state.phase==='question'&&(!state.question||!state.event))return null;
    if(state.phase==='choice'&&(!state.event||!Array.isArray(state.event.options)))return null;
    return state;
  }catch{return null;}
}
