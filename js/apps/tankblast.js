/* Tank Blast: a turn-based artillery game for 2 to 4 cartoon tanks on a destructible landscape. Store game, 1990. */
(function () {
  const VW = 320, VH = 200;          // a classic 320x200 VGA screen
  const GRAV = 110, VMAX = 225, WINDK = 2.6, SIMSPD = 1.4, STEP = 1 / 240;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const rint = (a, b) => Math.floor(rnd(a, b + 1));
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;
  const FONT = (n, b) => `${b ? 'bold ' : ''}${n}px "Courier New", Courier, monospace`;
  const hex32 = h => { const n = parseInt(h.slice(1), 16); return (255 << 24 | (n & 255) << 16 | (n >> 8 & 255) << 8 | n >> 16) >>> 0; };

  const TANK = [
    '....ddddd....',
    '...dlbbbbd...',
    '.ddddddddddd.',
    'dllllllllllld',
    'dbbbbbbbbbbbd',
    '.kgkkgkkgkkg.',
    '..kkkkkkkkk..'
  ];
  const TEAMS = [
    { name: 'RED', b: '#d82020', l: '#ff7060', d: '#801010', ui: '#ff5555' },
    { name: 'BLUE', b: '#2850e0', l: '#78a8ff', d: '#102878', ui: '#77aaff' },
    { name: 'GREEN', b: '#20a020', l: '#78f078', d: '#0c500c', ui: '#55ff55' },
    { name: 'YELLOW', b: '#e0b800', l: '#ffff60', d: '#806000', ui: '#ffff55' }
  ];
  const CPU_NAMES = ['SARGE', 'RUSTY', 'DOZER', 'SPROCKET'];
  const WEAP = [
    { id: 'baby', name: 'Baby Missile', r: 7, dmg: 32, inf: true, desc: 'Small blast. Never runs out.' },
    { id: 'missile', name: 'Missile', r: 11, dmg: 50, price: 40, pack: 3, desc: 'A good medium blast.' },
    { id: 'big', name: 'Big Bomb', r: 20, dmg: 85, price: 75, pack: 1, desc: 'A huge blast and a giant crater.' },
    { id: 'bounce', name: 'Bouncer', r: 10, dmg: 45, price: 45, pack: 2, desc: 'Bounces twice along the ground, then goes off.' },
    { id: 'dirt', name: 'Dirt Ball', r: 14, dmg: 0, price: 30, pack: 2, desc: 'Piles up dirt. Build a wall or bury a tank!' },
    { id: 'triple', name: 'Triple Shot', r: 7, dmg: 30, price: 55, pack: 2, desc: 'Three baby shells in a spread.' },
    { id: 'rain', name: 'Fire Rain', r: 7, dmg: 24, price: 80, pack: 1, desc: 'Splits into 5 bomblets at the top of its arc.' },
    { id: 'funky', name: 'Funky Bomb', r: 10, dmg: 30, price: 100, pack: 1, desc: 'Bursts into 6 colorful mini blasts.' }
  ];
  const WBY = Object.fromEntries(WEAP.map(w => [w.id, w]));
  const SUB = { rainlet: { r: 6, dmg: 20 }, funklet: { r: 8, dmg: 22 } };
  const FUNKY = ['#ff55ff', '#55ffff', '#55ff55', '#ffff55', '#ff8800', '#aa88ff'];
  const START_AMMO = { missile: 2, bounce: 1, dirt: 1, triple: 1 };
  const SKIES = [
    { name: 'day', bands: ['#183898', '#2044a8', '#2c54b8', '#3864c4', '#4878d0', '#5c8cdc', '#74a4e8', '#90bcf4'], sun: '#ffff55', far: '#6c88d0', near: '#4c64a8', cloud: '#f0f4ff' },
    { name: 'sunset', bands: ['#281c58', '#3c2070', '#582884', '#783090', '#a03c8c', '#c85078', '#e86c5c', '#fc9848'], sun: '#ffdd44', far: '#8c4878', near: '#5c2c5c', cloud: '#ffb0a0' },
    { name: 'night', bands: ['#000010', '#00001c', '#040828', '#081034', '#0c1840', '#10204c', '#182858', '#203464'], sun: '#f0f0d0', far: '#1c2858', near: '#101840', cloud: '#30385c', stars: true },
    { name: 'alien', bands: ['#082c28', '#0c3c34', '#145040', '#1c644c', '#3c7854', '#688c5c', '#a49c64', '#e0ac6c'], sun: '#ff88ff', far: '#2c5c58', near: '#1c403c', cloud: '#c0f0d8', stars: true }
  ];
  const GROUNDS = [
    { top: ['#50d040', '#30a030'], soil: ['#a86830', '#8c5424', '#70401c', '#5c3418'], loose: ['#c08048', '#a06838'], rock: '#3c3c3c' },
    { top: ['#fce098', '#e8c478'], soil: ['#dca858', '#c49048', '#ac783c', '#906030'], loose: ['#f0c070', '#d8a858'], rock: '#5c4428' },
    { top: ['#ffffff', '#dce4ff'], soil: ['#a4acc4', '#8c94ac', '#747c94', '#5c647c'], loose: ['#d0d8f0', '#b4bcd8'], rock: '#383c48' },
    { top: ['#ff9058', '#e47040'], soil: ['#c85030', '#a84028', '#88301c', '#682414'], loose: ['#e07048', '#c05838'], rock: '#401810' }
  ];
  const AI = {
    easy: { noise: 18, shrink: 0.85, floor: 6, learn: 0.4, know: 0.3, think: 1.1 },
    normal: { noise: 10, shrink: 0.7, floor: 2, learn: 0.7, know: 0.7, think: 0.9 },
    hard: { noise: 5, shrink: 0.55, floor: 0.7, learn: 1, know: 1, think: 0.7 }
  };

  function sprite(rows, pal) {
    const c = document.createElement('canvas'); c.width = rows[0].length; c.height = rows.length;
    const g = c.getContext('2d');
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); } }));
    return c;
  }
  const iconPix = (rows, pal, ox, oy, s) => rows.map((r, y) => [...r].map((ch, x) => pal[ch] ? `<rect x="${ox + x * s}" y="${oy + y * s}" width="${s}" height="${s}" fill="${pal[ch]}"/>` : '').join('')).join('');
  const ICON_PAL = { d: TEAMS[0].d, l: TEAMS[0].l, b: TEAMS[0].b, k: '#202020', g: '#a0a0a0' };

  (window.RETRO_APPS = window.RETRO_APPS || []).push({
    id: 'tankblast',
    label: 'Tank Blast',
    kind: 'store', cat: 'game', year: 1990, price: 14.95,
    publisher: 'Hilltop Joystick Works',
    genre: 'Strategy / Artillery',
    tagline: 'Aim high. Blast the hills. Last tank rolling wins!',
    blurb: 'Up to four cartoon tanks roll onto a brand-new hilly battlefield every round. Set your angle and power, check the wind, and lob shells over the hills: blast giant craters, bounce, rain fire bomblets or bury your rival under a Dirt Ball. Earn coins for every hit and spend them in the Weapons Shop between rounds. Battle the computer at three skill levels or pass the keyboard to a friend!',
    help: 'Take turns firing shells over the hills at the other tanks by setting your angle and power. Win a match against the computer to earn money.',
    sizeKB: 560,
    box: { bg: '#281c58', fg: '#ffff55', accent: '#ff5555' },
    icon: `<svg viewBox="0 0 32 32" shape-rendering="crispEdges" aria-hidden="true"><rect width="32" height="32" fill="#e86c5c"/><rect width="32" height="8" fill="#582884"/><rect y="8" width="32" height="7" fill="#a03c8c"/><rect y="15" width="32" height="5" fill="#c85078"/><path d="M0 22h5v-2h6v1h8v-2h7v-2h6v15H0z" fill="#5c2c5c"/><rect y="28" width="32" height="2" fill="#50d040"/><rect y="30" width="32" height="2" fill="#8c5424"/>${iconPix(TANK, ICON_PAL, 3, 14, 2)}<g fill="#c0c0c0"><rect x="17" y="13" width="2" height="2"/><rect x="19" y="11" width="2" height="2"/><rect x="21" y="9" width="2" height="2"/></g><g fill="#ffff55"><rect x="26" y="2" width="1" height="7"/><rect x="23" y="5" width="7" height="1"/><rect x="24" y="3" width="1" height="1"/><rect x="28" y="3" width="1" height="1"/><rect x="24" y="7" width="1" height="1"/><rect x="28" y="7" width="1" height="1"/></g><rect x="25" y="4" width="3" height="3" fill="#fff"/></svg>`,
    window: { w: 700, h: 540 },
    css: `
      .tkb{height:100%;display:flex;flex-direction:column;background:#000010;user-select:none;-webkit-user-select:none}
      .tkb-wrap{flex:1;min-height:0;position:relative;display:flex;align-items:center;justify-content:center;overflow:hidden}
      .tkb-wrap canvas{display:block;touch-action:none;image-rendering:pixelated;cursor:crosshair}
      .tkb-ctl{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;justify-content:center;padding:4px;background:#c0c0c0;border-top:2px solid #fff}
      .tkb-who{font-weight:700;min-width:76px;text-align:center;padding:3px 6px;color:#fff;text-shadow:1px 1px #000;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;max-width:120px}
      .tkb-f{display:flex;align-items:center;gap:3px}
      .tkb-f label{font-weight:700}
      .tkb-f input{width:38px;text-align:center;font:700 14px "Courier New",monospace;padding:3px 2px;border:2px solid;border-color:#808080 #fff #fff #808080;background:#fff}
      .tkb-f input:disabled{background:#dcdcdc;color:#555}
      .tkb-wp{display:inline-block;width:124px;text-align:center;padding:3px 2px;background:#fff;font:700 12px "Courier New",monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .tkb-wp.off{background:#dcdcdc;color:#555}
      .tkb-ctl .btn{min-width:0;padding:4px 8px;touch-action:manipulation}
      .tkb-ctl .tkb-go{padding:4px 14px;font-weight:700;color:#aa0000}
      .tkb-ctl .tkb-go:disabled{color:#808080}
      .tkb-msg{flex-basis:100%;text-align:center;font-size:11px;color:#000;min-height:14px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
      @media (pointer:coarse){.tkb-ctl .btn{padding:8px 11px;min-height:40px}.tkb-f input{width:44px;padding:8px 2px;font-size:16px}}
      .tkb-ov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,16,.55);padding:8px;overflow:auto}
      .tkb-ov[hidden]{display:none}
      .tkb-box{padding:10px 14px;display:flex;flex-direction:column;gap:7px;color:#000;max-width:380px;width:100%;text-align:center;margin:auto}
      .tkb-box h2{margin:0;font:700 26px/1 "Arial Black",Impact,sans-serif;color:#aa0000;text-shadow:2px 2px #ffff55,3px 3px #000;letter-spacing:2px}
      .tkb-box h3{margin:0;font:700 17px/1.1 "Arial Black",Impact,sans-serif;color:#000080}
      .tkb-box p{margin:0}
      .tkb-sub{font-size:11px;color:#444}
      .tkb-seg{display:flex;gap:3px;justify-content:center;flex-wrap:wrap;flex:1}
      .tkb-seg .btn{flex:1;min-width:0;padding:4px 4px;touch-action:manipulation}
      .tkb-seg .btn.on{border-color:#000 #fff #fff #000;box-shadow:inset 1px 1px #808080;background:#d8d8d8;font-weight:700}
      .tkb-lab{font-weight:700;text-align:left;font-size:11px;margin-bottom:-3px}
      .tkb-pl{display:flex;align-items:center;gap:6px}
      .tkb-pl .tkb-sw{width:56px;flex:none;font-weight:700;font-size:11px;color:#fff;text-shadow:1px 1px #000;padding:3px 0;border:1px solid #000}
      .tkb-pl[hidden]{display:none}
      .tkb-row{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}
      .tkb-row .btn{min-width:96px;padding:6px 10px;touch-action:manipulation}
      .tkb-rec{font-size:11px;color:#333}
      .tkb-tbl{border-collapse:collapse;width:100%;font-size:12px;background:#fff}
      .tkb-tbl th,.tkb-tbl td{border:1px solid #808080;padding:2px 4px;text-align:center}
      .tkb-tbl th{background:#000080;color:#fff}
      .tkb-tbl td:first-child{text-align:left;font-weight:700}
      .tkb-tbl .tkb-dot{display:inline-block;width:9px;height:9px;border:1px solid #000;margin-right:4px;vertical-align:-1px}
      .tkb-shop td{padding:3px 4px}
      .tkb-shop td:first-child{font-weight:400}
      .tkb-shop .btn{min-width:0;padding:2px 8px}
      .tkb-shop small{display:block;font-size:10px;color:#555}
      .tkb-coins{font:700 15px "Courier New",monospace;color:#806000}
      @media (pointer:coarse){.tkb-seg .btn,.tkb-row .btn{min-height:40px}.tkb-shop .btn{min-height:34px}}
    `,
    open(W, api) {
      W.body.innerHTML = `<div class="tkb">
        <div class="tkb-wrap"><canvas aria-label="Tank Blast battlefield"></canvas><div class="tkb-ov" hidden></div></div>
        <div class="tkb-ctl">
          <span class="tkb-who sunken">---</span>
          <span class="tkb-f"><label for="tkb-a">Angle</label><button class="btn" data-d="a+" aria-label="Aim left">&#9668;</button><input id="tkb-a" data-i="a" inputmode="numeric" maxlength="3" autocomplete="off"><button class="btn" data-d="a-" aria-label="Aim right">&#9658;</button></span>
          <span class="tkb-f"><label for="tkb-p">Power</label><button class="btn" data-d="p-" aria-label="Less power">-</button><input id="tkb-p" data-i="p" inputmode="numeric" maxlength="3" autocomplete="off"><button class="btn" data-d="p+" aria-label="More power">+</button></span>
          <span class="tkb-f"><button class="btn" data-w="-" aria-label="Previous weapon">&lsaquo;</button><span class="tkb-wp sunken off">---</span><button class="btn" data-w="+" aria-label="Next weapon">&rsaquo;</button></span>
          <button class="btn tkb-go" data-go>FIRE!</button>
          <div class="tkb-msg"></div>
        </div></div>`;
      const $ = s => W.body.querySelector(s);
      const wrap = $('.tkb-wrap'), cv = $('canvas'), g = cv.getContext('2d'), ov = $('.tkb-ov');
      const whoEl = $('.tkb-who'), aIn = $('[data-i=a]'), pIn = $('[data-i=p]'), goB = $('[data-go]'), msgEl = $('.tkb-msg'), wpEl = $('.tkb-wp');
      const buf = document.createElement('canvas'); buf.width = VW; buf.height = VH; const b = buf.getContext('2d');
      const terr = document.createElement('canvas'); terr.width = VW; terr.height = VH; const tg = terr.getContext('2d');
      const skyC = document.createElement('canvas'); skyC.width = VW; skyC.height = VH; const sg = skyC.getContext('2d');
      const SPR = TEAMS.map(t => sprite(TANK, { d: t.d, l: t.l, b: t.b, k: '#202020', g: '#a0a0a0' }));
      const SPR_W = sprite(TANK, { d: '#fff', l: '#fff', b: '#fff', k: '#fff', g: '#fff' });
      const SPR_X = sprite(TANK.slice(2), { d: '#202020', l: '#505050', b: '#383838', k: '#181818', g: '#404040' });
      const cells = new Uint8Array(VW * VH);
      const pal32 = new Uint32Array(16);
      const dirty = new Set();

      let opts = Object.assign({ sound: true, aim: true, n: 2, types: ['human', 'cpu', 'cpu', 'cpu'], diff: 'normal', rounds: 3 }, api.load('opts', {}));
      if (!Array.isArray(opts.types) || opts.types.length !== 4) opts.types = ['human', 'cpu', 'cpu', 'cpu'];
      let stats = Object.assign({ played: 0, won: 0, hotseat: 0, kills: 0, best: 0 }, api.load('stats', {}));
      let EX = 0;   // extra sky above the field on tall screens (purely visual)
      let S = null, closed = false, raf = 0, last = 0, tt = 0, paused = false, scale = 1, terrDirty = true;
      let shells = [], expls = [], parts = [], floaters = [], clouds = [], banner = null, drag = null, aiStep = null, afterT = 0, whistle = null, shake = 0, flashT = 0;
      const snd = fn => { if (opts.sound) try { fn(); } catch (e) {} };
      const SND = {
        tick: () => snd(() => api.tone(1500, 0.02, { vol: 0.02 })),
        sel: () => snd(() => api.tone(880, 0.05, { type: 'square', vol: 0.04 })),
        fire: big => snd(() => { api.noise(big ? 0.3 : 0.18, { ft: 'lowpass', f: big ? 300 : 450, vol: 0.12, decay: 1 }); api.tone(big ? 110 : 150, 0.15, { to: 50, type: 'square', vol: 0.06 }); }),
        whistle: dur => { if (!opts.sound || dur < 0.25) return null; try { return api.tone(1400, Math.min(4, dur), { to: 520, type: 'sine', vol: 0.018 }); } catch (e) { return null; } },
        boom: r => snd(() => { const big = r >= 16; api.noise(big ? 0.9 : r >= 10 ? 0.55 : 0.35, { ft: 'lowpass', f: big ? 380 : r >= 10 ? 600 : 900, vol: 0.12, decay: 1 }); api.tone(big ? 80 : 120, big ? 0.6 : 0.3, { to: 30, type: 'sawtooth', vol: big ? 0.07 : 0.05 }); }),
        thud: () => snd(() => { api.noise(0.25, { ft: 'lowpass', f: 260, vol: 0.12, decay: 1 }); api.tone(90, 0.2, { to: 45, type: 'triangle', vol: 0.08 }); }),
        boing: () => snd(() => api.tone(180, 0.18, { to: 520, type: 'triangle', vol: 0.07 })),
        split: () => snd(() => api.tone(900, 0.12, { to: 1600, type: 'square', vol: 0.035 })),
        funky: () => snd(() => [0, 4, 7, 11, 14].forEach((n, i) => api.tone(api.midi(72 + n), 0.07, { type: 'square', vol: 0.035, at: i * 0.05 }))),
        ouch: () => snd(() => api.tone(620, 0.14, { to: 300, type: 'square', vol: 0.04, at: 0.05 })),
        pop: () => snd(() => { api.noise(0.7, { ft: 'lowpass', f: 700, vol: 0.12, decay: 1 }); [0, 5, 9, 12].forEach((n, i) => api.tone(api.midi(79 + n), 0.06, { vol: 0.04, at: 0.1 + i * 0.05 })); }),
        land: () => snd(() => api.noise(0.12, { ft: 'lowpass', f: 300, vol: 0.08, decay: 1 })),
        buy: () => snd(() => { api.tone(1318, 0.06, { type: 'square', vol: 0.04 }); api.tone(1760, 0.12, { type: 'square', vol: 0.04, at: 0.06 }); }),
        nope: () => snd(() => api.tone(140, 0.18, { type: 'square', vol: 0.05 })),
        round: () => snd(() => [0, 4, 7, 12].forEach((n, i) => api.tone(api.midi(60 + n), 0.11, { type: 'square', vol: 0.04, at: i * 0.1 }))),
        win: () => snd(() => { [60, 64, 67, 72, 67, 72, 76, 79].forEach((n, i) => api.tone(api.midi(n + 5), 0.14, { type: 'square', vol: 0.045, at: i * 0.12 })); [48, 55, 60].forEach((n, i) => api.tone(api.midi(n + 5), 0.3, { type: 'triangle', vol: 0.05, at: i * 0.32 })); }),
        lose: () => snd(() => [67, 66, 65, 64].forEach((n, i) => api.tone(api.midi(n - 5), i === 3 ? 0.6 : 0.25, { type: 'triangle', vol: 0.06, at: i * 0.28 }))),
        wind: () => snd(() => api.noise(0.8, { ft: 'bandpass', f: 500, q: 3, vol: 0.03 }))
      };
      const stopWhistle = () => { if (whistle) { try { whistle.stop(); } catch (e) {} whistle = null; } };

      const playing = () => S && (S.phase === 'aim' || S.phase === 'fly');
      api.menubar([
        { label: 'Game', items: () => [
          { label: 'New Game...', fn: () => setup() },
          { label: 'Restart Round', fn: restartRound, disabled: !playing() },
          { label: 'Statistics', fn: showStats },
          { label: 'How to play', fn: howTo },
          { label: 'About Tank Blast', fn: () => api.msgBox('About Tank Blast', 'Tank Blast 1.0\nHilltop Joystick Works, 1990\n\nNo tanks were hurt for real. They just go POP and wave a little white flag.') },
          '-', { label: 'Exit', fn: () => api.close() }
        ] },
        { label: 'Options', items: () => [
          ...['easy', 'normal', 'hard'].map(d => ({ label: (opts.diff === d ? '(*) ' : '( ) ') + 'Computer: ' + d[0].toUpperCase() + d.slice(1), fn: () => { opts.diff = d; if (S && S.diff) S.diff = d; saveOpts(); } })),
          '-',
          { label: (opts.sound ? '[x] ' : '[ ] ') + 'Sound effects', fn: () => { opts.sound = !opts.sound; if (!opts.sound) stopWhistle(); saveOpts(); } },
          { label: (opts.aim ? '[x] ' : '[ ] ') + 'Show aiming arrow', fn: () => { opts.aim = !opts.aim; saveOpts(); } }
        ] }
      ]);
      function howTo() {
        api.msgBox('How to play', 'Each tank takes a turn to fire one shot. Shells fly in an arc over the hills, and the wind pushes them sideways. Blast the other tanks until only one is left rolling. That tank wins the round!\n\n' +
          'AIMING\nAngle goes from 0 (straight right) to 90 (straight up) to 180 (straight left). Power goes from 0 to 100.\nKeys: Left/Right turn the barrel, Up/Down change the power (hold Shift for big steps), Tab or W picks a weapon, Space or Enter fires.\nOr use the buttons and number boxes, or drag on the battlefield from your tank and let go to fire.\n\n' +
          'WIND\nThe arrow at the top shows which way the wind blows and how hard. It changes every round and a little every turn.\n\n' +
          'WEAPONS\n' + WEAP.map(w => w.name + ': ' + w.desc).join('\n') + '\n\n' +
          'Explosions dig craters and the dirt above falls down. A tank that falls takes a little damage.\n\n' +
          'COINS AND THE SHOP\nEarn coins for damage you deal, for knocking out tanks and for winning a round. Spend them in the Weapons Shop between rounds. (Coins are only for this game.)\n\nWin a match against the computer to earn $4.');
      }
      function showStats() {
        api.msgBox('Statistics', `Matches vs the computer: ${stats.played}\nMatches won: ${stats.won}\nTwo-player matches: ${stats.hotseat}\nTanks knocked out by you: ${stats.kills}\nMost damage in one round: ${stats.best}`);
      }
      const saveOpts = () => api.save('opts', opts);
      const msg = t => { msgEl.textContent = t; };
      const cur = () => S.tanks[S.turn];
      function pName() { const u = String(api.user || '').replace(/[^\w .-]/g, '').trim().toUpperCase().slice(0, 9); return u || 'PLAYER 1'; }
      const cellAt = (x, y) => (x < 0 || x >= VW || y < 0) ? 0 : y >= VH ? 9 : cells[y * VW + x];
      const solid = (x, y) => cellAt(Math.round(x), Math.round(y)) !== 0;

      /* ---------- scenery ---------- */
      function makePalette() {
        const G = GROUNDS[S.ground];
        [G.top[0], G.top[1], ...G.soil, G.loose[0], G.loose[1], G.rock].forEach((c, i) => { pal32[i + 1] = hex32(c); });
      }
      function makeSky() {
        const P = SKIES[S.sky], TH = VH + EX;
        skyC.height = TH;
        const bh = Math.ceil(TH / P.bands.length);
        P.bands.forEach((c, i) => { sg.fillStyle = c; sg.fillRect(0, i * bh, VW, bh); });
        P.bands.forEach((c, i) => { if (!i) return; sg.fillStyle = c; for (let x = 0; x < VW; x += 2) { sg.fillRect(x + (i % 2), i * bh - 1, 1, 1); sg.fillRect(x + 1 - (i % 2), i * bh - 2, 1, 1); } });
        if (P.stars) for (let i = 0; i < 80; i++) { sg.fillStyle = Math.random() < 0.2 ? '#ffff99' : '#fff'; sg.fillRect(rint(0, VW), rint(0, 110 + EX), 1, 1); }
        const sx = S.sunX, sy = S.sunY + Math.round(EX * 0.6);
        disc(sg, sx, sy, P.name === 'night' ? 8 : 11, P.sun);
        if (P.name === 'night') disc(sg, sx + 4, sy - 3, 7, P.bands[1]);
        if (P.name === 'alien') { sg.fillStyle = '#ffccff'; sg.fillRect(sx - 18, sy, 37, 1); disc(sg, sx + 34, sy + 14, 4, '#aaffee'); }
        // two rows of far hills for depth
        for (let x = 0; x < VW; x++) {
          const t1 = EX + Math.round(92 + Math.sin(x * 0.019 + S.ph[0]) * 16 + Math.sin(x * 0.061 + S.ph[1]) * 6);
          sg.fillStyle = P.far; sg.fillRect(x, t1, 1, TH - t1);
          const t2 = EX + Math.round(118 + Math.sin(x * 0.031 + S.ph[2]) * 12 + Math.sin(x * 0.09 + S.ph[3]) * 4);
          sg.fillStyle = P.near; sg.fillRect(x, t2, 1, TH - t2);
        }
      }
      function makeClouds() {
        clouds = [];
        for (let i = 0; i < 4; i++) clouds.push({ x: rnd(0, VW), y: rnd(30 - EX * 0.8, 72), w: rint(18, 36), puffs: Array.from({ length: 5 }, () => [rnd(-1, 1), rnd(-3, 1), rint(3, 7)]) });
      }
      function disc(ctx, cx, cy, r, col) {
        cx = Math.round(cx); cy = Math.round(cy); r = Math.max(0, r);
        ctx.fillStyle = col;
        const R = Math.floor(r);
        for (let dy = -R; dy <= R; dy++) { const w = Math.floor(Math.sqrt(r * r - dy * dy)); ctx.fillRect(cx - w, cy + dy, w * 2 + 1, 1); }
      }
      function drawTerrain() {
        const img = tg.createImageData(VW, VH), px = new Uint32Array(img.data.buffer);
        for (let i = 0; i < cells.length; i++) { const c = cells[i]; if (c) px[i] = pal32[c]; }
        tg.putImageData(img, 0, 0);
        terrDirty = false;
      }

      /* ---------- terrain ---------- */
      function genTerrain(slots) {
        const h = new Float32Array(VW);
        const base = rnd(118, 158);
        const wv = [[rnd(0.012, 0.022), rnd(14, 30), rnd(0, 6.3)], [rnd(0.03, 0.05), rnd(5, 12), rnd(0, 6.3)], [rnd(0.08, 0.13), rnd(0.5, 2.5), rnd(0, 6.3)]];
        const bumps = Array.from({ length: rint(1, 3) }, () => [rnd(60, 260), rnd(18, 50), rnd(-10, 60)]);
        for (let x = 0; x < VW; x++) {
          let y = base;
          wv.forEach(([f, a, p]) => { y += Math.sin(x * f + p) * a; });
          bumps.forEach(([c, w, a]) => { y -= a * Math.exp(-Math.pow((x - c) / w, 2)); });
          h[x] = clamp(y, 52, 186);
        }
        // flat pads for the tanks
        const ys = slots.map(x => {
          const gy = Math.round(clamp(h[x], 70, 182));
          for (let xx = x - 16; xx <= x + 16; xx++) {
            if (xx < 0 || xx >= VW) continue;
            const dd = Math.abs(xx - x);
            if (dd <= 7) h[xx] = gy; else { const t = (dd - 7) / 9; h[xx] = gy + (h[xx] - gy) * t; }
          }
          return gy;
        });
        cells.fill(0);
        const ph = rnd(0, 6.3);
        for (let x = 0; x < VW; x++) {
          const top = Math.round(h[x]);
          const wob = Math.round(Math.sin(x * 0.07 + ph) * 3 + Math.sin(x * 0.23 + ph) * 1.2);
          for (let y = Math.max(0, top); y < VH; y++) {
            const d = y - top;
            let c;
            if (y >= VH - 2) c = 9;
            else if (d === 0) c = 1;
            else if (d < 3) c = ((x + y) & 1) && d === 2 ? 3 : 2;
            else {
              const band = y + wob, k = Math.floor(band / 9) % 4;
              c = 3 + ((band % 9 === 0 && (x & 1)) ? (k + 3) % 4 : k);
            }
            cells[y * VW + x] = c;
          }
        }
        dirty.clear(); terrDirty = true;
        return ys;
      }
      function carve(cx, cy, r) {
        cx = Math.round(cx); cy = Math.round(cy);
        let n = 0;
        for (let x = Math.max(0, cx - r); x <= Math.min(VW - 1, cx + r); x++) {
          for (let y = Math.max(0, cy - r); y <= Math.min(VH - 3, cy + r); y++) {
            const dx = x - cx, dy = y - cy;
            if (dx * dx + dy * dy > r * r) continue;
            const i = y * VW + x;
            if (cells[i]) {
              if (n < 40 && Math.random() < 0.08) { n++; const a = Math.atan2(dy, dx) + rnd(-0.4, 0.4), v = rnd(30, 90); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: rnd(0.5, 1.1), c: '#' + (pal32[cells[i]] & 0xffffff).toString(16).padStart(6, '0').replace(/(..)(..)(..)/, '$3$2$1'), grav: 1 }); }
              cells[i] = 0;
            }
          }
          dirty.add(x);
        }
        terrDirty = true;
      }
      function addDirt(cx, cy, r) {
        cx = Math.round(cx); cy = Math.round(cy);
        for (let x = Math.max(0, cx - r); x <= Math.min(VW - 1, cx + r); x++) {
          for (let y = Math.max(0, cy - r); y <= Math.min(VH - 1, cy + r); y++) {
            const dx = x - cx, dy = y - cy;
            if (dx * dx + dy * dy > r * r) continue;
            const i = y * VW + x;
            if (!cells[i]) cells[i] = ((x * 7 + y * 3) % 5 === 0) ? 8 : 7;
          }
          dirty.add(x);
        }
        terrDirty = true;
      }
      function settlePass() {
        for (const x of dirty) {
          let moved = false;
          for (let y = VH - 1; y > 0; y--) {
            const i = y * VW + x;
            if (!cells[i] && cells[i - VW]) { cells[i] = cells[i - VW]; cells[i - VW] = 0; moved = true; }
          }
          if (!moved) dirty.delete(x);
        }
        terrDirty = true;
      }

      /* ---------- match / round setup ---------- */
      function makeTanks(n, types) {
        const humans = types.slice(0, n).filter(t => t === 'human').length;
        return Array.from({ length: n }, (_, i) => {
          const cpu = types[i] === 'cpu';
          const name = cpu ? CPU_NAMES[i] : humans === 1 ? pName() : 'PLAYER ' + (i + 1);
          return { i, team: i, cpu, name, wins: 0, coins: 0, dmgTotal: 0, kills: 0, ammo: Object.assign({}, START_AMMO), wpn: 0, ai: { target: -1, bias: 0, noise: AI[opts.diff].noise } };
        });
      }
      function genRound(title) {
        const n = S.tanks.length;
        S.sky = rint(0, SKIES.length - 1); S.ground = rint(0, GROUNDS.length - 1);
        S.sunX = Math.random() < 0.5 ? rint(30, 100) : rint(220, 290); S.sunY = rint(42, 62); S.ph = [rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3)];
        makePalette();
        const span = (VW - 40) / n;
        const slots = Array.from({ length: n }, (_, j) => Math.round(20 + span * (j + 0.5) + rnd(-span * 0.22, span * 0.22)));
        const order = S.tanks.map((t, i) => i).sort(() => Math.random() - 0.5);
        const ys = genTerrain(slots);
        order.forEach((ti, j) => {
          const t = S.tanks[ti];
          Object.assign(t, { x: slots[j], y: ys[j], hp: 100, dead: false, dying: 0, flash: 0, fall: 0, fallDist: 0, rDmg: 0, rKills: 0, rEarn: 0, recoil: 0, pow: 50 });
          t.ang = t.x < VW / 2 ? 50 : 130;
          if (!t.cpu) { t.ai.target = -1; }
        });
        S.snap = S.tanks.map(t => Object.assign({}, t.ammo));
        shells = []; expls = []; parts = []; floaters = []; aiStep = null; drag = null; stopWhistle();
        S.wind = Math.random() < 0.12 ? 0 : clamp(Math.round(gauss() * 5), -12, 12);
        S.turns = 0; S.maxTurns = 12 * n;
        S.turn = (S.round - 1) % n;
        makeSky(); makeClouds(); terrDirty = true;
        if (title) { S.phase = 'title'; return; }
        banner = { text: 'ROUND ' + S.round + ' OF ' + S.rounds, sub: 'GOOD LUCK, TANKS!', t: 2 };
        SND.round();
        startTurn();
      }
      function startMatch() {
        ov.hidden = true;
        const n = clamp(opts.n | 0, 2, 4);
        S = { n, diff: opts.diff, rounds: opts.rounds, round: 1, tanks: makeTanks(n, opts.types), paid: false };
        S.hasCpu = S.tanks.some(t => t.cpu); S.hasHuman = S.tanks.some(t => !t.cpu);
        genRound();
      }
      function restartRound() {
        if (!playing()) return;
        S.tanks.forEach((t, i) => { t.ammo = Object.assign({}, S.snap[i]); t.wpn = 0; });
        genRound();
      }
      function startTurn() {
        const t = cur();
        S.phase = 'aim';
        if (!WEAP[t.wpn].inf && !(t.ammo[WEAP[t.wpn].id] > 0)) t.wpn = 0;
        if (t.cpu) { aiStep = { t: AI[S.diff].think, plan: null }; msg(t.name + ' is thinking...'); }
        else {
          aiStep = null;
          const humans = S.tanks.filter(x => !x.cpu && !x.dead).length;
          if (humans > 1) banner = { text: t.name + "'S TURN", sub: TEAMS[t.team].name + ' TANK', t: 1.1 };
          msg(S.round === 1 && S.turns < S.tanks.length ? 'Set Angle and Power, then FIRE! (or drag on the field and let go)' : t.name + ', your turn! ' + (t.last ? LAST[t.last] : ''));
        }
        syncPanel();
      }
      const LAST = { far: 'Last shot: too far.', short: 'Last shot: too short.', close: 'Last shot: so close!', hit: 'Last shot: a hit!' };

      /* ---------- panel ---------- */
      function syncPanel() {
        const off = !S || S.phase === 'title' || !S.tanks;
        if (off) {
          whoEl.textContent = '---'; whoEl.style.background = '#808080';
          [aIn, pIn, goB].forEach(e => { e.disabled = true; }); aIn.value = ''; pIn.value = '';
          W.body.querySelectorAll('[data-d],[data-w]').forEach(e => { e.disabled = true; });
          wpEl.textContent = '---'; wpEl.classList.add('off');
          return;
        }
        const t = cur(), human = S.phase === 'aim' && !t.cpu;
        whoEl.textContent = t.name;
        whoEl.style.background = TEAMS[t.team].d;
        if (document.activeElement !== aIn) aIn.value = Math.round(t.ang);
        if (document.activeElement !== pIn) pIn.value = Math.round(t.pow);
        const w = WEAP[t.wpn];
        wpEl.textContent = w.name + ' ' + (w.inf ? '\u221e' : 'x' + (t.ammo[w.id] || 0));
        wpEl.classList.toggle('off', !human);
        [aIn, pIn, goB].forEach(e => { e.disabled = !human; });
        W.body.querySelectorAll('[data-d],[data-w]').forEach(e => { e.disabled = !human; });
      }
      const humanAim = () => S && S.phase === 'aim' && !cur().cpu && !paused && ov.hidden;
      function readInputs() {
        const t = cur();
        const a = parseInt(aIn.value, 10), p = parseInt(pIn.value, 10);
        if (!isNaN(a)) t.ang = clamp(a, 0, 180);
        if (!isNaN(p)) t.pow = clamp(p, 0, 100);
      }
      function nudge(which, d) {
        if (!humanAim()) return;
        readInputs();
        const t = cur();
        if (which === 'a') t.ang = clamp(t.ang + d, 0, 180); else t.pow = clamp(t.pow + d, 0, 100);
        aIn.blur(); pIn.blur();
        syncPanel(); SND.tick();
      }
      function cycleWeapon(d) {
        if (!humanAim()) return;
        const t = cur();
        for (let k = 1; k <= WEAP.length; k++) {
          const j = (t.wpn + d * k + WEAP.length * 2) % WEAP.length;
          if (WEAP[j].inf || t.ammo[WEAP[j].id] > 0) { if (j !== t.wpn) { t.wpn = j; SND.sel(); } break; }
        }
        msg(WEAP[t.wpn].name + ': ' + WEAP[t.wpn].desc);
        syncPanel();
      }
      let rep = null;
      W.body.querySelectorAll('[data-d]').forEach(bt => {
        const w = bt.dataset.d[0], d = bt.dataset.d[1] === '+' ? 1 : -1;
        bt.addEventListener('pointerdown', e => {
          e.preventDefault(); nudge(w, d);
          clearInterval(rep); let n = 0;
          rep = setInterval(() => { n++; if (n > 4) nudge(w, d * (n > 16 ? 3 : 1)); }, 70);
        });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => bt.addEventListener(ev, () => { clearInterval(rep); rep = null; }));
        bt.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); nudge(w, d); } });
      });
      W.body.querySelectorAll('[data-w]').forEach(bt => bt.addEventListener('click', () => cycleWeapon(bt.dataset.w === '+' ? 1 : -1)));
      [aIn, pIn].forEach(inp => {
        inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, ''); if (humanAim()) readInputs(); });
        inp.addEventListener('focus', () => inp.select());
        inp.addEventListener('blur', () => { if (S && S.tanks && S.phase !== 'title') { if (humanAim()) readInputs(); syncPanel(); } });
      });
      goB.addEventListener('click', () => { if (humanAim()) { readInputs(); fire(); } });

      /* ---------- physics ---------- */
      const tipPos = (t, ang) => { const a = ang * Math.PI / 180; return { x: t.x + Math.cos(a) * 7, y: t.y - 6 - Math.sin(a) * 7 }; };
      const tankHit = (t, x, y, r) => x + r >= t.x - 6 && x - r <= t.x + 6 && y + r >= t.y - 8 && y - r <= t.y;
      function mkShell(t, ang, pow, kind, wind) {
        const a = ang * Math.PI / 180, v = pow / 100 * VMAX, p = tipPos(t, ang);
        return { x: p.x, y: p.y, px: p.x, py: p.y, vx: Math.cos(a) * v, vy: -Math.sin(a) * v, kind, owner: t.i, t: 0, wind, trail: [], alive: true, bounces: kind === 'bounce' ? 2 : 0 };
      }
      // Advance a shell one physics step. Returns null or an event {type, ti}.
      function stepShell(o) {
        o.px = o.x; o.py = o.y;
        o.vx += o.wind * WINDK * STEP; o.vy += GRAV * STEP;
        o.x += o.vx * STEP; o.y += o.vy * STEP; o.t += STEP;
        if (o.x < -6 || o.x > VW + 6) return { type: 'out' };
        if (o.t > 18) return { type: 'ground' };
        for (const t of S.tanks) {
          if (t.dead) continue;
          if (t.i === o.owner && o.t < 0.25 && !o.sub) continue;
          if (tankHit(t, o.x, o.y, 1)) return { type: 'tank', ti: t.i };
        }
        if (o.y >= 0 && solid(o.x, o.y)) return { type: 'ground' };
        if (o.kind === 'rain' && o.vy >= 0 && o.t > 0.15) return { type: 'split' };
        return null;
      }
      function trace(t, ang, pow, wind) {
        const o = mkShell(t, ang, pow, 'baby', wind);
        for (let n = 0; n < 240 * 14; n++) {
          const ev = stepShell(o);
          if (ev && ev.type !== 'split') return { ev, x: o.x, y: o.y, t: o.t };
        }
        return { ev: { type: 'out' }, x: o.x, y: o.y, t: o.t };
      }

      /* ---------- firing ---------- */
      function fire() {
        if (!S || S.phase !== 'aim') return;
        const t = cur(), w = WEAP[t.wpn];
        if (!w.inf) { if (!(t.ammo[w.id] > 0)) { t.wpn = 0; syncPanel(); return; } t.ammo[w.id]--; }
        // a buried tank blasts itself free first
        const tip = tipPos(t, t.ang);
        if (solid(tip.x, tip.y) || solid(t.x, t.y - 6)) { carve(t.x, t.y - 6, 5); for (let k = 0; k < 8; k++) parts.push({ x: t.x + rnd(-4, 4), y: t.y - 8, vx: rnd(-20, 20), vy: rnd(-40, -15), life: rnd(0.6, 1.2), c: '#aaa', smoke: 1 }); }
        S.shooter = t.i; S.firstImpact = null; S.turns++;
        shells = [];
        if (w.id === 'triple') [-6, 0, 6].forEach(d => shells.push(mkShell(t, clamp(t.ang + d, 0, 180), t.pow, 'triple', S.wind)));
        else shells.push(mkShell(t, t.ang, t.pow, w.id, S.wind));
        t.recoil = 0.18;
        for (let k = 0; k < 5; k++) parts.push({ x: tip.x, y: tip.y, vx: rnd(-15, 15), vy: rnd(-25, -5), life: rnd(0.4, 0.8), c: '#ddd', smoke: 1 });
        S.phase = 'fly'; S.quiet = 0;
        if (banner && /'S TURN$/.test(banner.text)) banner = null;
        drag = null; aiStep = null;
        aIn.blur(); pIn.blur();
        syncPanel();
        SND.fire(w.id === 'big');
        stopWhistle();
        const tr = trace(t, t.ang, t.pow, S.wind);
        whistle = SND.whistle(tr.t / SIMSPD);
        msg(t.name + ' fires: angle ' + Math.round(t.ang) + ', power ' + Math.round(t.pow) + ' (' + w.name + ')');
        if (!w.inf && !(t.ammo[w.id] > 0)) t.wpn = 0;
      }
      function hurt(t, dmg) {
        dmg = Math.round(dmg);
        if (t.dead || t.dying || dmg <= 0) return;
        dmg = Math.min(dmg, t.hp);
        t.hp -= dmg; t.flash = 0.5;
        floaters.push({ x: t.x, y: t.y - 14, text: '-' + dmg, col: '#ffff55', t: 1.3 });
        const sh = S.tanks[S.shooter];
        if (sh && sh !== t) { sh.rDmg += dmg; sh.dmgTotal += dmg; S.hitEnemy = true; if (sh.ai.target === t.i) S.hitTarget = true; }
        SND.ouch();
        if (t.hp <= 0) {
          t.dying = 1.0;
          if (sh && sh !== t) { sh.rKills++; sh.kills++; if (!sh.cpu && S.hasCpu) { stats.kills++; } }
          floaters.push({ x: t.x, y: t.y - 22, text: sh === t ? 'OOPS!' : 'KNOCKED OUT!', col: '#ff8888', t: 1.6 });
        }
      }
      function damageAround(x, y, r, dmg, except) {
        if (!dmg) return;
        const reach = r + 5;
        S.tanks.forEach(t => {
          if (t.dead || t === except) return;
          const d = Math.hypot(t.x - x, (t.y - 4) - y);
          if (d >= reach) return;
          hurt(t, d < 5 ? dmg : dmg * (1 - (d - 5) / (reach - 5)));
        });
      }
      function explode(x, y, r, dmg, kind, col) {
        if (y > VH - 3) y = VH - 3;
        if (kind === 'dirt') {
          addDirt(x, y, r);
          expls.push({ x, y, r: r + 2, t: 0, dur: 0.4, kind: 'dirt' });
          SND.thud();
          return;
        }
        carve(x, y, r);
        damageAround(x, y, r, dmg);
        expls.push({ x, y, r, t: 0, dur: 0.35 + r * 0.025, kind, col });
        for (let k = 0; k < r; k++) { const a = rnd(0, 6.3), v = rnd(20, 50 + r * 3); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.2, 0.5), c: Math.random() < 0.5 ? '#ffff55' : '#ff8800', grav: 0.3 }); }
        if (r >= 16) { shake = 0.35; flashT = 0.12; } else if (r >= 10) shake = 0.15;
        SND.boom(r);
      }
      function shellEvent(o, ev) {
        if (ev.type === 'split') {
          o.alive = false; SND.split();
          [-36, -18, 0, 18, 36].forEach(d => shells.push({ x: o.x, y: o.y, px: o.x, py: o.y, vx: o.vx + d, vy: rnd(-10, 10), kind: 'rainlet', owner: o.owner, t: 0, wind: o.wind, trail: [], alive: true, sub: true }));
          for (let k = 0; k < 10; k++) parts.push({ x: o.x, y: o.y, vx: rnd(-40, 40), vy: rnd(-40, 20), life: rnd(0.2, 0.5), c: '#ff8800', grav: 0.3 });
          return;
        }
        o.alive = false;
        if (o.kind === 'bounce' && ev.type === 'ground' && o.bounces > 0) {
          o.alive = true; o.bounces--;
          o.x = o.px; o.y = o.py;
          o.vy = -Math.max(50, Math.abs(o.vy) * 0.55); o.vx *= 0.8;
          if (solid(o.x + Math.sign(o.vx) * 2, o.y)) o.vx = -o.vx * 0.6;
          SND.boing();
          for (let k = 0; k < 6; k++) parts.push({ x: o.x, y: o.y, vx: rnd(-30, 30), vy: rnd(-50, -10), life: rnd(0.3, 0.6), c: '#bbb', grav: 1 });
          return;
        }
        if (ev.type === 'out') { noteImpact(o, clamp(o.x, -40, VW + 40)); return; }
        stopWhistle();
        noteImpact(o, o.x);
        const sub = SUB[o.kind], w = WBY[o.kind] || WBY.baby;
        if (o.kind === 'rainlet') explode(o.x, o.y, sub.r, sub.dmg, 'fire');
        else if (o.kind === 'funklet') explode(o.x, o.y, sub.r, sub.dmg, 'funky', o.col);
        else if (o.kind === 'dirt') explode(o.x, o.y, w.r, 0, 'dirt');
        else if (o.kind === 'funky') {
          explode(o.x, o.y, w.r, w.dmg, 'funky', '#ff55ff');
          SND.funky();
          for (let k = 0; k < 6; k++) shells.push({ x: o.x, y: o.y - 3, px: o.x, py: o.y - 3, vx: rnd(-75, 75), vy: rnd(-150, -70), kind: 'funklet', col: FUNKY[k], owner: o.owner, t: 0, wind: o.wind, trail: [], alive: true, sub: true });
        } else explode(o.x, o.y, w.r, w.dmg, 'fire');
      }
      function noteImpact(o, x) {
        if (S.firstImpact || o.sub) return;
        S.firstImpact = { x };
      }
      function resolve(dt) {
        const steps = Math.max(1, Math.round(dt * SIMSPD / STEP));
        for (const o of shells.slice()) {
          for (let n = 0; n < steps && o.alive; n++) {
            const ev = stepShell(o);
            if (n % 4 === 0) { o.trail.push([o.x, o.y]); if (o.trail.length > 12) o.trail.shift(); }
            if (ev) shellEvent(o, ev);
          }
        }
        shells = shells.filter(o => o.alive);
        if (dirty.size) for (let k = 0; k < 3; k++) settlePass();
        let busy = shells.length > 0 || expls.length > 0 || dirty.size > 0;
        S.tanks.forEach(t => {
          // falling with the ground
          let sup = false;
          for (let x = t.x - 4; x <= t.x + 4 && !sup; x++) if (cellAt(x, t.y)) sup = true;
          if (!sup) {
            busy = true;
            t.fall += 75 * dt;
            while (t.fall >= 1 && !sup) { t.y++; t.fallDist++; t.fall -= 1; for (let x = t.x - 4; x <= t.x + 4 && !sup; x++) if (cellAt(x, t.y)) sup = true; }
          }
          if (sup) {
            t.fall = 0;
            if (t.fallDist > 0) {
              const d = t.fallDist; t.fallDist = 0;
              if (d > 3) { SND.land(); for (let k = 0; k < 6; k++) parts.push({ x: t.x + rnd(-6, 6), y: t.y - 1, vx: rnd(-25, 25), vy: rnd(-30, -5), life: rnd(0.3, 0.6), c: '#ccc', smoke: 1 }); }
              if (d > 4) hurt(t, Math.min(20, Math.floor((d - 4) / 2) + 1));
            }
          }
          if (t.dying > 0) {
            busy = true;
            t.dying -= dt;
            if (Math.random() < 0.5) parts.push({ x: t.x + rnd(-3, 3), y: t.y - 7, vx: rnd(-8, 8), vy: rnd(-30, -15), life: rnd(0.6, 1.2), c: Math.random() < 0.5 ? '#888' : '#555', smoke: 1 });
            if (t.dying <= 0) pop(t);
          }
        });
        if (busy) S.quiet = 0;
        else if ((S.quiet += dt) > 0.6) endTurn();
      }
      function pop(t) {
        t.dying = 0; t.dead = true;
        stopWhistle();
        carve(t.x, t.y - 3, 9);
        damageAround(t.x, t.y - 3, 9, 20, t);
        expls.push({ x: t.x, y: t.y - 4, r: 16, t: 0, dur: 0.7, kind: 'pop' });
        floaters.push({ x: t.x, y: t.y - 26, text: 'POP!', col: '#fff', t: 1.2, big: true });
        const T = TEAMS[t.team];
        for (let k = 0; k < 18; k++) { const a = rnd(Math.PI, Math.PI * 2), v = rnd(40, 110); parts.push({ x: t.x, y: t.y - 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.6, 1.2), c: [T.b, T.l, '#fff', '#ffff55', '#ff55ff'][k % 5], grav: 1, sz: 2 }); }
        shake = 0.3;
        SND.pop();
      }
      function endTurn() {
        const sh = S.tanks[S.shooter];
        if (sh && sh.cpu) aiLearn(sh);
        if (sh && !sh.cpu) {
          const m = missOf(sh);
          sh.last = S.hitEnemy ? 'hit' : m === null ? null : m > 10 ? 'far' : m < -10 ? 'short' : 'close';
        }
        S.hitTarget = false; S.hitEnemy = false;
        const alive = S.tanks.filter(t => !t.dead);
        if (alive.length <= 1) return roundOver(alive[0] || null, alive.length ? '' : 'EVERY TANK WENT POP!');
        if (S.turns >= S.maxTurns) { alive.sort((a, b2) => b2.hp - a.hp); return roundOver(alive[0].hp > alive[1].hp ? alive[0] : null, 'OUT OF TIME - MOST HEALTH WINS'); }
        let j = S.turn;
        do { j = (j + 1) % S.tanks.length; } while (S.tanks[j].dead);
        S.turn = j;
        const ow = S.wind;
        S.wind = clamp(S.wind + rint(-2, 2), -12, 12);
        if (Math.abs(S.wind) >= 9 && S.wind !== ow) SND.wind();
        startTurn();
      }
      // signed miss of the shooter's first shell vs the nearest enemy along the firing direction
      function missOf(t) {
        if (!S.firstImpact) return null;
        const foes = S.tanks.filter(o => o !== t);
        let foe = S.tanks[t.ai.target] && t.ai.target !== t.i ? S.tanks[t.ai.target] : null;
        if (!foe) { let bd = 1e9; foes.forEach(o => { const d = Math.abs(o.x - S.firstImpact.x); if (d < bd) { bd = d; foe = o; } }); }
        if (!foe) return null;
        const dir = Math.sign(foe.x - t.x) || 1;
        return (S.firstImpact.x - foe.x) * dir;
      }

      /* ---------- round / match end ---------- */
      function roundOver(w, why) {
        S.phase = 'roundend'; afterT = 3;
        stopWhistle();
        if (w) w.wins++;
        S.tanks.forEach(t => {
          t.rEarn = 30 + t.rDmg + t.rKills * 40 + (t === w ? 75 : 0);
          t.coins += t.rEarn;
          if (!t.cpu && S.hasCpu) stats.best = Math.max(stats.best, t.rDmg);
        });
        api.save('stats', stats);
        banner = { text: w ? w.name + ' WINS THE ROUND!' : 'NOBODY WINS!', sub: why || '', t: 3 };
        if (w && !w.cpu) SND.win(); else SND.round();
        msg(w ? w.name + ' wins round ' + S.round + '!' : 'Round ' + S.round + ' is a draw.');
        syncPanel();
      }
      const dot = t => `<span class="tkb-dot" style="background:${TEAMS[t.team].b}"></span>`;
      function showSummary() {
        S.phase = 'summary';
        const lastRound = S.round >= S.rounds;
        ov.innerHTML = `<div class="tkb-box raised"><h3>ROUND ${S.round} OF ${S.rounds}</h3>
          <table class="tkb-tbl"><tr><th>Tank</th><th>Rounds</th><th>Damage</th><th>Coins</th></tr>
          ${S.tanks.map(t => `<tr><td>${dot(t)}${api.esc(t.name)}${t.cpu ? ' <small>(CPU)</small>' : ''}</td><td>${t.wins}</td><td>${t.rDmg}</td><td>${t.coins} <small>(+${t.rEarn})</small></td></tr>`).join('')}</table>
          <p class="tkb-sub">Coins: 30 per round, 1 per damage point, 40 per knockout, 75 for winning the round.</p>
          <div class="tkb-row"><button class="btn" data-o="next"><b>${lastRound ? 'Final results' : 'Weapons Shop'}</b></button></div></div>`;
        ov.hidden = false;
        const nb = ov.querySelector('[data-o=next]');
        nb.onclick = () => { api.sfx.click(); if (lastRound) matchOver(); else shopFlow(); };
        nb.focus();
      }
      function shopFlow() {
        S.tanks.filter(t => t.cpu).forEach(aiShop);
        const humans = S.tanks.filter(t => !t.cpu);
        let k = 0;
        const nextShop = () => {
          if (k >= humans.length) { ov.hidden = true; S.round++; genRound(); return; }
          showShop(humans[k++], nextShop);
        };
        nextShop();
      }
      function showShop(t, done) {
        S.phase = 'shop';
        const render = () => {
          ov.innerHTML = `<div class="tkb-box raised"><h3>WEAPONS SHOP</h3>
            <p><b style="color:${TEAMS[t.team].d}">${api.esc(t.name)}</b> has <span class="tkb-coins">${t.coins}</span> coins</p>
            <table class="tkb-tbl tkb-shop"><tr><th>Weapon</th><th>Pack</th><th>Cost</th><th>Have</th><th></th></tr>
            ${WEAP.filter(w => !w.inf).map(w => `<tr><td><b>${w.name}</b><small>${w.desc}</small></td><td>x${w.pack}</td><td>${w.price}</td><td>${t.ammo[w.id] || 0}</td><td><button class="btn" data-buy="${w.id}"${t.coins < w.price ? ' disabled' : ''}>Buy</button></td></tr>`).join('')}</table>
            <div class="tkb-row"><button class="btn" data-o="done"><b>Done shopping</b></button></div>
            <p class="tkb-sub">Shop coins are just for Tank Blast. Ammo you don't use carries over to the next round.</p></div>`;
          ov.querySelectorAll('[data-buy]').forEach(bt => bt.onclick = () => {
            const w = WBY[bt.dataset.buy];
            if (t.coins < w.price) { SND.nope(); return; }
            t.coins -= w.price; t.ammo[w.id] = (t.ammo[w.id] || 0) + w.pack;
            SND.buy(); render();
            const again = ov.querySelector(`[data-buy="${w.id}"]`);
            (again && !again.disabled ? again : ov.querySelector('[data-o=done]')).focus();
          });
          ov.querySelector('[data-o=done]').onclick = () => { api.sfx.click(); done(); };
        };
        render();
        ov.hidden = false;
        ov.querySelector('[data-o=done]').focus();
        msg(t.name + ', buy weapons for the next round.');
      }
      function aiShop(t) {
        const want = ['missile', 'triple', 'big', 'funky'];
        for (let n = 0; n < 8; n++) {
          const can = want.filter(id => WBY[id].price <= t.coins);
          if (!can.length) break;
          const id = S.diff === 'easy' ? can[rint(0, can.length - 1)] : can.sort((a, b2) => WBY[b2].price - WBY[a].price)[Math.random() < 0.6 ? 0 : rint(0, can.length - 1)];
          t.coins -= WBY[id].price; t.ammo[id] = (t.ammo[id] || 0) + WBY[id].pack;
        }
      }
      function matchOver() {
        S.phase = 'over';
        const rank = S.tanks.slice().sort((a, b2) => b2.wins - a.wins || b2.dmgTotal - a.dmgTotal);
        const top = rank[0], tie = rank[1] && rank[1].wins === top.wins && rank[1].dmgTotal === top.dmgTotal;
        let extra = '';
        if (S.hasCpu && S.hasHuman) {
          const cpuBest = Math.max(...S.tanks.filter(t => t.cpu).map(t => t.wins));
          const champ = S.tanks.filter(t => !t.cpu).sort((a, b2) => b2.wins - a.wins)[0];
          const won = champ.wins > cpuBest;
          stats.played++;
          if (won) {
            stats.won++;
            if (!S.paid) { S.paid = true; api.earn(4, 'winning a match of Tank Blast'); }
            extra = `<p><b>${api.esc(champ.name)} beat the computer! +$4.00</b></p>`;
            SND.win();
          } else { extra = '<p>The computer wins this match. Try again!</p>'; SND.lose(); }
        } else { if (S.hasHuman) stats.hotseat++; SND.win(); }
        api.save('stats', stats);
        ov.innerHTML = `<div class="tkb-box raised"><h3>${tie ? "IT'S A TIE!" : api.esc(top.name) + ' WINS THE MATCH!'}</h3>
          <table class="tkb-tbl"><tr><th>Tank</th><th>Rounds won</th><th>Total damage</th><th>Knockouts</th></tr>
          ${rank.map(t => `<tr><td>${dot(t)}${api.esc(t.name)}${t.cpu ? ' <small>(CPU)</small>' : ''}</td><td>${t.wins}</td><td>${t.dmgTotal}</td><td>${t.kills}</td></tr>`).join('')}</table>${extra}
          <p class="tkb-sub">${S.hasCpu ? 'Computer: ' + S.diff + ', ' : ''}${S.rounds} rounds</p>
          <div class="tkb-row"><button class="btn" data-o="again"><b>Play again</b></button><button class="btn" data-o="menu">New Game...</button></div></div>`;
        ov.hidden = false;
        ov.querySelector('[data-o=again]').onclick = () => { api.sfx.click(); startMatch(); };
        ov.querySelector('[data-o=menu]').onclick = () => { api.sfx.click(); setup(); };
        ov.querySelector('[data-o=again]').focus();
        msg('Match over.');
        syncPanel();
      }

      /* ---------- computer player ---------- */
      function aiPlan() {
        const me = cur(), A = AI[S.diff], mem = me.ai;
        const foes = S.tanks.filter(t => t !== me && !t.dead);
        let tgt = S.tanks[mem.target];
        if (!tgt || tgt.dead || tgt === me || Math.random() < 0.3) {
          const score = t => Math.abs(t.x - me.x) * (S.diff === 'hard' ? 0.5 : 1) + (S.diff === 'easy' ? rnd(0, 120) : t.hp * (S.diff === 'hard' ? 1.2 : 0.4)) + (!t.cpu ? -15 : 0);
          const nt = foes.slice().sort((a, b2) => score(a) - score(b2))[0];
          if (nt.i !== mem.target) { mem.target = nt.i; mem.bias = 0; mem.noise = A.noise; }
          tgt = nt;
        }
        const dir = Math.sign(tgt.x - me.x) || 1, wk = S.wind * A.know;
        const missBy = res => res.ev.type === 'tank' ? (res.ev.ti === tgt.i ? 0 : res.ev.ti === me.i ? -400 : (res.x - tgt.x) * dir) : (res.x - tgt.x) * dir;
        let best = null;
        for (const base of [45, 60, 35, 70, 25, 80, 15]) {
          const ang = dir > 0 ? base : 180 - base;
          let lo = 5, hi = 100, res = null, pow = 50;
          for (let n = 0; n < 14; n++) {
            pow = (lo + hi) / 2;
            res = trace(me, ang, pow, wk);
            const m = missBy(res);
            if (m === 0) break;
            if (m < 0) lo = pow; else hi = pow;
          }
          const m = Math.abs(missBy(res));
          if (!best || m < best.m) best = { ang, pow, m };
          if (m < 4) break;
        }
        const ang = clamp(Math.round(best.ang + gauss() * mem.noise * 0.3), 0, 180);
        const pow = clamp(Math.round(best.pow + mem.bias + gauss() * mem.noise), 5, 100);
        // weapon choice
        const have = ['big', 'funky', 'missile', 'triple'].filter(id => me.ammo[id] > 0);
        let wpn = 'baby';
        if (have.length && tgt.hp > 30) {
          if (S.diff === 'easy') wpn = Math.random() < 0.5 ? 'baby' : have[rint(0, have.length - 1)];
          else wpn = Math.random() < (S.diff === 'hard' ? 0.85 : 0.6) ? have[0] : have[rint(0, have.length - 1)];
        } else if (have.includes('missile') && Math.random() < 0.4) wpn = 'missile';
        return { ang, pow, wpn: WEAP.findIndex(w => w.id === wpn) };
      }
      function aiLearn(t) {
        const A = AI[S.diff], mem = t.ai;
        if (S.hitTarget) { mem.noise = Math.max(A.floor, mem.noise * A.shrink); return; }
        const m = missOf(t);
        if (m === null) return;
        mem.bias = clamp(mem.bias - clamp(m, -120, 120) * 0.08 * A.learn, -25, 25);
        mem.noise = Math.max(A.floor, mem.noise * A.shrink);
      }
      function aiUpdate(dt) {
        const t = cur();
        if (aiStep.t > 0) { aiStep.t -= dt; if (aiStep.t <= 0) { aiStep.plan = aiPlan(); aiStep.a0 = t.ang; aiStep.p0 = t.pow; aiStep.u = 0; t.wpn = aiStep.plan.wpn; syncPanel(); } return; }
        aiStep.u = Math.min(1, aiStep.u + dt / 0.8);
        const e = 1 - Math.pow(1 - aiStep.u, 2);
        const na = Math.round(aiStep.a0 + (aiStep.plan.ang - aiStep.a0) * e), np = Math.round(aiStep.p0 + (aiStep.plan.pow - aiStep.p0) * e);
        if ((na !== Math.round(t.ang) || np !== Math.round(t.pow)) && (tt * 30 | 0) % 2) SND.tick();
        t.ang = na; t.pow = np; syncPanel();
        if (aiStep.u >= 1) { aiStep.hold = (aiStep.hold || 0) + dt; if (aiStep.hold > 0.35) { aiStep = null; fire(); } }
      }

      /* ---------- update ---------- */
      function update(dt) {
        tt += dt;
        const wind = S && S.wind !== undefined ? S.wind : 2;
        clouds.forEach(c => { c.x += (wind * 1.6 + 1) * dt; if (c.x > VW + 40) c.x = -40; if (c.x < -40) c.x = VW + 40; });
        parts.forEach(p => { if (p.smoke) { p.vy *= 0.98; p.vx += wind * 3 * dt; } else p.vy += 160 * (p.grav ?? 1) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; });
        parts = parts.filter(p => p.life > 0);
        if (parts.length > 600) parts.splice(0, parts.length - 600);
        floaters.forEach(f => { f.t -= dt; f.y -= 10 * dt; });
        floaters = floaters.filter(f => f.t > 0);
        expls.forEach(e => { e.t += dt; });
        expls = expls.filter(e => e.t < e.dur);
        if (banner && (banner.t -= dt) <= 0) banner = null;
        if (shake > 0) shake -= dt;
        if (flashT > 0) flashT -= dt;
        if (!S || !S.tanks) return;
        S.tanks.forEach(t => {
          if (t.flash > 0) t.flash -= dt;
          if (t.recoil > 0) t.recoil -= dt;
          if (!t.dead && !t.dying && t.hp < 35 && Math.random() < dt * (t.hp < 15 ? 6 : 3)) parts.push({ x: t.x + rnd(-3, 3), y: t.y - 7, vx: rnd(-5, 5), vy: rnd(-22, -12), life: rnd(0.8, 1.4), c: Math.random() < 0.5 ? '#777' : '#999', smoke: 1 });
        });
        if (S.phase === 'aim' && aiStep && ov.hidden) aiUpdate(dt);
        else if (S.phase === 'fly') resolve(dt);
        else if (S.phase === 'roundend') { if ((afterT -= dt) <= 0) showSummary(); }
      }

      /* ---------- drawing ---------- */
      function drawTank(t) {
        const x = Math.round(t.x), y = Math.round(t.y);
        if (t.dead) {
          b.drawImage(SPR_X, x - 6, y - 5);
          // little white surrender flag
          b.fillStyle = '#aaa'; b.fillRect(x + 2, y - 13, 1, 9);
          const wv = Math.round(Math.sin(tt * 6));
          b.fillStyle = '#fff'; b.fillRect(x + 3, y - 13 + (wv > 0 ? 1 : 0), 4, 3); b.fillRect(x + 7, y - 12, 1, 2);
          return;
        }
        const flashing = (t.flash > 0 || t.dying > 0) && ((tt * 16 | 0) % 2 === 0);
        let jx = 0;
        if (t.dying > 0) jx = Math.round(rnd(-1, 1));
        const a = t.ang * Math.PI / 180, L = t.recoil > 0 ? 5 : 7;
        for (let n = 2; n <= L; n++) {
          const bx = Math.round(x + jx + Math.cos(a) * n), by = Math.round(y - 6 - Math.sin(a) * n);
          b.fillStyle = '#505050'; b.fillRect(bx, by + 1, 1, 1);
          b.fillStyle = flashing ? '#fff' : '#d0d0d0'; b.fillRect(bx, by, 1, 1);
        }
        b.drawImage(flashing ? SPR_W : SPR[t.team], x - 6 + jx, y - 7);
      }
      function drawExpl(e) {
        const p = e.t / e.dur;
        if (e.kind === 'dirt') {
          const r = e.r * Math.min(1, p * 3);
          disc(b, e.x, e.y, r, GROUNDS[S.ground].loose[1]);
          disc(b, e.x, e.y, r * 0.6, GROUNDS[S.ground].loose[0]);
          return;
        }
        let r = e.r * (p < 0.3 ? p / 0.3 : p > 0.65 ? 1 - (p - 0.65) / 0.35 : 1);
        const cyc = (tt * 20 | 0) % 3;
        if (e.kind === 'pop') {
          b.fillStyle = '#ffff55';
          for (let k = 0; k < 8; k++) { const ang = k * Math.PI / 4 + tt * 2; for (let n = r * 0.5; n < r * 1.3; n += 1) b.fillRect(Math.round(e.x + Math.cos(ang) * n), Math.round(e.y + Math.sin(ang) * n), 1, 1); }
          disc(b, e.x, e.y, r * 0.8, ['#ff55ff', '#ff8800', '#55ffff'][cyc]);
          disc(b, e.x, e.y, r * 0.5, '#ffff55');
          disc(b, e.x, e.y, r * 0.25, '#fff');
          return;
        }
        const ring = e.kind === 'funky' ? [e.col || '#ff55ff', '#ffffff', e.col || '#ff55ff'] : ['#cc1000', '#ff3000', '#e02000'];
        disc(b, e.x, e.y, r, ring[cyc]);
        disc(b, e.x, e.y, r * 0.75, e.kind === 'funky' ? '#fff' : ['#ff8000', '#ffa000', '#ff7000'][cyc]);
        disc(b, e.x, e.y, r * 0.5, e.kind === 'funky' ? (e.col || '#ff55ff') : '#ffff40');
        if (r > 2) disc(b, e.x, e.y, r * 0.22, '#ffffff');
      }
      function drawShell(o) {
        o.trail.forEach(([x, y], j) => { if (j % 2) return; b.fillStyle = o.kind === 'rainlet' ? 'rgba(255,140,0,.6)' : 'rgba(220,220,220,.45)'; b.fillRect(Math.round(x), Math.round(y), 1, 1); });
        if (!o.alive) return;
        const x = Math.round(o.x), y = Math.round(o.y);
        if (o.y < -EX - 1) { b.fillStyle = '#ffff55'; const ax = clamp(x, 2, VW - 3); b.fillRect(ax - 1, 1 - EX, 3, 1); b.fillRect(ax, -EX, 1, 3); return; }
        switch (o.kind) {
          case 'big': b.fillStyle = '#101010'; b.fillRect(x - 1, y - 1, 4, 4); b.fillRect(x, y - 2, 2, 6); b.fillStyle = '#fff'; b.fillRect(x, y - 1, 1, 1); b.fillStyle = '#ff8800'; b.fillRect(x + 1, y - 3, 1, 1); break;
          case 'dirt': disc(b, x, y, 2, GROUNDS[S.ground].loose[1]); b.fillStyle = GROUNDS[S.ground].loose[0]; b.fillRect(x - 1, y - 1, 1, 1); break;
          case 'funky': b.fillStyle = FUNKY[(tt * 12 | 0) % FUNKY.length]; b.fillRect(x - 1, y - 1, 3, 3); b.fillStyle = '#fff'; b.fillRect(x - 1, y - 1, 1, 1); break;
          case 'funklet': b.fillStyle = o.col; b.fillRect(x - 1, y - 1, 2, 2); break;
          case 'rainlet': b.fillStyle = (tt * 20 | 0) % 2 ? '#ffff55' : '#ff5500'; b.fillRect(x, y, 2, 2); break;
          case 'rain': b.fillStyle = '#ff5500'; b.fillRect(x - 1, y - 1, 3, 3); b.fillStyle = '#ffff55'; b.fillRect(x, y, 1, 1); break;
          case 'bounce': b.fillStyle = '#20c020'; b.fillRect(x - 1, y - 1, 3, 3); b.fillStyle = '#c0ffc0'; b.fillRect(x - 1, y - 1, 1, 1); break;
          case 'missile': b.fillStyle = '#202020'; b.fillRect(x - 1, y - 1, 3, 3); b.fillStyle = '#ff5555'; b.fillRect(x, y, 1, 1); break;
          default: b.fillStyle = '#202020'; b.fillRect(x - 1, y - 1, 2, 2); b.fillStyle = '#ddd'; b.fillRect(x - 1, y - 1, 1, 1);
        }
      }
      function drawAim() {
        if (!S || S.phase !== 'aim' || cur().cpu || !ov.hidden) return;
        const t = cur(), a = t.ang * Math.PI / 180, p = tipPos(t, t.ang);
        if (opts.aim || drag) {
          const L = 5 + t.pow * 0.3;
          for (let n = 3; n < L; n += 3) { b.fillStyle = n + 3 >= L ? '#ffff55' : (n / 3 | 0) % 2 ? '#ffffff' : '#ffff55'; b.fillRect(Math.round(p.x + Math.cos(a) * n), Math.round(p.y - Math.sin(a) * n), 1, 1); }
        }
      }
      function drawScene() {
        b.drawImage(skyC, 0, 0);
        b.save(); b.translate(0, EX);
        const P = SKIES[S.sky];
        clouds.forEach(c => c.puffs.forEach(([dx, dy, r]) => disc(b, c.x + dx * c.w / 2, c.y + dy, r, P.cloud)));
        if (terrDirty) drawTerrain();
        b.drawImage(terr, 0, 0);
        if (S.tanks) {
          S.tanks.forEach(drawTank);
          drawAim();
          if (S.phase === 'aim') { const t = cur(), y = Math.round(t.y - 18 + Math.sin(tt * 5) * 2); b.fillStyle = TEAMS[t.team].ui; for (let r = 0; r < 4; r++) b.fillRect(t.x - 3 + r, y + r, 7 - r * 2, 1); }
        }
        shells.forEach(drawShell);
        expls.forEach(drawExpl);
        parts.forEach(p => { b.fillStyle = p.c; const s = p.sz || 1; b.fillRect(Math.round(p.x), Math.round(p.y), s, s); });
        b.restore();
      }
      function text(t, x, y, size, col, align = 'center', bold = true) {
        g.font = FONT(size, bold); g.textAlign = align; g.textBaseline = 'middle';
        g.fillStyle = '#000'; g.fillText(t, x + 0.7, y + 0.7);
        g.fillStyle = col; g.fillText(t, x, y);
      }
      function drawHud() {
        const n = S.tanks.length, colW = VW / n, fs = scale < 1.6 ? 8 : 6.5;
        S.tanks.forEach((t, i) => {
          const cx = colW * (i + 0.5), T = TEAMS[t.team];
          if (S.phase === 'aim' && i === S.turn) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(cx - colW / 2 + 2, 1, colW - 4, 18); g.strokeStyle = T.ui; g.lineWidth = 0.6; g.strokeRect(cx - colW / 2 + 2.3, 1.3, colW - 4.6, 17.4); }
          text(t.name.slice(0, 9) + (t.wins ? ' \u2605' + t.wins : ''), cx, 6, n > 3 && fs > 7 ? 7 : fs, t.dead ? '#888' : T.ui);
          const bw = Math.min(46, colW - 16), bx = cx - bw / 2;
          g.fillStyle = '#000'; g.fillRect(bx - 0.5, 11, bw + 1, 5);
          g.fillStyle = '#400'; g.fillRect(bx, 11.5, bw, 4);
          g.fillStyle = t.dead ? '#555' : t.hp > 50 ? '#55ff55' : t.hp > 25 ? '#ffff55' : '#ff5555';
          g.fillRect(bx, 11.5, bw * Math.max(0, t.hp) / 100, 4);
        });
        // wind
        const w = S.wind, wy = 25;
        text(w === 0 ? 'NO WIND' : 'WIND ' + Math.abs(w), VW / 2, wy, fs, '#fff');
        if (w) {
          const len = 4 + Math.abs(w) * 2.2, dir = Math.sign(w), x0 = VW / 2 + dir * (fs > 7 ? 25 : 20);
          g.fillStyle = '#000'; g.fillRect(Math.min(x0, x0 + dir * len) - 0.5, wy - 1.5, len + 1, 3);
          g.fillStyle = '#ffff55'; g.fillRect(Math.min(x0, x0 + dir * len), wy - 1, len, 2);
          g.beginPath(); g.moveTo(x0 + dir * (len + 4), wy); g.lineTo(x0 + dir * len, wy - 3.5); g.lineTo(x0 + dir * len, wy + 3.5); g.closePath(); g.fill();
        }
        if (banner) {
          const by = (VH + EX) * 0.42;
          text(banner.text, VW / 2, by, banner.text.length > 22 ? 11 : 14, '#ffff55');
          if (banner.sub) text(banner.sub, VW / 2, by + 13, 7, '#fff');
        }
        g.save(); g.translate(0, EX);
        text('ROUND ' + S.round + '/' + S.rounds, VW / 2, VH - 6, fs, '#eee');
        if (S.phase === 'aim') {
          const t = cur();
          text(`${Math.round(t.ang)}\u00b0 ${Math.round(t.pow)}`, clamp(t.x, 24, VW - 24), t.y - 27, fs, '#fff');
        }
        floaters.forEach(f => text(f.text, clamp(f.x, 24, VW - 24), f.y, f.big ? 12 : fs + 1, f.col));
        g.restore();
        if (paused) { g.fillStyle = 'rgba(0,0,16,.6)'; g.fillRect(0, 0, VW, VH + EX); text('PAUSED', VW / 2, (VH + EX) * 0.45, 16, '#ffff55'); text('CLICK OR PRESS A KEY', VW / 2, (VH + EX) * 0.45 + 15, 8, '#fff'); }
      }
      function draw() {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.imageSmoothingEnabled = false;
        if (!S) { g.fillStyle = '#000010'; g.fillRect(0, 0, cv.width, cv.height); return; }
        drawScene();
        const sx = shake > 0 ? Math.round(rnd(-1.5, 1.5)) * (cv.width / VW) : 0, sy = shake > 0 ? Math.round(rnd(-1.5, 1.5)) * (cv.width / VW) : 0;
        if (sx || sy) { g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); }
        g.drawImage(buf, sx, sy, cv.width, cv.height);
        if (flashT > 0) { g.fillStyle = 'rgba(255,255,220,.35)'; g.fillRect(0, 0, cv.width, cv.height); }
        g.setTransform(cv.width / VW, 0, 0, cv.height / (VH + EX), 0, 0);
        if (S.tanks && S.phase !== 'title') drawHud();
      }
      function frame(now) {
        if (closed) return;
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
        if (!paused) update(dt);
        draw();
      }
      function fit() {
        if (closed) return;
        const cw = Math.max(100, wrap.clientWidth), ch = Math.max(80, wrap.clientHeight);
        const ex = Math.round(clamp(VW * ch / cw - VH, 0, 380));
        if (ex !== EX) { EX = ex; buf.height = VH + EX; if (S) { makeSky(); makeClouds(); } }
        scale = Math.min(cw / VW, ch / (VH + EX));
        const dpr = window.devicePixelRatio || 1;
        cv.style.width = Math.floor(VW * scale) + 'px'; cv.style.height = Math.floor((VH + EX) * scale) + 'px';
        cv.width = Math.max(1, Math.round(VW * scale * dpr)); cv.height = Math.max(1, Math.round((VH + EX) * scale * dpr));
      }

      /* ---------- title / new game setup ---------- */
      function setup() {
        stopWhistle();
        shells = []; expls = []; parts = []; floaters = []; banner = null; aiStep = null; drag = null;
        // a pretend battlefield for the backdrop
        S = { round: 1, rounds: 3, diff: opts.diff, tanks: makeTanks(3, ['cpu', 'cpu', 'cpu']) };
        genRound(true);
        const seg = (key, vals, extra = '') => `<div class="tkb-seg" data-k="${key}"${extra}>${vals.map(([v, l]) => `<button class="btn" data-v="${v}">${l}</button>`).join('')}</div>`;
        ov.innerHTML = `<div class="tkb-box raised">
          <h2>TANK BLAST</h2>
          <div class="tkb-sub">Hilltop Joystick Works presents: artillery for 2 to 4 tanks</div>
          <div class="tkb-lab">Number of tanks</div>${seg('n', [[2, '2 tanks'], [3, '3 tanks'], [4, '4 tanks']])}
          ${[0, 1, 2, 3].map(i => `<div class="tkb-pl" data-pl="${i}"><span class="tkb-sw" style="background:${TEAMS[i].b}">${TEAMS[i].name}</span><div class="tkb-seg" data-t="${i}"><button class="btn" data-v="human">Human</button><button class="btn" data-v="cpu">Computer</button></div></div>`).join('')}
          <div class="tkb-lab">Computer skill</div>${seg('diff', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']])}
          <div class="tkb-lab">Rounds</div>${seg('rounds', [[3, '3 rounds'], [5, '5 rounds'], [7, '7 rounds']])}
          <div class="tkb-row"><button class="btn" data-o="go"><b>Start!</b></button><button class="btn" data-o="how">How to play</button></div>
          <div class="tkb-rec">Matches won vs the computer: ${stats.won} of ${stats.played}</div>
        </div>`;
        ov.hidden = false;
        const upd = () => {
          ov.querySelectorAll('[data-k]').forEach(sg2 => sg2.querySelectorAll('.btn').forEach(bt => bt.classList.toggle('on', String(opts[sg2.dataset.k]) === bt.dataset.v)));
          ov.querySelectorAll('[data-t]').forEach(sg2 => sg2.querySelectorAll('.btn').forEach(bt => bt.classList.toggle('on', opts.types[+sg2.dataset.t] === bt.dataset.v)));
          ov.querySelectorAll('[data-pl]').forEach(r => { r.hidden = +r.dataset.pl >= opts.n; });
          ov.querySelector('[data-k=diff]').style.opacity = opts.types.slice(0, opts.n).includes('cpu') ? '' : '.45';
        };
        ov.querySelectorAll('[data-k]').forEach(sg2 => sg2.addEventListener('click', e => {
          const bt = e.target.closest('[data-v]'); if (!bt) return;
          const k = sg2.dataset.k; opts[k] = k === 'diff' ? bt.dataset.v : +bt.dataset.v;
          saveOpts(); upd(); api.sfx.click();
        }));
        ov.querySelectorAll('[data-t]').forEach(sg2 => sg2.addEventListener('click', e => {
          const bt = e.target.closest('[data-v]'); if (!bt) return;
          opts.types[+sg2.dataset.t] = bt.dataset.v;
          saveOpts(); upd(); api.sfx.click();
        }));
        ov.querySelector('[data-o=go]').onclick = () => { api.sfx.click(); startMatch(); };
        ov.querySelector('[data-o=how]').onclick = howTo;
        upd();
        msg('Choose your tanks and press Start!');
        syncPanel();
        ov.querySelector('[data-o=go]').focus();
      }

      /* ---------- input ---------- */
      const toW = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * VW, y: (e.clientY - r.top) / r.height * (VH + EX) - EX }; };
      function aimFrom(p) {
        const t = cur();
        const dx = p.x - t.x, dy = (t.y - 6) - p.y;
        if (Math.hypot(dx, dy) < 3) return;
        t.ang = clamp(Math.round(Math.atan2(Math.max(0, dy), dx) * 180 / Math.PI), 0, 180);
        t.pow = clamp(Math.round(Math.hypot(dx, dy) / 1.1), 0, 100);
        syncPanel();
      }
      cv.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (!humanAim()) return;
        aIn.blur(); pIn.blur();
        drag = { id: e.pointerId, moved: 0, x0: e.clientX, y0: e.clientY };
        try { cv.setPointerCapture(e.pointerId); } catch (err) {}
        aimFrom(toW(e));
      });
      cv.addEventListener('pointermove', e => {
        if (!drag || drag.id !== e.pointerId || !humanAim()) return;
        drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0));
        aimFrom(toW(e));
      });
      const endDrag = e => {
        if (!drag || drag.id !== e.pointerId) return;
        const d = drag; drag = null;
        if (e.type === 'pointerup' && humanAim()) { aimFrom(toW(e)); if (d.moved > 8) fire(); else msg('Aimed! Press FIRE (or drag and let go to fire).'); }
      };
      cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);
      cv.addEventListener('lostpointercapture', () => { drag = null; });

      W.onKey = e => {
        if (paused) { paused = false; e.preventDefault(); return; }
        if (!ov.hidden) {
          if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && S && S.phase === 'title') { e.preventDefault(); startMatch(); }
          return;
        }
        if (!humanAim()) return;
        const inInput = e.target === aIn || e.target === pIn;
        const big = e.shiftKey ? 5 : 1;
        if (e.key === 'Enter' || (e.key === ' ' && !inInput)) { e.preventDefault(); readInputs(); fire(); return; }
        if (e.key === 'Tab' || e.key === 'w' || e.key === 'W') { e.preventDefault(); cycleWeapon(e.shiftKey && e.key === 'Tab' ? -1 : 1); }
        else if (e.key === 'q' || e.key === 'Q') { e.preventDefault(); cycleWeapon(-1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); nudge('a', big); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); nudge('a', -big); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); nudge('p', big); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); nudge('p', -big); }
        else if (e.key === 'PageUp') { e.preventDefault(); nudge('p', 10); }
        else if (e.key === 'PageDown') { e.preventDefault(); nudge('p', -10); }
        else if (!inInput && /^\d$/.test(e.key)) { aIn.focus(); aIn.value = ''; }
      };
      W.onMin = () => { paused = true; clearInterval(rep); rep = null; drag = null; stopWhistle(); };
      W.body.addEventListener('pointerdown', () => { paused = false; }, true);
      W.onResize = fit;
      W.onClose = () => { closed = true; cancelAnimationFrame(raf); clearInterval(rep); rep = null; stopWhistle(); };
      fit();
      setup();
      requestAnimationFrame(t => { last = t; fit(); frame(t); });
    }
  });
})();
