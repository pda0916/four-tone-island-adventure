import React, { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { CHARACTERS } from './model';
import type { Question, QuestionKind } from './model';
import { citySpeak } from './audio';

export const cityAssetBase = document.documentElement.dataset.cityAssetBase ?? './dream-city/';
export const cityParkUrl = cityAssetBase + 'city-park.webp';
const charactersUrl = cityAssetBase + 'city-characters.webp';
export const money = (amount: number) => amount.toLocaleString('zh-TW') + ' 元';
export const categories: QuestionKind[] = ['addition', 'subtraction', 'change'];
export const categoryLabels: Record<QuestionKind, string> = { addition: '加法', subtraction: '減法', change: '找零' };

export function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : fallback;
  } catch { return fallback; }
}
export function writeLocal(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

export function Avatar({ character }: { character: number }) {
  return <span className="city-avatar" aria-hidden="true" style={{
    backgroundColor: CHARACTERS[character]?.color || '#38a5a5',
    backgroundImage: 'url("' + charactersUrl + '")',
    backgroundPosition: (character % 4) * (100 / 3) + '% ' + Math.floor(character / 4) * 100 + '%',
  }} />;
}

export function Dice({ value, rolling }: { value: number; rolling: boolean }) {
  const pips = [[4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]][value - 1] || [4];
  return <span className={'city-die' + (rolling ? ' city-die-rolling' : '')} aria-label={value + ' 點'}>
    {Array.from({ length: 9 }, (_, i) => <i className={pips.includes(i) ? 'pip' : ''} key={i} />)}
  </span>;
}

export function SceneIcon({ kind }: { kind: string }) {
  if (kind === 'land' || kind === 'build') {
    return <svg viewBox="0 0 90 72" aria-hidden="true">
      <path fill="#8ebf81" d="m10 57 34-16 36 16-36 14Z" /><path fill="#ffd27b" d="M24 31h42v26H24z" />
      <path fill="#e6a24e" d="M54 31h12v26H54z" /><path fill="#cb667b" d="m17 32 28-24 28 24Z" />
      <path fill="#a74b67" d="m45 8 28 24H58Z" /><path fill="#85d9e7" d="M29 37h10v10H29zm22 0h10v10H51z" />
      <path fill="#724965" d="M42 43h9v14h-9z" />
    </svg>;
  }
  if (kind === 'chance' || kind === 'fate' || kind === 'card') {
    return <svg viewBox="0 0 90 72" aria-hidden="true">
      <rect x="21" y="10" width="40" height="52" rx="8" fill="#7f6bc2" transform="rotate(-13 43 36)" />
      <rect x="33" y="9" width="40" height="52" rx="8" fill="#f7bc66" transform="rotate(12 52 36)" />
      <path fill="#fff4c9" d="m52 18 4 10 11 2-8 7 2 11-9-6-10 6 2-11-8-7 11-2Z" />
    </svg>;
  }
  return <svg viewBox="0 0 90 72" aria-hidden="true">
    <ellipse cx="46" cy="61" rx="30" ry="8" fill="#83a5bd" opacity=".37" />
    <path fill="#cf7967" d="M19 34h51v23q0 5-5 5H24q-5 0-5-5Z" /><path fill="#f7ad6a" d="M19 34v-4q0-17 14-17h23q14 0 14 17v4Z" />
    <path fill="#f7d376" d="M25 14h6v48h-6zm33 0h6v48h-6z" /><rect x="37" y="29" width="16" height="16" rx="4" fill="#ffeaa2" />
    <path fill="#ad6e42" d="M43 34h4v7h-4z" /><path fill="#fff0a1" d="m77 5 2 5 6 2-6 2-2 6-2-6-5-2 5-2Z" />
  </svg>;
}

function QuestionHelp({ question, reveal }: { question: Question; reveal: boolean }) {
  return <div className="question-help" aria-label="算式提示">
    <p className="help-lead">每枚金幣是 10 元</p>
    <div className="coin-groups">{question.numbers.map((amount, index) => <div className="coin-group" key={index}>
      <b>{amount} 元</b><span aria-hidden="true">{amount === 0 ? <i className="empty-coin">0</i> : Array.from({ length: amount / 10 }, (_, coin) => <i key={coin}>10</i>)}</span>
    </div>)}</div>
    <div className="number-line" aria-label="從 0 到 100 的數線">
      {Array.from({ length: 11 }, (_, i) => <span key={i} className={question.numbers.includes(i * 10) ? 'marked' : ''}>{i * 10}</span>)}
    </div>
    {reveal && <p className="explanation">{question.explanation}</p>}
  </div>;
}

export function QuestionCard({ question, attempts, answer, numeric, cpu, disabled, kind, onMode }: {
  question: Question; attempts: number; answer(n: number): void; numeric: boolean;
  cpu?: boolean; disabled?: boolean; kind: string; onMode(): void;
}) {
  const [value, setValue] = useState('');
  const [feedback, setFeedback] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const canAnswer = !cpu && !disabled;
  function submit(event: FormEvent) {
    event.preventDefault();
    const text = value.trim().replace(/[０-９]/g, digit => String(digit.charCodeAt(0) - 0xff10));
    if (!canAnswer) return;
    if (!/^\d{1,3}$/.test(text) || Number(text) > 100) { setFeedback(true); return; }
    answer(Number(text));
    setFeedback(false);
    setValue('');
  }
  return <div className={'question-card' + (attempts ? ' question-card-retry' : '')}>
    <div className="question-heading">
      <SceneIcon kind={kind} />
      <span className="chip">{categoryLabels[question.kind]}</span>
      <button className="button icon-button" disabled={disabled} title="再聽題目" aria-label="再聽題目" onClick={() => citySpeak(question.prompt)}>聲音 ↻</button>
    </div>
    <h2>{question.prompt}</h2>
    {attempts > 0 && <p className="encouragement" role="status">{attempts >= 3 ? '我們一起看步驟，再試一次。' : '沒關係，慢慢算，再試一次！'}</p>}
    {numeric && !cpu ? <form className="numeric-answer" onSubmit={submit}>
      <input aria-label="數字答案" inputMode="numeric" autoComplete="off" value={value} maxLength={5} placeholder="輸入答案"
        disabled={!canAnswer} onChange={event => { setValue(event.target.value); setFeedback(false); }} />
      <button className="button primary" disabled={!canAnswer}>送出</button>
      {feedback && <p role="status">請輸入 0 到 100 之間的數字。</p>}
    </form> : <div className="answer-grid">
      {question.choices.map(choice => <button className={'button answer-button' + (attempts >= 3 && choice === question.answer ? ' guided' : '')}
        type="button" key={choice} aria-label={'答案 ' + choice + ' 元'}
        disabled={!canAnswer} onClick={() => answer(choice)}>{choice}<small> 元</small></button>)}
    </div>}
    {!cpu && <div className="answer-tools">
      <button className="link-button" onClick={() => setShowHelp(!showHelp)}>{showHelp ? '收起金幣提示' : '看金幣提示'}</button>
      <button className="link-button" onClick={onMode}>{numeric ? '切換為選答案' : '自己輸入答案'}</button>
    </div>}
    {(showHelp || attempts >= 2) && <QuestionHelp question={question} reveal={attempts >= 3} />}
  </div>;
}

export function Popover({ title, onClose, children, className = '' }: { title: string; onClose(): void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  return <dialog ref={ref} className={'city-popover ' + className} onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="popover-heading"><h2>{title}</h2><button className="button icon-button" aria-label="關閉" onClick={onClose}>×</button></div>
    {children}
  </dialog>;
}
