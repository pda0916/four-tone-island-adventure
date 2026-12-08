export interface CityAudioSettings {
  music: boolean;
  effects: boolean;
  voice: boolean;
}

type Cue = 'dice' | 'step' | 'right' | 'wrong' | 'cash' | 'pay' | 'build' | 'card' | 'chest' | 'wheel' | 'victory' | 'item';
type Note = readonly [frequency: number, duration: number, delay?: number, wave?: OscillatorType];

export const defaultCityAudio: CityAudioSettings = { music: true, effects: true, voice: true };
let settings = defaultCityAudio;
let context: AudioContext | undefined;
let musicTimer: ReturnType<typeof setInterval> | undefined;
let musicRequested = false;
let beat = 0;

function audioContext() {
  const SafariWindow = window as Window & { webkitAudioContext?: typeof AudioContext };
  const Audio = window.AudioContext ?? SafariWindow.webkitAudioContext;
  if (!Audio) return undefined;
  try {
    context ??= new Audio();
    if (context.state === 'suspended') void context.resume().catch(() => {});
    return context;
  } catch { return undefined; }
}

function note(audio: AudioContext, shape: Note, volume: number) {
  const [frequency, duration, delay = 0, wave = 'sine'] = shape;
  const time = audio.currentTime + delay;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = wave;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(.0001, time);
  gain.gain.exponentialRampToValueAtTime(volume, time + .018);
  gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(time);
  oscillator.stop(time + duration + .02);
}

const sounds: Record<Cue, readonly Note[]> = {
  dice: [[210, .06, 0, 'triangle'], [294, .08, .11, 'triangle'], [392, .12, .23]],
  step: [[240, .07, 0, 'triangle']],
  right: [[523, .15], [659, .18, .08], [784, .25, .16]],
  wrong: [[294, .14], [245, .2, .12]],
  cash: [[784, .1], [1047, .18, .07]],
  pay: [[494, .11], [349, .16, .075]],
  build: [[262, .13, 0, 'triangle'], [392, .18, .08, 'triangle'], [523, .24, .16]],
  card: [[392, .09], [494, .14, .1]],
  chest: [[523, .13], [659, .18, .1], [1047, .33, .21]],
  wheel: [[392, .05], [440, .05, .1], [523, .25, .23]],
  victory: [[523, .22], [659, .22, .17], [784, .24, .34], [1047, .48, .55]],
  item: [[440, .1], [622, .18, .08], [831, .25, .15]]
};

export function citySound(cue: Cue) {
  if (!settings.effects) return;
  const audio = audioContext();
  if (!audio) return;
  for (const shape of sounds[cue]) note(audio, shape, cue === 'step' ? .027 : .09);
}

const melody = [523, 659, 784, 659, 587, 698, 880, 698, 659, 784, 988, 784, 587, 698, 784, 523];
const bass = [131, 147, 165, 196];

function syncMusic() {
  if (!musicRequested || !settings.music) {
    clearInterval(musicTimer);
    musicTimer = undefined;
    return;
  }
  if (musicTimer) return;
  const audio = audioContext();
  if (!audio) return;
  musicTimer = setInterval(() => {
    if (document.hidden || audio.state !== 'running') return;
    const step = beat++ % melody.length;
    note(audio, [melody[step], .32, 0, 'triangle'], .028);
    if (step % 4 === 0) note(audio, [bass[Math.floor(step / 4)], .6], .03);
  }, 390);
}

export function setCityAudio(next: CityAudioSettings) {
  settings = { ...next };
  if (!settings.voice) stopCitySpeech();
  syncMusic();
}

export function startCityMusic() {
  musicRequested = true;
  syncMusic();
}

export function stopCityMusic() {
  musicRequested = false;
  syncMusic();
}

export function stopCitySpeech() {
  try { window.speechSynthesis?.cancel(); } catch { /* speech may be disabled */ }
}

export function citySpeak(text: string) {
  if (!settings.voice || !text || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
  try {
    stopCitySpeech();
    const spoken = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find(option => /^zh[-_]TW/i.test(option.lang));
    if (voice) spoken.voice = voice;
    spoken.lang = 'zh-TW';
    spoken.rate = .88;
    window.speechSynthesis.speak(spoken);
  } catch { /* the question stays visible when the device cannot speak */ }
}
