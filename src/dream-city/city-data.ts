export type TileKind = 'start' | 'land' | 'chance' | 'fate' | 'reward' | 'challenge' | 'service';
export interface Tile {
  id: number;
  name: string;
  kind: TileKind;
  district: number;
  price: number;
  art: string;
}

type TileSpec = [name: string, kind: TileKind, art: string, district: number, price?: number];
const tileSpecs: TileSpec[] = [
  ['夢想城市起點','start','start',5],
  ['便利商店','land','convenience',0,20], ['玩具店','land','toys',0,30], ['機會卡','chance','chance',5],
  ['糖果店','land','candy',0,20], ['麵包店','land','bakery',0,30], ['水果店','land','fruit',0,30],
  ['神祕寶箱','reward','chest',5], ['文具店','land','stationery',0,30], ['超級市場','land','market',0,40],
  ['中央銀行','service','bank',3],
  ['漢堡店','land','burger',1,30], ['披薩店','land','pizza',1,40], ['命運卡','fate','fate',5],
  ['冰淇淋店','land','icecream',1,20], ['蛋糕店','land','cake',1,40], ['飲料店','land','drink',1,30],
  ['數學挑戰','challenge','math',5], ['早餐店','land','breakfast',1,20], ['電影院','land','cinema',2,40],
  ['夢想廣場','reward','plaza',4],
  ['摩天輪','land','wheel',2,40], ['遊樂園','land','park',2,50], ['機會卡','chance','chance',5],
  ['動物園','land','zoo',2,40], ['水族館','land','aquarium',2,40], ['露營區','land','camp',2,30],
  ['幸運轉盤','service','spinner',5], ['火車站','land','train',3,40], ['寶石商店','land','gems',4,50],
  ['免費停車場','service','parking',5],
  ['學校','challenge','school',3], ['圖書館','challenge','library',3], ['命運卡','fate','fate',5],
  ['醫院','service','hospital',3], ['郵局','service','post',3], ['警察局','service','police',3],
  ['道具商店','service','shop',5], ['幸運噴泉','reward','fountain',4], ['彩虹城堡','land','castle',4,50]
];
export const TILES: readonly Tile[] = tileSpecs.map(([name, kind, art, district, price = 0], id) => ({id, name, kind, district, art, price}));
export const DISTRICTS = ['商業購物區','美食餐飲區','休閒娛樂區','城市生活區','夢幻景觀區','特殊事件區'] as const;
export const BUILDINGS = ['','空地','小房屋','大型商店','豪華商場'] as const;
export const START_BONUS = 10;

export const CHARACTERS = [
  {id:0, name:'冒險小勇者', color:'#ff806f', kind:'hero'},
  {id:1, name:'魔法小女孩', color:'#ba97ff', kind:'mage'},
  {id:2, name:'可愛機器人', color:'#54bde8', kind:'robot'},
  {id:3, name:'小恐龍', color:'#55c78c', kind:'dino'},
  {id:4, name:'小熊貓', color:'#9ba9c9', kind:'panda'},
  {id:5, name:'小狐狸', color:'#f5a455', kind:'fox'},
  {id:6, name:'小兔子', color:'#f490bf', kind:'rabbit'},
  {id:7, name:'太空小戰士', color:'#f1c458', kind:'astronaut'},
] as const;

export type ItemId = 'fixedDie'|'doubleDice'|'freeRent'|'halfPrice'|'coupon'|'upgrade'|'shield'|'teleport'|'luckyChest'|'doubleGold';
export interface Item {
  name: string;
  description: string;
  price: number;
  target?: 'die'|'tile';
}
export const ITEMS: Record<ItemId, Item> = {
  fixedDie:   {name:'指定骰子', description:'自行選擇 1～6 點，再依選好的點數移動。', price:30, target:'die'},
  doubleDice: {name:'雙骰子', description:'本次擲兩顆骰子，走兩顆骰子的點數總和。', price:20},
  freeRent:   {name:'免費租金卡', description:'啟用後免除下一次租金，仍須完成該格的數學題。', price:30},
  halfPrice:  {name:'半價卡', description:'下一次可減半成整十數的交易享半價，其他交易保留此卡。', price:20},
  coupon:     {name:'折價券', description:'下一次購買土地，價格減 10 元。', price:10},
  upgrade:    {name:'建築升級卡', description:'啟用後，下一次自己土地的升級免付費。', price:30},
  shield:     {name:'防護盾', description:'啟用後，抵銷下一次需要付費的負面事件。', price:20},
  teleport:   {name:'傳送卡', description:'選擇目的地移動，並完成目的地的數學題。', price:30, target:'tile'},
  luckyChest: {name:'幸運寶箱', description:'本回合打開寶箱，答對可獲得 30 元。', price:20},
  doubleGold: {name:'金幣加倍卡', description:'啟用後，符合 100 以內規則的下一筆事件獎金加倍。', price:30}
};
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];

