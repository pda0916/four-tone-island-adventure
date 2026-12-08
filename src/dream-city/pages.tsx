import React, { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { CHARACTERS, TILES, makePracticeQuestion, scoreGame } from './model';
import type { GameConfig, GameState, Mistake, Player, QuestionKind } from './model';
import { citySound, citySpeak } from './audio';
import { CityBoard } from './board';
import { Avatar, categories, categoryLabels, money, QuestionCard } from './ui';

export type Session = { id: string; state: GameState; revision: number };
export type MatchReport = { id: string; date: string; rounds: number; rows: ReturnType<typeof scoreGame> };
export const controllers = [{ value: 'human', label: '真人' }, { value: 'easy', label: '電腦・簡單' }, { value: 'normal', label: '電腦・普通' }, { value: 'hard', label: '電腦・困難' }] as const;
const initialPlayers: GameConfig['players'] = [
  { name: '玩家 1', character: 0, controller: 'human' },
  { name: '玩家 2', character: 3, controller: 'easy' },
  { name: '玩家 3', character: 4, controller: 'human' },
  { name: '玩家 4', character: 7, controller: 'normal' },
];
const modes = [{ count: 10, title: '快速' }, { count: 20, title: '一般' }, { count: 30, title: '完整' }, { count: 0, title: '自由' }];
const previewTiles = TILES.map(tile => ({ ...tile, region: tile.district }));

export function Setup({ saved, start, onResume, confirm, onRecords, onPractice }: {
  saved: Session | null; start(config: GameConfig): void; onResume(): void; confirm: boolean; onRecords(): void; onPractice(): void;
}) {
  const [count, setCount] = useState(2);
  const [rounds, setRounds] = useState(10);
  const [advanced, setAdvanced] = useState(false);
  const [players, setPlayers] = useState(() => initialPlayers.map(player => ({ ...player })));
  const [edit, setEdit] = useState(0);
  const [error, setError] = useState('');
  function change(index: number, data: Partial<GameConfig['players'][number]>) {
    setPlayers(list => list.map((entry, i) => i === index ? { ...entry, ...data } : entry));
    setError('');
  }
  function selectCharacter(value: number) {
    setPlayers(list => {
      const taken = list.findIndex(entry => entry.character === value);
      const previous = list[edit].character;
      return list.map((entry, i) => i === edit ? { ...entry, character: value } : i === taken ? { ...entry, character: previous } : entry);
    });
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const team = players.slice(0, count).map((player, i) => ({ ...player, name: player.name.trim().slice(0, 12) || '玩家 ' + (i + 1) }));
    if (team.every(player => player.controller !== 'human')) {
      setError('請至少選一位真人玩家。');
      return;
    }
    start({ players: team, rounds, advanced });
  }
  return <div className="setup-layout">
    <section className="setup-map">
      <div className="setup-story">
        <div><h1>夢想城市棋盤</h1><p>擲骰走過 40 格，答題買地、蓋商店、收租金。</p></div>
        <a className="button setup-jump" href="#city-setup">準備開局 ↓</a>
      </div>
      <CityBoard preview tiles={previewTiles} players={players.slice(0, count).map((entry, index) => ({
        ...entry, id: index, color: CHARACTERS[entry.character].color, position: 0,
      }))} />
      <div className="setup-utilities">
        <button className="button" onClick={onPractice}>錯題練習</button>
        <button className="button" onClick={onRecords}>學習紀錄</button>
      </div>
    </section>
    <form className="setup-form" id="city-setup" onSubmit={submit}>
      {saved && saved.state.phase !== 'finished' && <div className="saved-game">
        <div><b>有一局可以接著玩</b><span>第 {saved.state.round} 回合 ・ {saved.state.players.length} 位玩家</span></div>
        <button type="button" className="button primary" onClick={onResume}>繼續</button>
      </div>}
      <h2>準備開局</h2>
      <div className="setup-field">
        <span>玩家人數</span><div className="segmented" role="group" aria-label="玩家人數">
          {[2, 3, 4].map(number => <button className="button" type="button" aria-pressed={count === number} key={number}
            onClick={() => { setCount(number); setEdit(Math.min(edit, number - 1)); setError(''); }}>{number} 人</button>)}
        </div>
      </div>
      <div className="setup-field rounds-field">
        <span>回合數</span><div className="segmented" role="group" aria-label="回合數">
          {modes.map(mode => <button className="button" key={mode.count} type="button" aria-pressed={rounds === mode.count}
            onClick={() => setRounds(mode.count)}>{mode.title}<small>{mode.count || '不限'}{mode.count ? ' 回合' : ''}</small></button>)}
        </div>
      </div>
      <div className="player-tabs" role="group" aria-label="選擇要編輯的玩家">
        {players.slice(0, count).map((player, i) => <button type="button" key={i} className="button" aria-pressed={edit === i}
          onClick={() => setEdit(i)}>
          <Avatar character={player.character} /><span>{player.name || '玩家 ' + (i + 1)}<small>{controllers.find(role => role.value === player.controller)?.label}</small></span>
        </button>)}
      </div>
      <div className="player-editor">
        <label>暱稱<input value={players[edit].name} maxLength={12} onChange={event => change(edit, { name: event.target.value })} /></label>
        <label>玩家類型<select value={players[edit].controller} onChange={event => change(edit, { controller: event.target.value as GameConfig['players'][number]['controller'] })}>
          {controllers.map(option => <option value={option.value} key={option.value}>{option.label}</option>)}
        </select></label>
      </div>
      <div className="character-picker" role="group" aria-label="選擇角色">
        {CHARACTERS.map((character, index) => <button type="button" className="button" title={character.name} aria-label={character.name} key={index}
          aria-pressed={players[edit].character === index} onClick={() => selectCharacter(index)}><Avatar character={index} /></button>)}
      </div>
      <p className="character-name">{CHARACTERS[players[edit].character]?.name}</p>
      <label className="advanced-setting"><input type="checkbox" checked={advanced} onChange={event => setAdvanced(event.target.checked)} /> 進階：加入連續兩步計算</label>
      {error && <p className="form-error" role="status">{error}</p>}
      {confirm && <p className="form-error" role="status">開始新局會覆蓋舊進度。請再次按「確認開始新局」。</p>}
      <button className="button primary start-button">{confirm ? '確認開始新局' : '開始遊戲'}</button>
    </form>
  </div>;
}

function accuracyFor(stats: Player['stats'], kind: QuestionKind) {
  const sample = stats.kinds[kind];
  return sample.asked ? Math.round(sample.correct / sample.asked * 100) : 0;
}

function Skills({ stats }: { stats: Player['stats'] }) {
  return <div className="skills-bar">{categories.map(kind => {
    const attempted = stats.kinds[kind].asked > 0;
    const score = accuracyFor(stats, kind);
    return <div key={kind}>
      <strong>{categoryLabels[kind]}</strong><span>{attempted ? score + '%' : '未作答'}</span>
      <meter aria-label={categoryLabels[kind] + '熟練度'} min={0} max={100} value={score} />
    </div>;
  })}</div>;
}

export function Results({ state, restart, close, onPractice }: { state: GameState; restart(): void; close(): void; onPractice(): void }) {
  const scores = scoreGame(state);
  const winner = scores[0];
  const topMath = [...scores].sort((a, b) => b.accuracy - a.accuracy || b.player.stats.firstCorrect - a.player.stats.firstCorrect)[0];
  return <section className="report-page victory-page">
    <div className="report-heading"><span className="chip">遊戲結算</span><h1>城市慶功會</h1>
      <div className="champions">
        <div><Avatar character={winner.player.character} /><strong>{winner.player.name}</strong><span>大富翁冠軍</span></div>
        <div><Avatar character={topMath.player.character} /><strong>{topMath.player.name}</strong><span>數學冠軍</span></div>
      </div>
    </div>
    <div className="results-grid">{scores.map((score, index) => <article className="score-card" key={score.index}>
      <header><Avatar character={score.player.character} /><h2>{index + 1}．{score.player.name}</h2><b>{money(score.total)}</b></header>
      <dl className="score-grid">
        <dt>現金</dt><dd>{money(score.cash)}</dd><dt>土地／建築</dt><dd>{score.propertyCount} 塊／{score.buildingCount} 棟</dd>
        <dt>房產價值</dt><dd>{money(score.propertyValue)}</dd><dt>總題數／答對／答錯</dt>
        <dd>{score.player.stats.asked}／{score.player.stats.correct}／{score.player.stats.wrong}</dd><dt>首答正確率</dt><dd>{score.accuracy}%</dd>
        <dt>最長連對</dt><dd>{score.player.stats.longestStreak} 題</dd>
      </dl>
      <Skills stats={score.player.stats} />
      {(score.player.stats.badges.length > 0 || score.index === winner.index || score.index === topMath.index) &&
        <div className="badge-list">
          {score.index === winner.index && <span>大富翁冠軍</span>}
          {score.index === topMath.index && <span>數學冠軍</span>}
          {score.player.stats.badges.map(badge => <span key={badge}>{badge}</span>)}
        </div>}
    </article>)}</div>
    <div className="report-actions"><button className="button primary" onClick={restart}>再玩一局</button><button className="button" onClick={onPractice}>錯題重練</button><button className="button" onClick={close}>回到設定</button></div>
  </section>;
}

export function gatherMistakes(reports: MatchReport[], active?: GameState) {
  const merged = new Map<string, Mistake>();
  const published = reports.flatMap(report => report.rows.filter(score => score.player.controller === 'human').flatMap(score => score.player.stats.mistakes));
  const current = active?.phase !== 'finished'
    ? active?.players.filter(player => player.controller === 'human').flatMap(player => player.stats.mistakes) || []
    : [];
  for (const item of [...published, ...current]) {
    const found = merged.get(item.question.id);
    merged.set(item.question.id, { question: item.question, attempts: (found?.attempts || 0) + item.attempts });
  }
  return Array.from(merged.values()).sort((a, b) => b.attempts - a.attempts);
}

export function Records({ reports, close, onPractice }: { reports: MatchReport[]; close(): void; onPractice(): void }) {
  return <section className="report-page">
    <div className="page-title"><div><h1>學習紀錄</h1><p>每局的答題表現與適合再練習的題型。</p></div><button className="button" onClick={close}>回到設定</button></div>
    {!reports.length && <div className="empty-report">遊戲結算後，會在這裡留下紀錄。</div>}
    {reports.map(report => <details className="history-card" key={report.id}>
      <summary>{new Intl.DateTimeFormat('zh-TW', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(report.date))}・{report.rows.length} 位玩家・第 {report.rounds} 回合結算</summary>
      {report.rows.map(({ player, index, accuracy }) => {
        const weak = categories.filter(kind => player.stats.kinds[kind].asked > 0)
          .sort((a, b) => accuracyFor(player.stats, a) - accuracyFor(player.stats, b))[0];
        return <div className="history-player" key={index}>
          <div><strong>{player.name}</strong><span>{player.controller === 'human' ? '真人' : '電腦'}・{player.stats.asked} 題・首答 {accuracy}%</span></div>
          <Skills stats={player.stats} />
          {weak && accuracyFor(player.stats, weak) < 100 && <p>建議優先練習：{categoryLabels[weak]}。</p>}
          {!!player.stats.mistakes.length && <ul>{player.stats.mistakes.slice(0, 5).map(item => <li key={item.question.id}>{item.question.prompt} <small>答錯 {item.attempts} 次</small></li>)}</ul>}
        </div>;
      })}
    </details>)}
    <button className="button primary" onClick={onPractice}>練習錯題</button>
  </section>;
}

export function Practice({ mistakes, close, numeric, blocked, onMode }: {
  mistakes: Mistake[]; close(): void; numeric: boolean; blocked: boolean; onMode(): void;
}) {
  const pool = useRef(mistakes);
  const [index, setIndex] = useState(0);
  const [question, setQuestion] = useState(() => pool.current[0]?.question || makePracticeQuestion());
  const [attempts, setAttempts] = useState(0);
  const [solved, setSolved] = useState(false);
  useEffect(() => {
    if (!blocked && !solved) citySpeak(question.prompt);
  }, [question, blocked, solved]);
  function next() {
    const nextIndex = index + 1;
    setIndex(nextIndex);
    setAttempts(0);
    setSolved(false);
    setQuestion(pool.current[nextIndex]?.question || makePracticeQuestion());
  }
  return <section className="report-page practice-page">
    <div className="page-title"><div><h1>數學練習</h1><p>{index < pool.current.length ? '優先練習曾答錯的題目' : '生活情境練習'}・第 {index + 1} 題</p></div><button className="button" onClick={close}>回到設定</button></div>
    <QuestionCard key={question.id + '-' + index} question={question} attempts={attempts} numeric={numeric} disabled={solved || blocked}
      kind={question.kind === 'change' ? 'reward' : 'land'} onMode={onMode} answer={value => {
        if (solved || blocked) return;
        if (value === question.answer) { citySound('right'); setSolved(true); }
        else { citySound('wrong'); setAttempts(count => count + 1); }
      }} />
    {solved && <div className="practice-success"><b role="status">答對了！</b><button className="button primary" onClick={next}>下一題 →</button></div>}
  </section>;
}
