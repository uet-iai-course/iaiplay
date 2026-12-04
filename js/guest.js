/* IAI Playground – Quiz Guest (WebRTC via PeerJS) */
(() => {
  'use strict';
  const { $, $$, SHAPES, COLORS, Sfx, peerId, fmtPin, mascot, confetti, bindMute } = IAI;

  const MAX_RETRY = 12;
  const token = (() => {
    let t = sessionStorage.getItem('iai-token');
    if (!t) {
      t = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, '').slice(0, 24);
      sessionStorage.setItem('iai-token', t);
    }
    return t;
  })();

  const S = { pin: '', name: '', peer: null, conn: null, joined: false, done: false, retry: 0, retryTimer: null, answered: false, score: 0, notFound: 0 };

  /* ---------- helpers ---------- */
  const SCREENS = ['pin', 'name', 'connecting', 'lobby', 'ready', 'pad', 'wait', 'result', 'end', 'closed'];
  function show(id) {
    SCREENS.forEach((s) => $('#s-' + s).classList.toggle('hidden', s !== id));
    const inGame = !['pin', 'name', 'connecting', 'closed'].includes(id);
    $('#g-top').classList.toggle('hidden', !inGame);
    $('#g-bar').classList.toggle('hidden', !inGame);
    window.scrollTo(0, 0);
  }
  function fail(el, msg) {
    const e = $(el);
    e.textContent = msg;
    e.classList.toggle('hidden', !msg);
  }
  const info = (t) => ($('#g-info').textContent = t);
  const setScore = (n) => { S.score = n; $('#g-score').textContent = n; };

  /* ---------- Step 1 / 2: PIN & name ---------- */
  function initForms() {
    IAI.getPeerOptions(); // lấy sẵn thông tin TURN
    $('#mascot-pin').innerHTML = mascot();
    $('#mascot-lobby').innerHTML = mascot();
    bindMute($('#btn-mute'));

    const inPin = $('#in-pin');
    inPin.addEventListener('input', () => { inPin.value = inPin.value.replace(/\D/g, '').slice(0, 6); fail('#err-pin', ''); });

    $('#form-pin').addEventListener('submit', (e) => {
      e.preventDefault();
      Sfx.pop();
      if (inPin.value.length !== 6) return fail('#err-pin', 'Mã PIN gồm 6 chữ số');
      goName(inPin.value);
    });
    $('#form-name').addEventListener('submit', (e) => {
      e.preventDefault();
      const n = $('#in-name').value.trim();
      if (!n) return fail('#err-name', 'Hãy nhập biệt danh của bạn');
      Sfx.pop();
      S.name = n;
      sessionStorage.setItem('iai-name', n);
      S.done = false;
      S.joined = false;
      S.retry = 0;
      S.notFound = 0;
      connect();
    });
    $('#btn-back-pin').addEventListener('click', () => show('pin'));

    const saved = sessionStorage.getItem('iai-name');
    if (saved) $('#in-name').value = saved;

    const p = new URLSearchParams(location.search).get('pin');
    if (p && /^\d{6}$/.test(p)) { inPin.value = p; goName(p); } else show('pin');
  }

  function goName(pin) {
    S.pin = pin;
    $('#name-pin').textContent = fmtPin(pin);
    fail('#err-name', '');
    show('name');
    setTimeout(() => $('#in-name').focus(), 50);
  }

  /* ---------- WebRTC connection ---------- */
  async function connect() {
    show('connecting');
    if (S.peer && !S.peer.destroyed && S.peer.open) return dial();
    if (S.peer && !S.peer.destroyed) return; // đang mở, sẽ dial khi open
    if (S.creating) return;
    if (typeof Peer === 'undefined') return backTo('pin', 'Không tải được thư viện WebRTC. Kiểm tra mạng!');
    S.creating = true;
    const opts = await IAI.getPeerOptions(); // STUN + TURN (nếu đã cấu hình)
    S.creating = false;
    if (S.peer && !S.peer.destroyed) return;
    const peer = new Peer(undefined, opts);
    S.peer = peer;
    peer.on('open', dial);
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => !peer.destroyed && peer.reconnect(), 1000); });
    peer.on('error', onPeerError);
  }

  function dial() {
    clearTimeout(S.retryTimer);
    if (S.done) return;
    const conn = S.peer.connect(peerId(S.pin), { reliable: true, serialization: 'json' });
    S.conn = conn;
    let opened = false;
    let ice = 'new';
    let lastErr = '';
    try {
      const pc = conn.peerConnection;
      pc.addEventListener('iceconnectionstatechange', () => { ice = pc.iceConnectionState; });
    } catch { /* ignore */ }
    const netMsg = () =>
      `Đã tìm thấy phòng nhưng không thiết lập được kết nối trực tiếp tới Host (ICE: ${ice}${lastErr ? ', ' + lastErr : ''}). ` +
      'Thường do hai thiết bị khác mạng và tường lửa/NAT chặn WebRTC. Hãy thử cùng Wi‑Fi, tắt VPN, hoặc cấu hình máy chủ TURN trong js/config.js.';
    const guard = setTimeout(() => {
      if (opened || S.conn !== conn) return;
      try { conn.close(); } catch { /* ignore */ }
      if (S.joined) return onLost();
      backTo('pin', netMsg());
    }, 20000);
    conn.on('open', () => {
      opened = true;
      clearTimeout(guard);
      conn.send({ t: 'join', name: S.name, token });
    });
    conn.on('data', onData);
    conn.on('close', () => {
      clearTimeout(guard);
      if (S.conn !== conn) return;
      if (!opened && !S.joined && !S.done) return backTo('pin', netMsg());
      onLost();
    });
    conn.on('error', (e) => { lastErr = (e && (e.type || e.message)) || 'error'; });
  }

  function onPeerError(e) {
    if (e.type === 'peer-unavailable') {
      if (S.joined) return onLost(true);
      return backTo('pin', 'Không tìm thấy phòng với mã PIN này. Kiểm tra lại mã, và chắc chắn Host vẫn đang mở trang phòng chờ.');
    }
    if (S.done) return;
    if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error' || e.type === 'socket-closed') {
      if (S.joined) return onLost();
      return backTo('pin', 'Không kết nối được máy chủ tín hiệu. Thử lại sau!');
    }
    if (!S.joined) backTo('pin', 'Lỗi kết nối (' + e.type + ')');
  }

  function onLost() {
    if (S.done) return;
    if (!S.joined) return backTo('pin', 'Không kết nối được tới phòng. Thử lại nhé!');
    if (++S.retry > MAX_RETRY) return closed('Mất kết nối', 'Không thể kết nối lại với phòng.');
    $('#reconnect').classList.remove('hidden');
    clearTimeout(S.retryTimer);
    S.retryTimer = setTimeout(() => {
      if (S.peer && !S.peer.destroyed && S.peer.open) dial();
      else if (S.peer && !S.peer.destroyed && S.peer.disconnected) { S.peer.reconnect(); S.retryTimer = setTimeout(onLost, 2500); }
      else { S.peer = null; connect(); }
    }, 2000);
  }

  function backTo(screen, msg) {
    S.done = true;
    clearTimeout(S.retryTimer);
    S.conn = null;
    try { S.peer && S.peer.destroy(); } catch { /* ignore */ }
    S.peer = null;
    $('#reconnect').classList.add('hidden');
    if (screen === 'pin') { show('pin'); fail('#err-pin', msg); } else { show('name'); fail('#err-name', msg); }
    S.done = false;
  }

  function closed(title, sub) {
    S.done = true;
    clearTimeout(S.retryTimer);
    S.conn = null;
    $('#reconnect').classList.add('hidden');
    try { S.peer && S.peer.destroy(); } catch { /* ignore */ }
    $('#closed-title').textContent = title;
    $('#closed-sub').textContent = sub || '';
    show('closed');
  }

  /* ---------- Messages from host ---------- */
  function onData(m) {
    if (!m || typeof m !== 'object') return;
    $('#reconnect').classList.add('hidden');
    switch (m.t) {
      case 'joined':
        S.joined = true;
        S.retry = 0;
        S.name = m.name;
        $('#g-name').textContent = m.name;
        $('#lobby-name').textContent = m.name;
        Sfx.join();
        info('Phòng chờ');
        show('lobby');
        break;
      case 'rejected':
        S.done = true;
        S.conn = null;
        try { S.peer && S.peer.destroy(); } catch { /* ignore */ }
        S.peer = null;
        show('name');
        fail('#err-name', m.reason || 'Không thể vào phòng');
        S.done = false;
        break;
      case 'lobby':
        setScore(0);
        info('Phòng chờ');
        show('lobby');
        break;
      case 'ready':
        info(`Câu ${m.index + 1}/${m.total}`);
        $('#ready-q').textContent = `Câu ${m.index + 1} / ${m.total}`;
        S.answered = false;
        show('ready');
        Sfx.tick();
        break;
      case 'question': showPad(m); break;
      case 'answered': showWait(m.choice); break;
      case 'result': showResult(m); break;
      case 'end': showEnd(m); break;
      case 'kicked': closed('Bạn đã bị mời ra', 'Host đã mời bạn ra khỏi phòng.'); break;
      case 'closed': closed('Phòng đã đóng', 'Host đã đóng phòng chơi.'); break;
    }
  }

  /* ---------- Gameplay screens ---------- */
  function showPad(m) {
    info(`Câu ${m.index + 1}/${m.total}`);
    S.answered = false;
    const idx = m.active.map((a, i) => (a ? i : -1)).filter((i) => i >= 0);
    const pad = $('#pad');
    const n = idx.length;
    pad.className = 'flex-1 grid gap-3 sm:gap-4 ' + (n <= 2 ? 'grid-cols-1' : 'grid-cols-2');
    pad.innerHTML = idx
      .map((i, k) => `<button class="pad ans-${i} pop-in ${n === 3 && k === 2 ? 'col-span-2' : ''}" data-i="${i}" style="animation-delay:${k * 0.06}s"><span class="ico">${SHAPES[i]}</span></button>`)
      .join('');
    show('pad'); // phải hiện màn hình trước, vì phần tử đang display:none thì không chạy được animation
    runTimeBar(m.ms, m.time * 1000);
    Sfx.start();
  }

  /* Thanh thời gian: cập nhật bằng requestAnimationFrame (ổn định hơn CSS transition khi vừa đổi màn hình) */
  let barTimer = null;
  function runTimeBar(remainMs, totalMs) {
    const bar = $('#timebar');
    const end = performance.now() + remainMs;
    clearInterval(barTimer);
    bar.style.transition = 'none';
    const step = () => {
      const left = Math.max(0, end - performance.now());
      bar.style.width = Math.min(100, (left / totalMs) * 100) + '%';
      bar.style.background = left / totalMs < 0.25 ? '#e21b3c' : '';
      if (left <= 0 || $('#s-pad').classList.contains('hidden')) clearInterval(barTimer); // hết giờ hoặc đã sang màn khác
    };
    step();
    barTimer = setInterval(step, 100);
  }

  function showWait(choice) {
    S.answered = true;
    const w = $('#wait-shape');
    w.style.background = COLORS[choice];
    w.innerHTML = SHAPES[choice];
    show('wait');
  }

  function showResult(m) {
    const sec = $('#s-result');
    sec.dataset.mood = m.correct ? 'correct' : 'wrong';
    $('#r-icon').textContent = m.correct ? '✔' : m.timeout ? '⏰' : '✖';
    $('#r-title').textContent = m.correct ? 'Chính xác!' : m.timeout ? 'Hết giờ!' : 'Sai rồi!';
    $('#r-points').textContent = m.correct ? '+' + m.points : '+0';
    $('#r-sub').textContent = m.correct
      ? (m.streak > 1 ? `🔥 Chuỗi ${m.streak} câu đúng liên tiếp!` : 'Giữ phong độ nhé!')
      : 'Đừng nản, câu sau gỡ lại nào!';
    let rank = `Hạng ${m.rank}/${m.total}`;
    if (m.rank === 1) rank = '🥇 Bạn đang dẫn đầu!';
    else if (m.behind) rank += ` · kém ${m.behind.name} ${m.behind.diff} điểm`;
    $('#r-rank').textContent = rank;
    $('#r-next').textContent = m.last ? 'Chờ kết quả cuối cùng…' : 'Chờ câu tiếp theo…';
    setScore(m.score);
    show('result');
    if (m.correct) Sfx.correct(); else Sfx.wrong();
    const icon = $('#r-icon');
    icon.classList.remove('shake');
    if (!m.correct) { void icon.offsetWidth; icon.classList.add('shake'); }
  }

  function showEnd(m) {
    setScore(m.score);
    info('Kết thúc');
    $('#end-medal').textContent = m.rank === 1 ? '🥇' : m.rank === 2 ? '🥈' : m.rank === 3 ? '🥉' : '🎉';
    $('#end-title').textContent = m.rank <= 3 ? `Hạng ${m.rank}! Quá đỉnh!` : `Bạn xếp hạng ${m.rank}/${m.total}`;
    $('#end-score').textContent = m.score;
    $('#end-detail').textContent = `Đúng ${m.correct}/${m.questions} câu · Hạng ${m.rank}/${m.total}`;
    show('end');
    if (m.rank <= 3) { Sfx.fanfare(); confetti(); } else Sfx.correct();
  }

  /* ---------- Answer click ---------- */
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#pad .pad');
    if (!b || S.answered || !S.conn || !S.conn.open) return;
    const choice = +b.dataset.i;
    S.conn.send({ t: 'answer', choice });
    Sfx.pop();
    showWait(choice);
  });

  document.addEventListener('DOMContentLoaded', initForms);
})();
