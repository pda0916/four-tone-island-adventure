import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  TILES, CHARACTERS, DISTRICTS, ITEMS, makeGame, reduceGame, computerAction, scoreGame,
  loadGame, itemAvailability, rentForLevel,
} from './model';
import type { GameAction, GameConfig, GameState, ItemId } from './model';
import { CityBoard } from './board';
import {
  type CityAudioSettings, defaultCityAudio, setCityAudio, startCityMusic, stopCityMusic,
  citySound, citySpeak, stopCitySpeech,
} from './audio';
import { Avatar, cityParkUrl, Dice, money, Popover, QuestionCard, readLocal, SceneIcon, writeLocal } from './ui';
import { controllers, gatherMistakes, Practice, Records, Results, Setup } from './pages';
import type { MatchReport, Session } from './pages';
import './city.css';

type View = 'setup' | 'game' | 'results' | 'practice' | 'records';
type Panel = 'rules' | 'settings' | 'tiles' | 'items' | 'end' | null;
type Preferences = { numeric: boolean; fast: boolean; audio: CityAudioSettings };
type RestAdapter = { isPlaying(): boolean; onLock(): void; onContinue(): void };
type RestWindow = Window & { gameRestSession?: RestAdapter; gameRest?: { blocked(): boolean } };
const restWindow = window as RestWindow;
const saveKey = 'dream-city:session:v1';
const reportKey = 'dream-city:reports:v1';
const preferenceKey = 'dream-city:preferences:v1';
const tierLabels = ['', '空地', '小房屋', '大型商店', '豪華商場'];
const phases: Record<GameState['phase'], string> = {
  roll: '擲骰子', moving: '走格子', question: '算一算', choice: '做決定', summary: '回合完成', finished: '遊戲結算',
};
const newId = () => globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2);

function restoreSession(): Session | null {
  const envelope = readLocal<Session | null>(saveKey, null);
  if (!envelope || typeof envelope.id !== 'string') return null;
  const state = loadGame(JSON.stringify(envelope.state));
  return state ? { id: envelope.id, state, revision: 0 } : null;
}

function ownerColor(state: GameState, index: number) {
  return CHARACTERS[state.players[index].character]?.color || '#38a5a5';
}

