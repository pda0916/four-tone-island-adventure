(() => {
  const key = 'allGamesRest:v1';
  const limit = 30 * 60 * 1000;
  const breakDuration = 10 * 60 * 1000;
  const taipeiDay = () => new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());
  const blank = () => ({ played: 0, countedThrough: 0, until: 0, day: taipeiDay() });
  const game = window.gameRestSession || {};

  function readStored(name) {
    try { return JSON.parse(localStorage.getItem(name)); }
    catch { return null; }
  }

  function initialState() {
    const shared = readStored(key);
    if (shared?.day === taipeiDay()) return shared;
    return blank();
  }

  let state = initialState();
  let lastTick = Date.now();
  let wasPlaying = false;
  let pageVisible = !document.hidden;
  let locked = false;

  function save(next) {
    state = { ...next, day: taipeiDay() };
    try { localStorage.setItem(key, JSON.stringify(state)); } catch {}
  }
  save(state);

  const dialog = document.createElement('dialog');
  dialog.id = 'sharedGameRest';
  dialog.setAttribute('aria-labelledby', 'sharedGameRestTitle');
  dialog.innerHTML = `
    <h2 id="sharedGameRestTitle">休息一下吧！</h2>
    <p>你已經玩了 30 分鐘。休息 10 分鐘，可以喝口水、看看遠方。倒數結束後，按「繼續遊戲」就能再玩。</p>
    <p class="rest-time" role="timer"></p>
    <div class="rest-buttons">
      <button type="button" data-rest-listen>🔊 再聽一次</button>
      <button type="button" data-rest-continue disabled>繼續遊戲</button>
    </div>
    <button class="rest-challenge" type="button" data-rest-challenge aria-expanded="false" aria-controls="restAddition">挑戰三位數加法</button>
    <form id="restAddition" hidden>
      <label class="rest-equation" for="restAnswer"></label>
      <div class="rest-buttons">
        <input id="restAnswer" type="text" inputmode="numeric" autocomplete="off" maxlength="12" required placeholder="輸入答案">
        <button type="submit">送出答案</button>
      </div>
      <p class="rest-feedback" role="status"></p>
    </form>
  `;
  const style = document.createElement('style');
  style.textContent = `
    #sharedPlayCountdown{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;white-space:nowrap;font:700 12px/1.3 system-ui;color:#e7f3df;background:#233f49;border:1px solid #9bc0aa88;border-radius:8px;padding:5px 7px;font-variant-numeric:tabular-nums;pointer-events:none;margin-left:0;max-width:100%}
    #sharedPlayCountdown.time-low{color:#ffe4a2;border-color:#e7bd68}
    #sharedPlayCountdown[hidden]{display:none!important}
    #sharedGameRest { color:#253b50; background:#fff6dc; border:4px solid #edb64f; border-radius:22px; padding:22px; text-align:center; width:min(330px,calc(100% - 36px)); max-width:100%; box-shadow:0 10px 40px #0006; }
    #sharedGameRest::backdrop { background:#152635bd; }
    #sharedGameRest h2 { margin:0 0 12px; }
    #sharedGameRest .rest-time { font-size:24px; font-weight:800; font-variant-numeric:tabular-nums; }
    #sharedGameRest .rest-buttons { display:flex; gap:8px; justify-content:center; flex-wrap:wrap; }
    #sharedGameRest button { color:#3b290e; background:#ffd77e; border:0; border-radius:10px; padding:9px 16px; font:inherit; font-weight:800; min-height:44px; }
    #sharedGameRest button:disabled { opacity:.5; }
    #sharedGameRest .rest-challenge { margin-top:12px; background:#f2e5bf; }
    #sharedGameRest .rest-equation { display:block; margin:10px 0 6px; font-size:20px; font-weight:800; }
    #sharedGameRest input { width:112px; padding:8px; color:#253b50; background:#fffdf5; border:2px solid #947c4d; border-radius:8px; text-align:center; font-size:17px; }
    #sharedGameRest .rest-feedback { margin:6px 0 0; color:#9a342c; }
  `;
  document.head.append(style);
  document.body.append(dialog);
  const playTimer=document.createElement('span');
  playTimer.id='sharedPlayCountdown';playTimer.setAttribute('role','timer');playTimer.setAttribute('aria-label','剩餘遊玩時間');
  function updatePlayTimer(now){
    const gameHud=document.querySelector('#app .hudfoot')||document.querySelector('main > .hud')||document.querySelector('main > .bar')||document.querySelector('main > .top')||document.querySelector('main > header');
    const host=gameHud||document.querySelector('#app')||document.querySelector('main');
    playTimer.hidden=!gameHud;
    if(host&&playTimer.parentElement!==host)host.append(playTimer);
    const resting=state.until>now;
    const seconds=Math.max(0,Math.ceil((resting?state.until-now:limit-state.played)/1000));
    const text=(resting?'休息 ':'⏳ 剩餘 ')+String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
    if(playTimer.textContent!==text)playTimer.textContent=text;
    playTimer.classList.toggle('time-low',!resting&&seconds<=300);
  }
  const timer = dialog.querySelector('.rest-time');
  const continueButton = dialog.querySelector('[data-rest-continue]');
  const listenButton = dialog.querySelector('[data-rest-listen]');
  const challengeButton = dialog.querySelector('[data-rest-challenge]');
  const addition = dialog.querySelector('#restAddition');
  const answerInput = dialog.querySelector('#restAnswer');
  const equation = addition.querySelector('.rest-equation');
  const feedback = addition.querySelector('.rest-feedback');
  let problem;
  const speech = window.speechSynthesis;
  const canSpeak = Boolean(speech && window.SpeechSynthesisUtterance);
  listenButton.hidden = !canSpeak;
  let finishAnnounced = false;

  function sayRest(text) {
    if (!canSpeak) return;
    try {
      const message = new SpeechSynthesisUtterance(text);
      const voice = speech.getVoices().find(option => /^zh[-_]TW/i.test(option.lang));
      if (voice) message.voice = voice;
      message.lang = 'zh-TW';
      message.rate = .86;
      speech.cancel();
      speech.speak(message);
    } catch {}
  }

  const restIntro = '休息一下吧！你已經玩了三十分鐘。等倒數結束，就能繼續遊戲。也可以挑戰三位數加法，答對就能提前繼續。';
  const restFinished = '休息時間到了！按繼續遊戲，就可以再玩囉。';
  const speakProblem = () => sayRest(`請問 ${problem.left} 加 ${problem.right} 等於多少？`);
  listenButton.onclick = () => {
    if (Date.now() >= state.until) sayRest(restFinished);
    else if (problem && !addition.hidden) speakProblem();
    else sayRest(restIntro);
  };
  challengeButton.onclick = () => {
    if (state.until <= Date.now()) return;
    if (!problem) {
      const left = 100 + Math.floor(Math.random() * 801);
      const right = 100 + Math.floor(Math.random() * (901 - left));
      problem = { left, right };
      equation.textContent = `${problem.left} ＋ ${problem.right} ＝ ？`;
    }
    addition.hidden = false;
    challengeButton.setAttribute('aria-expanded', 'true');
    answerInput.focus();
    speakProblem();
  };

  addition.onsubmit = event => {
    event.preventDefault();
    if (!locked || !problem || addition.hidden) return;
    const text = answerInput.value.trim().replace(/[０-９]/g, digit =>
      String(digit.charCodeAt(0) - '０'.charCodeAt(0)));
    if (!/^\d{1,4}$/.test(text) || Number(text) !== problem.left + problem.right) {
      feedback.textContent = '再算一次，答對就能繼續。';
      answerInput.select();
      sayRest('再算一次，答對就能繼續。');
      return;
    }
    resumePlay();
  };
  dialog.addEventListener('cancel', event => event.preventDefault());
  dialog.addEventListener('keydown', event => event.stopPropagation());
  window.addEventListener('keydown', event => {
    if (locked && !dialog.contains(event.target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  function render(now) {
    updatePlayTimer(now);
    if (state.until > now) {
      if (!locked) {
        locked = true;
        finishAnnounced = false;
        problem = undefined;
        addition.hidden = true;
        challengeButton.hidden = false;
        challengeButton.setAttribute('aria-expanded', 'false');
        answerInput.value = '';
        feedback.textContent = '';
        game.onLock?.();
        dialog.showModal();
        sayRest(restIntro);
      }
      const remaining = Math.ceil((state.until - now) / 1000);
      timer.textContent = `休息倒數 ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`;
      continueButton.disabled = true;
    } else if (locked) {
      timer.textContent = '休息時間到了！';
      continueButton.disabled = false;
      addition.hidden = true;
      challengeButton.hidden = true;
      if (!finishAnnounced && pageVisible) {
        finishAnnounced = true;
        sayRest(restFinished);
      }
    }
  }

  function update() {
    const now = Date.now();
    const stored = readStored(key);
    if (stored?.day !== taipeiDay()) {
      state = blank();
      save(state);
      lastTick = now;
      wasPlaying = false;
      if (locked) {
        locked = false;
        dialog.close();
        try { game.onContinue?.(); } catch {}
      }
    } else state = stored;
    if (state.until && state.until <= now) save(blank());
    if (wasPlaying && !state.until && !locked) {
      // Overlapping visible tabs can only count each moment once.
      const from = Math.max(lastTick, state.countedThrough, now - 1000);
      if (now > from) {
        const played = state.played + now - from;
        save({ played, countedThrough: now, until: played >= limit ? now + breakDuration : 0 });
      }
    }
    lastTick = now;
    render(now);
    wasPlaying = pageVisible && !locked && Boolean(game.isPlaying?.());
  }

  function resumePlay() {
    save(blank());
    lastTick = Date.now();
    wasPlaying = false;
    locked = false;
    dialog.close();
    try { if (canSpeak) speech.cancel(); } catch {}
    try { game.onContinue?.(); }
    finally { update(); }
  }
  continueButton.onclick = () => {
    update();
    if (!locked || state.until > Date.now()) return;
    resumePlay();
  };
  window.gameRest = { blocked: () => locked || state.until > Date.now() };
  window.addEventListener('storage', event => {
    if (event.key !== key) return;
    const stored = readStored(key);
    state = stored?.day === taipeiDay() ? stored : blank();
    if (locked && state.until <= Date.now()) {
      locked = false;
      dialog.close();
      try { game.onContinue?.(); } catch {}
    }
    render(Date.now());
  });
  document.addEventListener('visibilitychange', () => {
    pageVisible = !document.hidden;
    update();
  });
  window.addEventListener('pagehide', () => {
    pageVisible = false;
    update();
  });
  window.addEventListener('pageshow', () => {
    pageVisible = !document.hidden;
    update();
  });
  update();
  setInterval(update, 250);
})();
