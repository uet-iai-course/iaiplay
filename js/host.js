/* IAI Playground – Quiz Host (WebRTC via PeerJS) */
(() => {
  'use strict';
  const { $, $$, esc, COLORS, SHAPES, Sfx, toast, peerId, fmtPin, mascot, confetti, countUp, bindMute } = IAI;

  const STORE = 'iai-playground-quiz-v1';
  const TIMES = [5, 10, 20, 30, 60, 90, 120];
  const READY_SECONDS = 3;
  const RING_C = 326.7;

  /* ------------------------------------------------------------------ */
  /* Quiz data                                                           */
  /* ------------------------------------------------------------------ */
  const SAMPLE = {
    title: 'Khám phá Trí tuệ nhân tạo',
    questions: [
      { q: 'AI là viết tắt của cụm từ nào?', time: 20, correct: 0, answers: ['Artificial Intelligence', 'Automatic Internet', 'Advanced Interface', 'Animated Information'] },
      { q: 'Ngôn ngữ lập trình nào phổ biến nhất trong nghiên cứu Machine Learning?', time: 20, correct: 2, answers: ['COBOL', 'Pascal', 'Python', 'Assembly'] },
      { q: 'Mạng nơ-ron nhân tạo được lấy cảm hứng từ bộ phận nào của cơ thể?', time: 20, correct: 1, answers: ['Trái tim', 'Bộ não', 'Lá phổi', 'Lá gan'] },
      { q: 'ChatGPT là một mô hình ngôn ngữ lớn (LLM).', time: 10, correct: 0, answers: ['Đúng', 'Sai', '', ''] },
      { q: 'Công nghệ nào cho phép các trình duyệt gửi dữ liệu trực tiếp cho nhau (peer-to-peer)?', time: 30, correct: 3, answers: ['FTP', 'SMTP', 'SSH', 'WebRTC'] },
      { q: 'Tập dữ liệu dùng để dạy cho mô hình học máy được gọi là gì?', time: 20, correct: 1, answers: ['Dữ liệu in ấn', 'Dữ liệu huấn luyện', 'Dữ liệu nén', 'Dữ liệu ẩn'] },
    ],
  };

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const blankQ = () => ({ q: '', time: 20, correct: 0, answers: ['', '', '', ''] });

  function normQ(x) {
    const answers = Array.from({ length: 4 }, (_, i) => String((x.answers || [])[i] ?? '').slice(0, 100));
    const correct = Number.isInteger(+x.correct) && +x.correct >= 0 && +x.correct < 4 ? +x.correct : 0;
    return { q: String(x.q ?? '').slice(0, 300), time: TIMES.includes(+x.time) ? +x.time : 20, correct, answers };
  }
  function loadQuiz() {
    try {
      const d = JSON.parse(localStorage.getItem(STORE));
      if (d && Array.isArray(d.questions) && d.questions.length) return { title: String(d.title || ''), questions: d.questions.map(normQ) };
    } catch { /* ignore */ }
    return null;
  }
  const persist = () => localStorage.setItem(STORE, JSON.stringify(quiz));

  let quiz = loadQuiz() || clone(SAMPLE);
  let sel = 0;

  /* ------------------------------------------------------------------ */
  /* Screens                                                             */
  /* ------------------------------------------------------------------ */
  function show(name) {
    $$('main > .screen').forEach((s) => s.classList.add('hidden'));
    $('#screen-' + name).classList.remove('hidden');
    $('#hud').classList.toggle('hidden', name === 'editor');
    window.scrollTo(0, 0);
  }
  function hud() {
    const total = game.questions.length;
    $('#hud-q').textContent = game.phase === 'lobby' ? 'Phòng chờ' : `Câu ${Math.max(game.qIndex + 1, 1)}/${total}`;
    $('#hud-pin').textContent = game.pin ? fmtPin(game.pin) : '';
    $('#hud-players').textContent = game.players.size;
  }

  /* ------------------------------------------------------------------ */
  /* Editor                                                              */
  /* ------------------------------------------------------------------ */
  function renderList() {
    $('#q-list').innerHTML = quiz.questions
      .map(
        (q, i) => `
      <button class="q-item ${i === sel ? 'active' : ''}" data-i="${i}">
        <span class="q-num">${i + 1}</span>
        <span class="q-preview">${q.q.trim() ? esc(q.q) : '<i class="opacity-60">Câu hỏi trống</i>'}</span>
        <span class="q-dots">${q.answers.map((a, k) => `<i style="background:${COLORS[k]};opacity:${a.trim() ? 1 : 0.2}"></i>`).join('')}</span>
      </button>`
      )
      .join('');
  }

  function renderDetail() {
    const q = quiz.questions[sel];
    const n = quiz.questions.length;
    $('#q-editor').innerHTML = `
      <div class="card p-4 sm:p-5 space-y-4">
        <div class="flex flex-wrap items-center gap-2 justify-between">
          <h3 class="font-display text-2xl">Câu hỏi ${sel + 1} <span class="opacity-50 text-lg">/ ${n}</span></h3>
          <div class="flex flex-wrap gap-2">
            <button class="btn btn-white !text-sm !px-3 !py-1" data-act="up" ${sel === 0 ? 'disabled' : ''} title="Chuyển lên">↑</button>
            <button class="btn btn-white !text-sm !px-3 !py-1" data-act="down" ${sel === n - 1 ? 'disabled' : ''} title="Chuyển xuống">↓</button>
            <button class="btn btn-white !text-sm !px-3 !py-1" data-act="dup">📄 Nhân đôi</button>
            <button class="btn btn-red !text-sm !px-3 !py-1" data-act="del" ${n === 1 ? 'disabled' : ''}>🗑 Xóa</button>
          </div>
        </div>
        <textarea id="q-text" rows="3" maxlength="300" class="input !text-2xl" placeholder="Nhập câu hỏi của bạn ở đây...">${esc(q.q)}</textarea>
        <div class="flex flex-wrap items-center gap-3">
          <label class="font-display text-lg">⏱ Thời gian</label>
          <select id="q-time" class="input !w-auto">
            ${TIMES.map((t) => `<option value="${t}" ${t === q.time ? 'selected' : ''}>${t} giây</option>`).join('')}
          </select>
          <button class="btn btn-purple !text-sm !px-3 !py-1 ml-auto" data-act="tf">✔✖ Mẫu Đúng/Sai</button>
        </div>
        <div class="grid sm:grid-cols-2 gap-4 pb-1">
          ${q.answers
            .map(
              (a, i) => `
            <div class="ans-edit ans-${i}">
              <span class="ico">${SHAPES[i]}</span>
              <input data-ans="${i}" maxlength="100" value="${esc(a)}" placeholder="Đáp án ${i + 1}${i > 1 ? ' (không bắt buộc)' : ''}">
              <button class="tick ${q.correct === i ? 'on' : ''}" data-correct="${i}" title="Đặt làm đáp án đúng">✓</button>
            </div>`
            )
            .join('')}
        </div>
        <p class="text-sm font-medium opacity-60">Nhấn vào dấu ✓ để chọn đáp án đúng. Có thể bỏ trống đáp án 3 và 4.</p>
      </div>`;
  }

  function renderEditor() {
    $('#quiz-title').value = quiz.title;
    renderList();
    renderDetail();
  }

  function validate() {
    for (let i = 0; i < quiz.questions.length; i++) {
      const q = quiz.questions[i];
      if (!q.q.trim()) return [i, `Câu ${i + 1}: chưa nhập nội dung câu hỏi`];
      if (q.answers.filter((a) => a.trim()).length < 2) return [i, `Câu ${i + 1}: cần ít nhất 2 đáp án`];
      if (!q.answers[q.correct].trim()) return [i, `Câu ${i + 1}: đáp án đúng đang để trống`];
    }
    return null;
  }

  function initEditor() {
    $('#q-list').addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      sel = +b.dataset.i;
      renderList();
      renderDetail();
    });

    $('#q-editor').addEventListener('input', (e) => {
      const q = quiz.questions[sel];
      const t = e.target;
      if (t.id === 'q-text') q.q = t.value;
      else if (t.dataset.ans !== undefined) q.answers[+t.dataset.ans] = t.value;
      else if (t.id === 'q-time') q.time = +t.value;
      else return;
      persist();
      renderList();
    });

    $('#q-editor').addEventListener('click', (e) => {
      const q = quiz.questions[sel];
      const c = e.target.closest('[data-correct]');
      if (c) {
        q.correct = +c.dataset.correct;
        persist();
        Sfx.pop();
        return renderDetail();
      }
      const a = e.target.closest('[data-act]');
      if (!a || a.disabled) return;
      const list = quiz.questions;
      switch (a.dataset.act) {
        case 'dup': list.splice(sel + 1, 0, clone(q)); sel++; break;
        case 'del': list.splice(sel, 1); sel = Math.min(sel, list.length - 1); break;
        case 'up': [list[sel - 1], list[sel]] = [list[sel], list[sel - 1]]; sel--; break;
        case 'down': [list[sel + 1], list[sel]] = [list[sel], list[sel + 1]]; sel++; break;
        case 'tf': q.answers = ['Đúng', 'Sai', '', '']; q.correct = 0; break;
      }
      persist();
      renderList();
      renderDetail();
    });

    $('#quiz-title').addEventListener('input', (e) => { quiz.title = e.target.value; persist(); });

    $('#btn-add').addEventListener('click', () => {
      quiz.questions.push(blankQ());
      sel = quiz.questions.length - 1;
      persist();
      renderEditor();
      Sfx.pop();
      $('#q-text').focus();
    });

    $('#btn-export').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(quiz, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (quiz.title.trim() || 'quiz').replace(/[^\w\-]+/g, '_') + '.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    $('#btn-import').addEventListener('click', () => $('#file-import').click());
    $('#file-import').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (!d || !Array.isArray(d.questions) || !d.questions.length) throw new Error('empty');
        quiz = { title: String(d.title || ''), questions: d.questions.slice(0, 100).map(normQ) };
        sel = 0;
        persist();
        renderEditor();
        toast('Đã nhập ' + quiz.questions.length + ' câu hỏi');
      } catch {
        toast('File không hợp lệ. Hãy chọn file .json xuất từ IAI Playground.');
      }
    });

    $('#btn-shuffle').addEventListener('click', shuffleAnswers);
    $('#btn-create').addEventListener('click', createRoom);
  }

  /* Xáo trộn vị trí các đáp án (có nội dung) của mọi câu hỏi; đáp án đúng đi theo nội dung của nó */
  function shuffleAnswers() {
    let changed = 0;
    quiz.questions.forEach((q) => {
      const items = q.answers.map((a, i) => ({ a, i })).filter((x) => x.a.trim());
      if (items.length < 2) return;
      // vị trí hiện tại của đáp án đúng trong danh sách đã lọc (đáp án đúng luôn phải đổi chỗ sau khi xáo)
      const oldPos = items.findIndex((x) => x.i === q.correct);
      let arr;
      for (let tries = 0; tries < 50; tries++) {
        arr = items.slice();
        for (let i = arr.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        if (oldPos < 0 || arr[oldPos].i !== q.correct) break;
      }
      const answers = ['', '', '', ''];
      let correct = q.correct;
      arr.forEach((x, k) => {
        answers[k] = x.a;
        if (x.i === q.correct) correct = k;
      });
      q.answers = answers;
      q.correct = correct;
      changed++;
    });
    persist();
    renderEditor();
    Sfx.pop();
    toast(changed ? `🔀 Đã xáo đáp án của ${changed} câu hỏi` : 'Không có câu hỏi nào để xáo');
  }

  /* ------------------------------------------------------------------ */
  /* Game state & WebRTC                                                 */
  /* ------------------------------------------------------------------ */
  const game = {
    phase: 'editor', // editor | lobby | ready | question | results | scoreboard | podium
    pin: null,
    peer: null,
    players: new Map(), // token -> player
    questions: [],
    qIndex: -1,
    qStart: 0,
    qEnd: 0,
    timer: null,
    counts: [0, 0, 0, 0],
  };

  let orderSeq = 0; // thứ tự vào phòng, dùng để xếp hạng ổn định khi bằng điểm
  const send = (conn, m) => { try { if (conn && conn.open) conn.send(m); } catch { /* ignore */ } };
  const broadcast = (m) => game.players.forEach((p) => p.connected && send(p.conn, m));
  const playerByConn = (conn) => { for (const p of game.players.values()) if (p.conn === conn) return p; return null; };
  const connectedPlayers = () => [...game.players.values()].filter((p) => p.connected);

  function createRoom() {
    const err = validate();
    if (err) {
      sel = err[0];
      renderEditor();
      return toast(err[1]);
    }
    if (typeof Peer === 'undefined') return toast('Không tải được thư viện WebRTC (PeerJS). Kiểm tra kết nối mạng.');
    Sfx.pop();
    const btn = $('#btn-create');
    btn.disabled = true;
    btn.textContent = 'Đang tạo phòng…';
    game.questions = quiz.questions.map((q) => ({ q: q.q.trim(), time: q.time, correct: q.correct, answers: q.answers.map((a) => a.trim()) }));
    openPeer(0, () => { btn.disabled = false; btn.textContent = '▶ Tạo phòng'; });
  }

  async function openPeer(attempt, onFail) {
    const pin = String(Math.floor(100000 + Math.random() * 900000));
    const opts = await IAI.getPeerOptions(); // STUN + TURN (nếu đã cấu hình)
    const peer = new Peer(peerId(pin), opts);
    let opened = false;
    peer.on('open', () => {
      opened = true;
      game.pin = pin;
      game.peer = peer;
      $('#btn-create').disabled = false;
      $('#btn-create').textContent = '▶ Tạo phòng';
      enterLobby();
    });
    peer.on('connection', onConn);
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => !peer.destroyed && peer.reconnect(), 1000); });
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id' && attempt < 5 && !opened) { peer.destroy(); return openPeer(attempt + 1, onFail); }
      if (!opened) { toast('Không thể kết nối máy chủ tín hiệu (' + e.type + '). Thử lại nhé!'); onFail && onFail(); }
    });
  }

  function onConn(conn) {
    conn.on('data', (d) => handle(conn, d));
    conn.on('close', () => onClose(conn));
    conn.on('error', () => onClose(conn));
  }

  function handle(conn, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'join') return onJoin(conn, m);
    const p = playerByConn(conn);
    if (!p) return;
    if (m.t === 'answer') onAnswer(p, m);
  }

  function reject(conn, reason) {
    send(conn, { t: 'rejected', reason });
    setTimeout(() => { try { conn.close(); } catch { /* ignore */ } }, 400);
  }

  function onJoin(conn, m) {
    const token = String(m.token || '').slice(0, 40);
    const name = String(m.name || '').trim().slice(0, 20);
    if (!token) return reject(conn, 'Dữ liệu không hợp lệ');

    let p = game.players.get(token);
    if (p) { // quay lại sau khi mất kết nối
      p.conn = conn;
      p.connected = true;
      send(conn, { t: 'joined', name: p.name });
      send(conn, stateFor(p));
      refreshPlayers();
      if (game.phase === 'question') checkAllAnswered();
      return;
    }
    if (game.phase !== 'lobby') return reject(conn, 'Trò chơi đã bắt đầu, bạn không thể vào lúc này.');
    if (!name) return reject(conn, 'Hãy nhập biệt danh của bạn');
    if ([...game.players.values()].some((x) => x.name.toLowerCase() === name.toLowerCase())) return reject(conn, 'Biệt danh này đã có người dùng, hãy chọn tên khác!');
    if (game.players.size >= 100) return reject(conn, 'Phòng đã đầy');

    p = { token, name, conn, joinOrder: orderSeq++, connected: true, score: 0, streak: 0, answered: false, choice: null, elapsed: 0, lastResult: null, rank: 0, history: [] };
    game.players.set(token, p);
    send(conn, { t: 'joined', name });
    Sfx.join();
    refreshPlayers();
  }

  function onClose(conn) {
    const p = playerByConn(conn);
    if (!p) return;
    p.connected = false;
    if (game.phase === 'lobby') game.players.delete(p.token);
    refreshPlayers();
    if (game.phase === 'question') checkAllAnswered();
  }

  function stateFor(p) {
    const total = game.questions.length;
    switch (game.phase) {
      case 'lobby': return { t: 'lobby' };
      case 'ready': return { t: 'ready', index: game.qIndex, total };
      case 'closing':
      case 'question': return p.answered ? { t: 'answered', choice: p.choice } : questionMsg();
      case 'results':
      case 'scoreboard': return p.lastResult || { t: 'lobby' };
      case 'podium': return endMsg(p);
      default: return { t: 'lobby' };
    }
  }

  /* ------------------------------------------------------------------ */
  /* Lobby                                                               */
  /* ------------------------------------------------------------------ */
  function joinLink() {
    const u = new URL('play.html', location.href);
    u.search = '?pin=' + game.pin;
    return u.href;
  }

  function enterLobby() {
    game.phase = 'lobby';
    game.qIndex = -1;
    $('#pin-display').textContent = fmtPin(game.pin);
    const base = new URL('play.html', location.href);
    $('#join-url').textContent = base.host ? base.host + base.pathname : 'play.html';
    const local = ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname);
    const warn = $('#file-warn');
    warn.classList.toggle('hidden', !local);
    warn.textContent = location.protocol === 'file:'
      ? '⚠ Bạn đang mở bằng file://. Hãy chạy qua máy chủ web (ví dụ npx serve) để thiết bị khác truy cập được.'
      : '⚠ Bạn đang dùng "localhost" nên chỉ máy này vào được. Với thiết bị khác, hãy mở trang Host bằng địa chỉ IP của máy (vd http://192.168.1.x:' + (location.port || 80) + '/host.html) hoặc đưa web lên hosting.';
    $('#qr').src = 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=0&data=' + encodeURIComponent(joinLink());
    $('#qr').style.visibility = 'visible';
    $('#qr').onerror = () => ($('#qr').style.visibility = 'hidden');
    $('#players').innerHTML = '';
    show('lobby');
    refreshPlayers();
    Sfx.start();
  }

  function refreshPlayers() {
    hud();
    const box = $('#players');
    if (game.phase === 'lobby') {
      const have = new Set($$('.chip', box).map((c) => c.dataset.t));
      const want = new Set(game.players.keys());
      $$('.chip', box).forEach((c) => !want.has(c.dataset.t) && c.remove());
      game.players.forEach((p, token) => {
        if (have.has(token)) return;
        const b = document.createElement('button');
        b.className = 'chip';
        b.dataset.t = token;
        b.textContent = p.name;
        b.title = 'Nhấn để mời ra khỏi phòng';
        box.appendChild(b);
      });
      $('#lobby-count').textContent = game.players.size;
      $('#btn-start').disabled = game.players.size < 1;
      $('#waiting').classList.toggle('hidden', game.players.size > 0);
    }
    if (game.phase === 'question') $('#ans-count').textContent = answeredCount();
  }

  /* ------------------------------------------------------------------ */
  /* Game flow                                                           */
  /* ------------------------------------------------------------------ */
  function beginGame() {
    game.players.forEach((p) => { p.score = 0; p.streak = 0; p.history = []; p.lastResult = null; });
    game.qIndex = -1;
    Sfx.start();
    nextQuestion();
  }

  function nextQuestion() {
    game.qIndex++;
    if (game.qIndex >= game.questions.length) return showPodium();
    const q = game.questions[game.qIndex];
    game.phase = 'ready';
    game.players.forEach((p) => { p.answered = false; p.choice = null; p.lastResult = null; });
    broadcast({ t: 'ready', index: game.qIndex, total: game.questions.length });

    $('#ready-num').textContent = `Câu ${game.qIndex + 1} / ${game.questions.length}`;
    $('#ready-text').textContent = q.q;
    show('ready');
    hud();

    let c = READY_SECONDS;
    const el = $('#ready-count');
    el.textContent = c;
    Sfx.tick();
    clearInterval(game.timer);
    game.timer = setInterval(() => {
      c--;
      if (c <= 0) { clearInterval(game.timer); startQuestion(); return; }
      el.textContent = c;
      el.classList.remove('pop-in'); void el.offsetWidth; el.classList.add('pop-in');
      Sfx.tick();
    }, 1000);
  }

  const activeFlags = () => game.questions[game.qIndex].answers.map((a) => !!a);
  function questionMsg() {
    const q = game.questions[game.qIndex];
    return { t: 'question', index: game.qIndex, total: game.questions.length, ms: Math.max(0, Math.round(game.qEnd - performance.now())), time: q.time, active: activeFlags() };
  }

  function startQuestion() {
    const q = game.questions[game.qIndex];
    game.phase = 'question';
    game.counts = [0, 0, 0, 0];
    game.qStart = performance.now();
    game.qEnd = game.qStart + q.time * 1000;
    broadcast(questionMsg());

    $('#q-title').textContent = q.q;
    $('#ans-count').textContent = '0';
    $('#q-mascot').innerHTML = mascot();
    const shown = q.answers.map((a, i) => ({ a, i })).filter((x) => x.a);
    $('#host-answers').innerHTML = shown
      .map(({ a, i }, k) => `<div class="ans ans-${i} pop-in ${shown.length % 2 === 1 && k === shown.length - 1 ? 'sm:col-span-2' : ''}" style="animation-delay:${k * 0.07}s"><span class="ico">${SHAPES[i]}</span><span class="break-words min-w-0">${esc(a)}</span></div>`)
      .join('');
    show('question');
    hud();
    updateTimer();
    clearInterval(game.timer);
    game.timer = setInterval(updateTimer, 100);
  }

  function updateTimer() {
    const left = game.qEnd - performance.now();
    const total = game.questions[game.qIndex].time * 1000;
    const secs = Math.max(0, Math.ceil(left / 1000));
    const num = $('#timer-num');
    if (num.textContent != secs) {
      num.textContent = secs;
      if (secs <= 5 && secs > 0) Sfx.tick();
    }
    $('#ring').style.strokeDashoffset = RING_C * (1 - Math.max(0, left) / total);
    if (left <= 0) endQuestion();
  }

  const answeredCount = () => [...game.players.values()].filter((p) => p.answered).length;

  function onAnswer(p, m) {
    if (game.phase !== 'question' || p.answered) return;
    const c = Number(m.choice);
    const q = game.questions[game.qIndex];
    if (!Number.isInteger(c) || c < 0 || c > 3 || !q.answers[c]) return;
    p.answered = true;
    p.choice = c;
    p.elapsed = performance.now() - game.qStart;
    game.counts[c]++;
    send(p.conn, { t: 'answered', choice: c });
    $('#ans-count').textContent = answeredCount();
    checkAllAnswered();
  }

  function checkAllAnswered() {
    if (game.phase !== 'question') return;
    const live = connectedPlayers();
    if (live.length && live.every((p) => p.answered)) {
      game.phase = 'closing'; // tránh gọi lặp
      setTimeout(() => { game.phase = 'question'; endQuestion(); }, 700);
    }
  }

  function ranking() {
    return [...game.players.values()].sort((a, b) => b.score - a.score || a.joinOrder - b.joinOrder);
  }

  function endQuestion() {
    if (game.phase !== 'question') return;
    clearInterval(game.timer);
    game.phase = 'results';
    const idx = game.qIndex;
    const q = game.questions[idx];
    const total = q.time * 1000;
    const isLast = idx === game.questions.length - 1;

    game.players.forEach((p) => {
      let pts = 0;
      const correct = p.answered && p.choice === q.correct;
      if (correct) {
        p.streak++;
        pts = Math.round((1 - Math.min(1, p.elapsed / total) / 2) * 1000);
        pts += Math.min(p.streak - 1, 5) * 100; // thưởng chuỗi đúng
      } else {
        p.streak = 0;
      }
      p.prevScore = p.score;
      p.score += pts;
      p.pts = pts;
      p.correct = correct;
      p.history.push({ correct, pts });
    });

    const rank = ranking();
    rank.forEach((p, i) => (p.rank = i + 1));
    rank.forEach((p, i) => {
      const ahead = rank[i - 1];
      p.lastResult = {
        t: 'result', correct: p.correct, timeout: !p.answered, points: p.pts, score: p.score, rank: p.rank, total: rank.length,
        streak: p.streak, correctIndex: q.correct, behind: ahead ? { name: ahead.name, diff: ahead.score - p.score } : null, last: isLast,
      };
      if (p.connected) send(p.conn, p.lastResult);
    });

    renderResults(q, isLast);
    Sfx.timeup();
  }

  function renderResults(q, isLast) {
    $('#res-title').textContent = q.q;
    $('#btn-next-res').textContent = isLast ? 'Xem podium 🏆' : 'Bảng xếp hạng ▶';
    show('results');
    hud();
    const chart = $('#chart');
    const max = Math.max(1, ...game.counts);
    const areaH = Math.max(160, chart.clientHeight - 130);
    chart.innerHTML = q.answers
      .map((a, i) => {
        if (!a) return '';
        const ok = i === q.correct;
        return `
        <div class="flex flex-col items-center justify-end w-1/4 max-w-[10rem] ans-${i}">
          <span class="bar-count mb-1">${game.counts[i]}</span>
          <div class="bar" data-h="${Math.max(game.counts[i] ? 16 : 6, Math.round((game.counts[i] / max) * areaH))}" style="height:0;background:var(--c)"></div>
          <div class="mini-ans ${ok ? '' : 'dim'}"><span class="ico">${SHAPES[i]}</span>${ok ? '✔' : '✖'}</div>
        </div>`;
      })
      .join('');
    requestAnimationFrame(() => requestAnimationFrame(() => $$('.bar', chart).forEach((b) => (b.style.height = b.dataset.h + 'px'))));
  }

  function showScoreboard() {
    game.phase = 'scoreboard';
    const rank = ranking().slice(0, 5);
    const max = Math.max(1, rank[0] ? rank[0].score : 1);
    $('#score-list').innerHTML = rank
      .map(
        (p, i) => `
      <div class="score-row" style="animation-delay:${i * 0.12}s">
        <div class="fill" data-w="${Math.max(6, Math.round((p.score / max) * 100))}"></div>
        <span class="rk">${i + 1}</span>
        <span class="nm">${esc(p.name)}</span>
        ${p.streak > 1 ? `<span class="text-base">🔥${p.streak}</span>` : ''}
        <span class="sc" data-from="${p.prevScore || 0}" data-to="${p.score}">${p.prevScore || 0}</span>
      </div>`
      )
      .join('');
    $('#btn-next-score').textContent = game.qIndex === game.questions.length - 1 ? 'Xem podium 🏆' : 'Câu tiếp theo ▶';
    show('score');
    hud();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      $$('.score-row .fill').forEach((f) => (f.style.width = f.dataset.w + '%'));
      $$('.score-row .sc').forEach((s) => countUp(s, +s.dataset.from, +s.dataset.to, 1000));
    }));
  }

  /* ---------- Podium ---------- */
  function endMsg(p) {
    const r = ranking();
    return { t: 'end', rank: r.indexOf(p) + 1, total: r.length, score: p.score, correct: p.history.filter((h) => h.correct).length, questions: game.questions.length };
  }

  function showPodium() {
    clearInterval(game.timer);
    game.phase = 'podium';
    const r = ranking();
    game.players.forEach((p) => p.connected && send(p.conn, endMsg(p)));

    const order = [1, 0, 2]; // hiển thị: hạng 2 – hạng 1 – hạng 3
    const heights = { 0: 220, 1: 160, 2: 110 };
    $('#podium').innerHTML = order
      .map((i) => {
        const p = r[i];
        if (!p) return `<div class="pod-col" style="visibility:hidden"></div>`;
        return `
        <div class="pod-col">
          <div class="pod-name" style="animation-delay:${1.4 + (2 - i) * 0.5}s">${i === 0 ? '👑 ' : ''}${esc(p.name)}</div>
          <div class="pod-block pod-${i + 1}" data-h="${heights[i]}" style="transition-delay:${(2 - i) * 0.5}s">
            <span class="no">${i + 1}</span><span class="pts">${p.score} đ</span>
          </div>
        </div>`;
      })
      .join('');
    $('#rest').innerHTML = r
      .slice(3, 10)
      .map((p, i) => `<div class="score-row" style="animation-delay:${2.5 + i * 0.1}s"><span class="rk">${i + 4}</span><span class="nm">${esc(p.name)}</span><span>${p.score}</span></div>`)
      .join('');
    show('podium');
    hud();
    requestAnimationFrame(() => requestAnimationFrame(() => $$('.pod-block').forEach((b) => (b.style.height = b.dataset.h + 'px'))));
    setTimeout(() => { Sfx.fanfare(); confetti(); }, 1500);
  }

  function downloadCsv() {
    const rows = [['Hang', 'Ten', 'Diem', 'So cau dung']];
    ranking().forEach((p, i) => rows.push([i + 1, '"' + p.name.replace(/"/g, '""') + '"', p.score, p.history.filter((h) => h.correct).length]));
    const blob = new Blob(['\ufeff' + rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ket-qua-' + game.pin + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function replay() {
    game.players.forEach((p, t) => { if (!p.connected) game.players.delete(t); });
    game.players.forEach((p) => { p.score = 0; p.streak = 0; p.history = []; p.lastResult = null; });
    $$('.confetti-box').forEach((c) => c.remove());
    game.phase = 'lobby';
    game.qIndex = -1;
    broadcast({ t: 'lobby' });
    $('#players').innerHTML = '';
    show('lobby');
    refreshPlayers();
  }

  function closeRoom() {
    clearInterval(game.timer);
    broadcast({ t: 'closed' });
    const peer = game.peer;
    setTimeout(() => peer && peer.destroy(), 300);
    game.peer = null;
    game.pin = null;
    game.players = new Map();
    game.phase = 'editor';
    $$('.confetti-box').forEach((c) => c.remove());
    show('editor');
    renderEditor();
  }

  /* ------------------------------------------------------------------ */
  /* Wiring                                                              */
  /* ------------------------------------------------------------------ */
  function init() {
    bindMute($('#btn-mute'));
    bindMute($('#btn-mute-ed'));
    IAI.getPeerOptions(); // lấy sẵn thông tin TURN để lúc tạo phòng không phải chờ
    initEditor();
    renderEditor();

    $('#btn-start').addEventListener('click', () => game.players.size && beginGame());
    $('#btn-close').addEventListener('click', () => confirm('Đóng phòng và đưa mọi người ra ngoài?') && closeRoom());
    $('#btn-finish').addEventListener('click', closeRoom);
    $('#btn-replay').addEventListener('click', replay);
    $('#btn-csv').addEventListener('click', downloadCsv);
    $('#btn-skip').addEventListener('click', endQuestion);
    $('#btn-next-res').addEventListener('click', () => (game.qIndex === game.questions.length - 1 ? showPodium() : showScoreboard()));
    $('#btn-next-score').addEventListener('click', nextQuestion);
    $('#btn-copy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(joinLink()); toast('Đã sao chép link tham gia!'); } catch { prompt('Sao chép link:', joinLink()); }
    });
    $('#players').addEventListener('click', (e) => {
      const c = e.target.closest('.chip');
      if (!c) return;
      const p = game.players.get(c.dataset.t);
      if (!p) return;
      send(p.conn, { t: 'kicked' });
      setTimeout(() => { try { p.conn.close(); } catch { /* ignore */ } }, 300);
      game.players.delete(p.token);
      refreshPlayers();
    });
    // Phím tắt: Enter / Space để đi tiếp
    document.addEventListener('keydown', (e) => {
      if (e.target.matches('input,textarea,select')) return;
      if (e.key === 'Enter') {
        if (game.phase === 'results') $('#btn-next-res').click();
        else if (game.phase === 'scoreboard') $('#btn-next-score').click();
        else if (game.phase === 'lobby' && !$('#btn-start').disabled) $('#btn-start').click();
      }
    });
    window.addEventListener('beforeunload', (e) => {
      if (game.peer) { e.preventDefault(); e.returnValue = ''; }
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
