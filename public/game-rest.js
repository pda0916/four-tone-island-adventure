(() => {
  const key = 'allGamesRest:v1';
  const limit = 30 * 60 * 1000;
  const breakDuration = 10 * 60 * 1000;
  const blank = () => ({ played: 0, countedThrough: 0, until: 0 });
  const game = window.gameRestSession || {};

  function readStored(name) {
    try { return JSON.parse(localStorage.getItem(name)); }
    catch { return null; }
  }

  function initialState() {
    const shared = readStored(key);
    if (shared) return shared;
    const previous = readStored('mathHeroRest:v1');
    if (!previous || (previous.restUntil && previous.restUntil <= Date.now())) return blank();
    return { played: Number(previous.playMs) || 0, countedThrough: 0, until: Number(previous.restUntil) || 0 };
  }

  let state = initialState();
  let lastTick = Date.now();
  let wasPlaying = false;
  let pageVisible = !document.hidden;
  let locked = false;

  function save(next) {
    state = next;
    try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
  }
  save(state);

  const dialog = document.createElement('dialog');
  dialog.id = 'sharedGameRest';
  dialog.setAttribute('aria-labelledby', 'sharedGameRestTitle');
  dialog.innerHTML = `
    <h2 id="sharedGameRestTitle">休息一下吧！</h2>
    <p>遊戲時間已累計 30 分鐘。</p>
    <p class="rest-time" role="timer"></p>
    <button type="button" disabled>繼續遊戲</button>
  `;
  const style = document.createElement('style');
  style.textContent = `
    #sharedGameRest { color:#253b50; background:#fff6dc; border:4px solid #edb64f; border-radius:22px; padding:22px; text-align:center; width:min(330px,calc(100% - 36px)); max-width:100%; box-shadow:0 10px 40px #0006; }
    #sharedGameRest::backdrop { background:#152635bd; }
    #sharedGameRest h2 { margin:0 0 12px; }
    #sharedGameRest .rest-time { font-size:24px; font-weight:800; font-variant-numeric:tabular-nums; }
    #sharedGameRest button { color:#3b290e; background:#ffd77e; border:0; border-radius:10px; padding:9px 16px; font:inherit; font-weight:800; min-height:44px; }
    #sharedGameRest button:disabled { opacity:.5; }
  `;
  document.head.append(style);
  document.body.append(dialog);
  const timer = dialog.querySelector('.rest-time');
  const continueButton = dialog.querySelector('button');
  dialog.addEventListener('cancel', event => event.preventDefault());
  window.addEventListener('keydown', event => {
    if (locked && !dialog.contains(event.target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  function render(now) {
    if (state.until > now) {
      if (!locked) {
        locked = true;
        game.onLock?.();
        dialog.showModal();
      }
      const remaining = Math.ceil((state.until - now) / 1000);
      timer.textContent = `休息倒數 ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`;
      continueButton.disabled = true;
    } else if (locked) {
      timer.textContent = '休息時間到了！';
      continueButton.disabled = false;
    }
  }

  function update() {
    const now = Date.now();
    state = readStored(key) || state;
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

  continueButton.onclick = () => {
    update();
    if (state.until > Date.now()) return;
    locked = false;
    dialog.close();
    game.onContinue?.();
    update();
  };
  window.gameRest = { blocked: () => locked || state.until > Date.now() };
  window.addEventListener('storage', event => {
    if (event.key !== key) return;
    state = readStored(key) || state;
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