export type CardResult =
  | {type:'reward'; amount:number}
  | {type:'fee'; amount:number}
  | {type:'item'; item:ItemId}
  | {type:'freeBuild'}
  | {type:'move'; steps:number}
  | {type:'teleport'}
  | {type:'extraRoll'};
export interface CityCard {title:string; story:string; outcome:CardResult;}
const reward = (title:string, story:string, amount:number):CityCard => ({title,story,outcome:{type:'reward',amount}});
const fee = (title:string, story:string, amount:number):CityCard => ({title,story,outcome:{type:'fee',amount}});
const item = (title:string, story:string, value:ItemId):CityCard => ({title,story,outcome:{type:'item',item:value}});
export const CARDS: readonly CityCard[] = [
  reward('生日紅包','家人送你一個生日紅包。',30),
  reward('熱心小幫手','幫忙打掃公園後，你領到了零用錢。',20),
  reward('樹下的寶箱','你和朋友找到藏在老樹下的寶箱。',40),
  reward('抽中幸運獎','城市市集宣布你抽中了幸運獎。',50),
  reward('銀行存款獎勵','你的存錢習慣讓銀行送你一份獎金。',20),
  item('商店折扣','街角商店送你下次買地可以用的折價券。','coupon'),
  {title:'建築師來訪',story:'建築師願意免費升級你的一棟建築。',outcome:{type:'freeBuild'}},
  item('鄰居的謝禮','鄰居送你一張免費租金卡。','freeRent'),
  fee('屋頂漏水','下雨後，需要請人來修理屋頂。',20),
  fee('補買文具','開學前，你要添購一批新的文具。',20),
  fee('生日禮物','好朋友的生日快到了，你挑了一份禮物。',30),
  fee('搭公車去市集','你搭公車前往市集，需要支付交通費。',10),
  fee('幫寵物看醫生','小貓不舒服，你陪牠去看醫生。',30),
  fee('汽車維修','修車師傅換好了小車的輪胎。',40),
  fee('玩具損壞','你把壞掉的玩具送去修理。',20),
  fee('參加園遊會','你買了一張園遊會遊戲券。',10),
  fee('公益捐款','你捐款幫助城市添購公園座椅。',10),
  {title:'找到捷徑',story:'熱心的居民告訴你一條捷徑。',outcome:{type:'move',steps:3}},
  {title:'回家拿帽子',story:'你忘了拿帽子，得沿原路回去。',outcome:{type:'move',steps:-2}},
  {title:'再擲一次',story:'幸運星送你一次額外擲骰機會。',outcome:{type:'extraRoll'}},
  item('神祕道具袋','彩虹攤位送你一顆指定骰子。','fixedDie'),
  {title:'魔法電車',story:'一輛魔法電車將帶你到城市另一個地方。',outcome:{type:'teleport'}},
  item('雙骰子商人','你在市集找到一對雙骰子。','doubleDice'),
  item('半價促銷','你得到一張可以用在部分交易的半價卡。','halfPrice'),
  item('修理工的好意','修理工送你一張免費建築升級卡。','upgrade'),
  item('守護盾牌','警察送你一面可以抵銷負面事件的盾牌。','shield'),
  item('夢想車票','車掌送你一張可以選擇目的地的傳送卡。','teleport'),
  item('花園尋寶','園丁送你一個幸運寶箱。','luckyChest'),
  item('金幣小精靈','小精靈送你一張金幣加倍卡。','doubleGold'),
  reward('尋回走失的狗狗','你幫鄰居找到走失的狗狗。',20),
  reward('小小攤主','你的舊書在二手市集順利賣出。',30),
  reward('畫畫比賽得獎','你畫的夢想城市獲得一筆獎金。',40),
  fee('替換風箏線','風箏線斷了，要買一捲新的。',10),
  reward('獎勵拾金不昧','你把遺失物送到警察局，獲得獎勵。',20),
  {title:'橋上正在施工',story:'前面的橋在修理，你要往回走一格。',outcome:{type:'move',steps:-1}},
  reward('熱麵包義賣','你幫麵包店完成義賣，獲得感謝金。',30)
];