function App() {
  const [saved, setSaved] = useState<Session | null>(restoreSession);
  const [session, setSession] = useState<Session | null>(null);
  const live = useRef<Session | null>(null);
  const [reports, setReports] = useState<MatchReport[]>(() => readLocal(reportKey, []));
  const [settings, setSettings] = useState<Preferences>(() => readLocal(preferenceKey, { numeric: false, fast: false, audio: defaultCityAudio }));
  const [view, setView] = useState<View>('setup');
  const [panel, setPanel] = useState<Panel>(null);
  const [resting, setResting] = useState(false);
  const [selectedTile, setSelectedTile] = useState<number>(0);
  const [targetItem, setTargetItem] = useState<ItemId | null>(null);
  const [rolling, setRolling] = useState(false);
  const [flash, setFlash] = useState<{ mood: 'happy' | 'sad' | 'victory'; id: number } | undefined>();
  const [pendingConfirm, setPendingConfirm] = useState(false);
  const rollInProgress = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSpoken = useRef('');
  const activity = useRef(false);
  const state = session?.state;
  const player = state?.players[state.turn];
  const inGame = view === 'game' && Boolean(state && state.phase !== 'finished');
  const cpu = player?.controller !== 'human';
  activity.current = inGame && !panel || view === 'practice';

  useEffect(() => {
    const script = document.createElement('script');
    restWindow.gameRestSession = {
      isPlaying: () => activity.current,
      onLock: () => { setResting(true); stopCitySpeech(); stopCityMusic(); },
      onContinue: () => setResting(false),
    };
    script.src = './game-rest.js?v=5';
    script.onerror = () => {
      const fallback = document.createElement('script');
      fallback.src = './public/game-rest.js?v=5';
      document.head.append(fallback);
    };
    document.head.append(script);
  }, []);

  useEffect(() => {
    setCityAudio(settings.audio);
    writeLocal(preferenceKey, settings);
    if ((inGame || view === 'practice') && !resting && !panel) startCityMusic();
    else stopCityMusic();
    return () => stopCityMusic();
  }, [settings, inGame, view, resting, panel]);

  useEffect(() => {
    if (resting && rollInProgress.current !== null) {
      clearTimeout(rollInProgress.current);
      rollInProgress.current = null;
      setRolling(false);
    }
  }, [resting]);

  const soundFor = useCallback((previous: GameState, next: GameState, action: GameAction) => {
    if (action.type === 'answer') {
      const correct = previous.question?.answer === action.answer;
      citySound(correct ? 'right' : 'wrong');
      setFlash({ mood: correct ? 'happy' : 'sad', id: Date.now() });
    }
    if (action.type === 'useItem') citySound('item');
    if (next.phase === 'finished') citySound('victory');
    else if (next.effect && (next.effect !== previous.effect || action.type === 'choose' || action.type === 'move')) {
      const cue = next.effect === 'coin' ? 'cash' : next.effect === 'win' ? 'victory' : next.effect;
      citySound(cue);
    }
  }, []);

  function updateSession(record: Session) {
    live.current = record;
    setSession(record);
    setSaved(record);
    writeLocal(saveKey, record);
  }

  const mutate = useCallback((action: GameAction, revision?: number) => {
    const current = live.current;
    if (!current || (revision !== undefined && current.revision !== revision) || restWindow.gameRest?.blocked()) return;
    const previous = current.state;
    let next = reduceGame(previous, action);
    if (action.type === 'move') {
      // The board animates one whole path; commit that path exactly once at arrival.
      for (let step = 1; next.phase === 'moving' && step < 40; step++) {
        const moved = reduceGame(next, { type: 'move' });
        if (moved === next) break;
        next = moved;
      }
    }
    if (next === previous) return;
    const record = { ...current, state: next, revision: current.revision + 1 };
    updateSession(record);
    soundFor(previous, next, action);
    if (next.phase === 'finished') {
      setView('results');
      setPanel(null);
      const item = { id: current.id, date: new Date().toISOString(), rounds: next.round, rows: scoreGame(next) };
      setReports(list => {
        const history = [item, ...list.filter(report => report.id !== item.id)].slice(0, 20);
        writeLocal(reportKey, history);
        return history;
      });
      if (previous.players[previous.turn].controller === 'human') citySpeak('比賽結束囉，我們一起看看成績！');
    }
  }, [soundFor]);

  const tryAction = useCallback((action: GameAction, speed = false) => {
    if (restWindow.gameRest?.blocked()) return;
    if (action.type !== 'roll') {
      mutate(action);
      return;
    }
    const current = live.current;
    if (!current || current.state.phase !== 'roll' || rollInProgress.current !== null) return;
    citySound('dice');
    setRolling(true);
    rollInProgress.current = setTimeout(() => {
      rollInProgress.current = null;
      setRolling(false);
      mutate(action, current.revision);
    }, speed ? 180 : 430);
  }, [mutate]);

  useEffect(() => {
    if (!inGame || resting || panel || !state || player?.controller === 'human' || state.phase === 'moving' || rolling) return;
    const task = setTimeout(() => {
      const current = live.current;
      if (!current || current.state !== state || restWindow.gameRest?.blocked()) return;
      const action = computerAction(state);
      if (action) tryAction(action, settings.fast);
    }, settings.fast ? 135 : state.phase === 'question' ? 750 : 390);
    return () => clearTimeout(task);
  }, [inGame, resting, panel, state, player?.controller, rolling, settings.fast, tryAction]);

  const resolveMove = useCallback((revision: number) => mutate({ type: 'move' }, revision), [mutate]);
  useEffect(() => {
    if (!inGame || resting || !session || state?.phase !== 'moving') return;
    // Let a match proceed if the graphics context is unavailable.
    const delay = Math.abs(state.moves) * (cpu && settings.fast ? 180 : 340) + 1050;
    const fallback = setTimeout(() => resolveMove(session.revision), delay);
    return () => clearTimeout(fallback);
  }, [inGame, resting, session, state, cpu, settings.fast, resolveMove]);

  useEffect(() => {
    if (!inGame || resting || panel || !state || state.phase !== 'question' || !state.question || cpu) return;
    const key = session?.id + ':' + state.round + ':' + state.turn + ':' + state.question.id;
    if (lastSpoken.current !== key) {
      lastSpoken.current = key;
      citySpeak(state.question.prompt);
    }
  }, [inGame, resting, panel, state, cpu, session?.id]);

  function enter(record: Session) {
    if (restWindow.gameRest?.blocked()) return;
    setPanel(null);
    setFlash(undefined);
    setRolling(false);
    lastSpoken.current = '';
    updateSession(record);
    setView(record.state.phase === 'finished' ? 'results' : 'game');
    setCityAudio(settings.audio);
    startCityMusic();
    const first = record.state.players[record.state.turn];
    if (record.state.phase === 'roll' && first.controller === 'human') citySpeak('輪到你了，請擲骰子。');
  }

  function returnSetup() {
    if (rollInProgress.current !== null) clearTimeout(rollInProgress.current);
    rollInProgress.current = null;
    setRolling(false);
    setPanel(null);
    setPendingConfirm(false);
    setView('setup');
    stopCitySpeech();
  }

  function startConfig(config: GameConfig) {
    if (saved && saved.state.phase !== 'finished' && !pendingConfirm) {
      setPendingConfirm(true);
      return;
    }
    setPendingConfirm(false);
    enter({ id: newId(), state: makeGame(config), revision: 0 });
  }

  function toggleAudio(key: keyof CityAudioSettings) {
    const audio = { ...settings.audio, [key]: !settings.audio[key] };
    setCityAudio(audio);
    if (audio.music && (inGame || view === 'practice')) startCityMusic();
    setSettings({ ...settings, audio });
  }

  const openPanel = (name: Panel) => { setTargetItem(null); setPanel(name); };
  const setAnswerMode = () => setSettings(previous => ({ ...previous, numeric: !previous.numeric }));
  const boardTiles = useMemo(() => TILES.map((tile, index) => ({
    ...tile, region: tile.district, ownerId: state?.properties[index]?.owner, level: state?.properties[index]?.level,
  })), [state?.properties]);
  const boardPlayers = state?.players.map((value, id) => ({
    id, name: value.name, character: value.character, color: ownerColor(state, id), position: value.position,
  })) || [];
  const allMistakes = view === 'practice' ? gatherMistakes(reports, session?.state || saved?.state) : [];
  const moving = state?.phase === 'moving' && session && player
    ? { playerId: state.turn, from: player.position, steps: state.moves, key: session.revision }
    : undefined;

  return <div className="city-app" style={{ '--city-art': 'url("' + cityParkUrl + '")' } as React.CSSProperties}>
    <header className="city-nav">
      <a className="lobby-link" href="./index.html"><span aria-hidden="true">←</span> 遊戲大廳</a>
      <div className="city-brand">數學大富翁<span>夢想城市</span></div>
      <nav aria-label="城市功能">
        <button className="button icon-button" onClick={() => openPanel('rules')}>玩法</button>
        <button className="button icon-button" onClick={() => openPanel('settings')}>設定</button>
      </nav>
    </header>
    <main className={'city-main view-' + view}>
      {view === 'setup' && <Setup saved={saved} onResume={() => saved && enter(saved)} start={startConfig} confirm={pendingConfirm}
        onRecords={() => setView('records')} onPractice={() => setView('practice')} />}
      {view === 'practice' && <Practice mistakes={allMistakes} close={returnSetup} numeric={settings.numeric} onMode={setAnswerMode} blocked={resting} />}
      {view === 'records' && <Records reports={reports} close={returnSetup} onPractice={() => setView('practice')} />}
      {view === 'results' && state && <Results state={state} restart={() => enter({ id: newId(), state: makeGame(state.settings), revision: 0 })}
        close={returnSetup} onPractice={() => setView('practice')} />}
      {view === 'game' && state && player && session && <>
        <section className="players-bar" aria-label="遊戲玩家">
          {state.players.map((entry, index) => <div className={'player-card' + (state.turn === index ? ' turn-active' : '')} key={index} style={{ '--player-color': ownerColor(state, index) } as React.CSSProperties}>
            <Avatar character={entry.character} />
            <div className="player-info"><strong>{entry.name}</strong><span>{money(entry.cash)} <b title="學習星星">★ {entry.stats.stars}</b></span></div>
            {state.turn === index && <span className="turn-indicator">本回合</span>}
          </div>)}
        </section>
        <div className="play-layout">
          <section className="game-map" aria-label="夢想城市地圖">
            <CityBoard tiles={boardTiles} players={boardPlayers} activePlayerId={state.turn}
              moving={moving} celebration={flash?.id} mood={flash?.mood} paused={resting} fast={cpu && settings.fast}
              onArrive={moving ? () => resolveMove(moving.key) : undefined}
              onInspect={index => { setSelectedTile(index); openPanel('tiles'); }} />
            <div className="map-tools">
              <button className="button icon-button" onClick={() => { setSelectedTile(player.position); openPanel('tiles'); }}>土地圖鑑</button>
              <button className="button icon-button" onClick={() => openPanel('items')}>道具背包</button>
              <button className="button icon-button" onClick={() => openPanel('end')}>離開<span className="nav-extra">或結算</span></button>
            </div>
          </section>
          <section className={'turn-panel phase-' + state.phase} aria-label="回合操作">
            <div className="turn-kicker"><span>第 {state.round}{state.settings.rounds ? '／' + state.settings.rounds : ''} 回合</span><span>{phases[state.phase]}</span></div>
            <div className="turn-player">
              <div><h1>{player.name}</h1><p>{TILES[player.position]?.name || '夢想城市'}</p></div>
              <div className="dice-row" aria-label="骰子">{(state.dice.length ? state.dice : [1]).map((value, i) => <Dice key={i} value={value} rolling={rolling} />)}</div>
            </div>
            {cpu && <div className="computer-strip"><span>{controllers.find(c => c.value === player.controller)?.label}回合</span>
              <button className="link-button" onClick={() => setSettings(previous => ({ ...previous, fast: !previous.fast }))}>{settings.fast ? '恢復速度' : '加快電腦'}</button>
            </div>}
            {state.phase === 'roll' && <>
              <p className="turn-message" role="status">{state.message || '擲骰子出發吧！'}</p>
              <button className="button primary roll-button" disabled={cpu || rolling || resting} onClick={() => tryAction({ type: 'roll' })}>{rolling ? '擲骰中…' : '擲骰子'}</button>
            </>}
            {state.phase === 'moving' && <p className="turn-message" role="status">跟著棋子走 {Math.abs(state.moves)} 格。</p>}
            {state.phase === 'question' && state.question && <>
              {state.event && <div className={'event-context event-' + (state.effect || 'land')}><strong>{state.event.title}</strong><span>{state.event.description}</span></div>}
              <QuestionCard key={state.round + ':' + state.turn + ':' + state.question.id} question={state.question} attempts={state.attempts}
                answer={n => tryAction({ type: 'answer', answer: n })} numeric={settings.numeric} cpu={cpu} disabled={resting} onMode={setAnswerMode}
                kind={TILES[player.position]?.kind || 'land'} />
            </>}
            {state.phase === 'choice' && state.event && <div className={'transaction event-' + (state.effect || 'land')}>
              <SceneIcon kind={state.effect || TILES[player.position]?.kind || 'land'} />
              <h2>{state.event.title}</h2><p>{state.event.description}</p>
              <div className="transaction-options">{state.event.options.map((option, i) =>
                <button className={'button ' + (i === 0 ? 'primary' : '')} key={option.id} disabled={option.disabled || cpu || resting}
                  onClick={() => tryAction({ type: 'choose', id: option.id })}>
                  {option.title}{option.price !== undefined && <span>{money(option.price)}</span>}
                </button>)}</div>
            </div>}
            {state.phase === 'summary' && <div className={'transaction event-' + (state.effect || 'coin')} role="status">
              <SceneIcon kind={state.effect || 'coin'} />
              <h2>{state.event?.title || '完成回合'}</h2><p>{state.message}</p>
              <button className="button primary next-button" disabled={cpu || resting} onClick={() => tryAction({ type: 'next' })}>換下一位 →</button>
            </div>}
            {!!state.history.length && <details className="turn-log"><summary>回合紀錄</summary><ol>{state.history.slice(-5).reverse().map((line, i) => <li key={i}>{line}</li>)}</ol></details>}
          </section>
        </div>
      </>}
    </main>
    {panel === 'rules' && <Popover title="遊戲玩法" onClose={() => setPanel(null)}><ol className="rules-list">
      <li><b>擲骰出發</b>。輪到自己的角色時擲骰，按點數走格。</li>
      <li><b>每次抵達都算一題</b>。可以聽題目、看金幣提示，也可以自己輸入答案。</li>
      <li><b>買地、蓋房、收租</b>。通過題目後才能做交易。選擇保留現金或把城市蓋大。</li>
      <li><b>比資產，也比答題</b>。最後同時頒發大富翁冠軍和數學冠軍。</li>
    </ol></Popover>}
    {panel === 'settings' && <Popover title="遊戲設定" onClose={() => setPanel(null)}>
      <div className="setting-list">
        {([{ key: 'music', label: '背景音樂' }, { key: 'effects', label: '遊戲音效' }, { key: 'voice', label: '中文朗讀' }] as const).map(option =>
          <label key={option.key}>{option.label}<input type="checkbox" checked={settings.audio[option.key]} onChange={() => toggleAudio(option.key)} /></label>)}
        <label>使用數字輸入<input type="checkbox" checked={settings.numeric} onChange={setAnswerMode} /></label>
        <label>加快電腦回合<input type="checkbox" checked={settings.fast} onChange={() => setSettings(previous => ({ ...previous, fast: !previous.fast }))} /></label>
      </div>
    </Popover>}
    {panel === 'tiles' && state && <Popover title="土地圖鑑" onClose={() => setPanel(null)} className="tile-popover">
      <label className="tile-select">選擇格子<select value={selectedTile} onChange={event => setSelectedTile(Number(event.target.value))}>
        {TILES.map((tile, index) => <option key={tile.id} value={index}>{index + 1}．{tile.name}</option>)}
      </select></label>
      <TileFacts state={state} index={selectedTile} />
      <ul className="tile-index">{TILES.filter(tile => tile.kind === 'land').map(tile => {
        const property = state.properties[tile.id];
        return <li key={tile.id}><button className={'button' + (selectedTile === tile.id ? ' selected' : '')} onClick={() => setSelectedTile(tile.id)}>{tile.name}
          <small>{property ? state.players[property.owner]?.name + '・' + tierLabels[property.level] : money(tile.price)}</small></button></li>;
      })}</ul>
    </Popover>}
    {panel === 'items' && state && player && <Popover title="道具背包" onClose={() => setPanel(null)}>
      {!Object.values(player.inventory).some(count => count > 0) && <p>目前沒有道具。可以從卡片事件取得，或在道具商店購買。</p>}
      <ul className="inventory">{(Object.entries(ITEMS) as [ItemId, typeof ITEMS[ItemId]][]).map(([id, item]) => {
        const count = player.inventory[id] || 0;
        if (!count) return null;
        const availability = itemAvailability(state, id);
        return <li key={id}>
          <div><strong>{item.name} × {count}</strong><p>{item.description}</p>{!availability.available && <small>{availability.reason}</small>}</div>
          <button className="button" disabled={!availability.available || cpu || resting} onClick={() => {
            if (availability.values?.length) setTargetItem(id);
            else { tryAction({ type: 'useItem', item: id }); setPanel(null); }
          }}>使用</button>
        </li>;
      })}</ul>
      {targetItem && <div className="item-target"><b>{ITEMS[targetItem].name}</b>
        <div className="target-grid">{itemAvailability(state, targetItem).values?.map(value =>
          <button className="button" key={value} onClick={() => { tryAction({ type: 'useItem', item: targetItem, value }); setPanel(null); setTargetItem(null); }}>
            {ITEMS[targetItem].target === 'tile' ? TILES[value]?.name : value + ' 點'}
          </button>)}</div>
      </div>}
    </Popover>}
    {panel === 'end' && <Popover title="離開這一局？" onClose={() => setPanel(null)}>
      <p>進度已儲存，可以回到設定頁，下次再接著玩。</p>
      <div className="dialog-actions">
        <button className="button primary" onClick={returnSetup}>儲存並返回</button>
        <button className="button" onClick={() => mutate({ type: 'finish' })}>現在結算</button>
        <button className="button" onClick={() => setPanel(null)}>繼續遊戲</button>
      </div>
    </Popover>}
  </div>;
}

function TileFacts({ state, index }: { state: GameState; index: number }) {
  const tile = TILES[index];
  const property = state.properties[index];
  if (!tile) return null;
  return <div className="tile-facts">
    <SceneIcon kind={tile.kind} />
    <div><strong>{tile.name}</strong><span>{DISTRICTS[tile.district] || '夢想城市'}</span></div>
    {tile.kind === 'land' && <dl>
      <dt>地價</dt><dd>{money(tile.price)}</dd>
      <dt>擁有者</dt><dd>{property ? state.players[property.owner]?.name : '無人購買'}</dd>
      <dt>建築</dt><dd>{property ? 'Lv.' + property.level + '・' + tierLabels[property.level] : '待購土地'}</dd>
      <dt>租金</dt><dd>{money(rentForLevel(property?.level || 1))}</dd>
    </dl>}
  </div>;
}

const root = document.getElementById('city-root');
if (!root) throw new Error('Missing game root');
createRoot(root).render(<App />);
