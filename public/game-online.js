(() => {
 const game = document.currentScript.dataset.game;
 const url = 'https://clock-adventure-world.pda0916.chatgpt.site/online';
 const cards = {brawl:'brawl',multiplication:'math:not([hidden])',horde:'horde',tone:'tone',starband:'starband'};
 let counts, key, due = 0, revision = 0;
 function badge(selector, id = game, compact = false) {
   const host = document.querySelector(selector);
   if (!host) return;
   let el = host.querySelector('.livePlayers');
   if (!el) {
     el = document.createElement('span');
     el.className = 'livePlayers';
     el.style.cssText = 'display:inline-block;white-space:nowrap;font:bold 12px/1.55 sans-serif;color:#c2ffdf;background:#124746;border-radius:12px;padding:0 6px;margin-left:4px;vertical-align:middle';
     if (game === 'index') el.style.cssText += 'display:block;width:max-content;margin:4px auto 0';
     host.append(el);
   }
   const n = counts?.[id];
   const label = (Number.isInteger(n) ? n : '—') + ' 人遊玩中';
   el.title = label;
   const value = compact ? '全區 ' + (n ?? '—') + ' 人' : label;
   if (el.textContent !== value) el.textContent = value;
 }
 function render() {
   if (game === 'index') {
     for (const [id, cls] of Object.entries(cards)) badge('.game-card.' + cls + ' h2', id);
   } else if (game === 'brawl') {
     badge('label:has(#onlineChoice) + small');
     badge('#zoneMap', game, true);
   } else {
     badge('.game-play-count');
     badge(game === 'tone' ? '.hudfoot' : 'main .footer');
   }
 }
 function leave() {
   revision++;
   due = 0;
   if (key) fetch(url, {method:'POST',keepalive:true,body:JSON.stringify({game,key,leave:true})}).catch(()=>{});
   key = null;
 }
 async function tick() {
   if (document.hidden) return;
   const playing = game !== 'index' && window.gameRestSession?.isPlaying() && !window.gameRest?.blocked?.();
   if (key && !playing) leave();
   if (playing && !key) {
     key = crypto.randomUUID().replaceAll('-','');
     due = 0;
   }
   render();
   if (Date.now() < due) return;
   due = Date.now() + 5000;
   const rev = ++revision;
   const controller = new AbortController();
   const timeout = setTimeout(()=>controller.abort(),4500);
   try {
     const response = await fetch(url,{signal:controller.signal,...(key ? {method:'POST',body:JSON.stringify({game,key})} : {})});
     const data = await response.json();
     if (rev === revision) counts = data?.counts;
   } catch {
     if (rev === revision) counts = null;
   } finally {
     clearTimeout(timeout);
     render();
   }
 }
 addEventListener('pagehide',leave);
 addEventListener('pageshow',tick);
 document.addEventListener('visibilitychange',()=>document.hidden ? leave() : tick());
 setInterval(tick,500);
 tick();
})();
