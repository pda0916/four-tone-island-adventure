export type QuestionKind = 'addition'|'subtraction'|'change';
export interface Question {
  id: string;
  kind: QuestionKind;
  prompt: string;
  numbers: number[];
  answer: number;
  choices: number[];
  expression: string;
  explanation: string;
}

export type Random = () => number;
export function pick<T>(values: readonly T[], random: Random): T {
  return values[Math.floor(random() * values.length) % values.length];
}
export function randomInt(min:number, max:number, random:Random): number {
  return min + Math.floor(random() * (max-min+1));
}
export function shuffled<T>(values: readonly T[], random:Random): T[] {
  const list = [...values];
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(0,i,random);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function fromOperation(kind:QuestionKind, prompt:string, numbers:number[], random:Random = Math.random): Question {
  const adding = kind === 'addition';
  const values = numbers.reduce<number[]>((all, current) => {
    const previous = all[all.length-1];
    return [...all, previous === undefined ? current : adding ? previous + current : previous-current];
  },[]);
  const answer = values[values.length-1];
  const wrong = Array.from({length:11}, (_, i) => i*10).filter(value => value !== answer);
  const closest = wrong.sort((a,b)=>Math.abs(a-answer) - Math.abs(b-answer)).slice(0,5);
  const choices = shuffled([answer, ...shuffled(closest,random).slice(0,3)],random);
  const expression = numbers.join(adding ? ' ＋ ' : ' － ');
  const steps = numbers.slice(1).map((number,index) => {
    const symbol = adding ? '＋' : '－';
    return `${values[index]} ${symbol} ${number} ＝ ${values[index+1]}`;
  });
  const intro = kind==='change' ? '用付出的錢減去價格。' : adding ? '把兩筆金額合起來。' : '從較大的金額扣掉另一筆。';
  return {id:`${kind}:${prompt}`,kind,prompt,numbers,answer,choices,expression,explanation:`${intro}${steps.join('，接著 ')}。答案是 ${answer} 元。`};
}

const goods = ['麵包','牛奶','果汁','鉛筆','筆記本','拼圖','貼紙','蘋果','蛋糕','糖果','玩具小車','故事書','冰淇淋','餅乾','漢堡','彩色筆'];
export function makePracticeQuestion(kind?:QuestionKind, advanced=false, random:Random=Math.random): Question {
  const category = kind ?? pick<QuestionKind>(['addition','subtraction','change'],random);
  const first = pick(goods,random);
  const second = pick(goods.filter(good=>good!==first),random);
  const third = pick(goods.filter(good=>good!==first&&good!==second),random);
  if (category==='change') {
    const price = randomInt(1,9,random) * 10;
    const paid = randomInt(price/10+1,10,random) * 10;
    return fromOperation(category,`${first} ${price} 元，你付了 ${paid} 元，要找回多少元？`,[paid,price],random);
  }
  const chained = advanced && random()<.43;
  if (category==='addition') {
    const a=randomInt(1,chained?8:9,random)*10;
    const b=randomInt(1,10-a/10-(chained?1:0),random)*10;
    if(chained){
      const c=randomInt(1,10-(a+b)/10,random)*10;
      return fromOperation(category,`買 ${first} ${a} 元、${second} ${b} 元、${third} ${c} 元。一起買要付多少元？`,[a,b,c],random);
    }
    const contexts=[
      `${first} ${a} 元、${second} ${b} 元，一起買要付多少元？`,
      `零用錢有 ${a} 元，又存入 ${b} 元，現在有多少元？`,
      `做小攤主先賺 ${a} 元，後來又賺 ${b} 元，今天共賺多少元？`
    ];
    return fromOperation(category,pick(contexts,random),[a,b],random);
  }
  const total=randomInt(chained?3:2,10,random)*10;
  const cost=randomInt(1,total/10-(chained?1:0),random)*10;
  if(chained){
    const extra=randomInt(1,(total-cost)/10,random)*10;
    return fromOperation(category,`購物預算有 ${total} 元，先買 ${first} 花 ${cost} 元，再買 ${second} 花 ${extra} 元，剩多少元？`,[total,cost,extra],random);
  }
  const contexts=[
    `預算有 ${total} 元，買了 ${cost} 元的${first}，還有多少元？`,
    `想存 ${total} 元，目前存了 ${cost} 元，還差多少元？`,
    `${first}要 ${total} 元，${second}要 ${cost} 元，兩件東西的價格相差多少元？`
  ];
  return fromOperation(category,pick(contexts,random),[total,cost],random);
}
