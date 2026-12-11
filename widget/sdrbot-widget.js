/*!
 * SDRBot Chat Widget
 * Embeddable chat widget for SDRBot API.
 */
(function () {
  'use strict';
  if (window.__SDRBOT_WIDGET_LOADED__) return;
  window.__SDRBOT_WIDGET_LOADED__ = true;

  function getScriptConfig() {
    var cfg = Object.assign({}, window.SdrBotWidgetConfig || {});
    var script = document.currentScript;
    if (!script) {
      var scripts = document.querySelectorAll('script[data-sdrbot-api-key],script[data-sdrbot-base-url]');
      script = scripts[scripts.length - 1];
    }
    if (script) {
      var d = script.dataset || {};
      if (d.sdrbotBaseUrl) cfg.baseUrl = d.sdrbotBaseUrl;
      if (d.sdrbotApiKey) cfg.apiKey = d.sdrbotApiKey;
      if (d.sdrbotTitle) cfg.title = d.sdrbotTitle;
      if (d.sdrbotSubtitle) cfg.subtitle = d.sdrbotSubtitle;
      if (d.sdrbotPosition) cfg.position = d.sdrbotPosition;
      if (d.sdrbotWelcome) cfg.welcome = d.sdrbotWelcome;
      if (d.sdrbotDefaultTopic) cfg.defaultTopic = d.sdrbotDefaultTopic;
    }
    return cfg;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '');
    return 's' + Date.now().toString(16) + Math.random().toString(16).slice(2);
  }

  function normalizeBaseUrl(url) {
    return String(url || '').trim().replace(/\/+$/, '');
  }

  function init(userCfg) {
    var cfg = Object.assign({
      baseUrl: '',
      apiKey: '',
      title: 'SDRBot',
      subtitle: 'Sumbawa Digital Ranch',
      position: 'top-right', // top-right | top-left | bottom-right | bottom-left
      welcome: 'Halo! Ada yang bisa saya bantu?',
      defaultTopic: 'umum',
      storageKeyPrefix: 'sdrbot_widget_'
    }, getScriptConfig(), userCfg || {});

    cfg.baseUrl = normalizeBaseUrl(cfg.baseUrl);
    if (!cfg.baseUrl || !cfg.apiKey) {
      console.error('[SDRBotWidget] baseUrl dan apiKey wajib diisi.');
      return;
    }

    var storageBase = cfg.storageKeyPrefix + btoa(unescape(encodeURIComponent(cfg.baseUrl))).replace(/[^a-zA-Z0-9]/g, '').slice(0, 24);
    var sessionKey = storageBase + '_session';
    var messagesKey = storageBase + '_messages';
    var topicsKey = storageBase + '_topics';

    var state = {
      open: false,
      topicsOpen: false,
      loadingTopics: false,
      sending: false,
      topics: [],
      selectedTopicIds: [],
      sessionId: localStorage.getItem(sessionKey) || '',
      messages: []
    };

    try {
      var savedMsgs = JSON.parse(localStorage.getItem(messagesKey) || '[]');
      if (Array.isArray(savedMsgs)) state.messages = savedMsgs.filter(function (m) { return m && typeof m.text === 'string'; }).slice(-100);
    } catch (e) {}
    try {
      var savedTopics = JSON.parse(localStorage.getItem(topicsKey) || '[]');
      if (Array.isArray(savedTopics)) state.selectedTopicIds = savedTopics.map(function (x) { return parseInt(x, 10); }).filter(function (x) { return x > 0; });
    } catch (e) {}

    function saveSession() {
      if (state.sessionId) localStorage.setItem(sessionKey, state.sessionId);
      else localStorage.removeItem(sessionKey);
    }
    function saveMessages() {
      localStorage.setItem(messagesKey, JSON.stringify(state.messages.slice(-100)));
    }
    function saveSelectedTopics() {
      localStorage.setItem(topicsKey, JSON.stringify(state.selectedTopicIds));
    }

    var root = document.createElement('div');
    root.className = 'sdrbot-root sdrbot-pos-' + (cfg.position || 'top-right');
    root.innerHTML =
      '<button class="sdrbot-launcher" aria-label="Buka chat" aria-expanded="false" title="Chat">' +
        '<svg class="sdrbot-icon-chat" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"></path>' +
          '<path d="M8 9h8M8 13h5"></path>' +
        '</svg>' +
        '<svg class="sdrbot-icon-close" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
          '<path d="M6 6l12 12M18 6 6 18"></path>' +
        '</svg>' +
      '</button>' +
      '<div class="sdrbot-panel" aria-hidden="true">' +
        '<div class="sdrbot-header">' +
          '<div class="sdrbot-header-main">' +
            '<div class="sdrbot-avatar" aria-hidden="true">' +
              '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a7 7 0 0 0-4 12.74V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.26A7 7 0 0 0 12 2z"></path><path d="M9 21h6M9 10h.01M15 10h.01"/></svg>' +
            '</div>' +
            '<div class="sdrbot-title-wrap">' +
              '<div class="sdrbot-title"></div>' +
              '<div class="sdrbot-subtitle"></div>' +
            '</div>' +
          '</div>' +
          '<div class="sdrbot-header-actions">' +
            '<button class="sdrbot-icon-btn sdrbot-btn-topics" aria-label="Pilih topik" title="Topik">' +
              '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>' +
            '</button>' +
            '<button class="sdrbot-icon-btn sdrbot-btn-reset" aria-label="Reset chat" title="Reset chat">' +
              '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>' +
            '</button>' +
            '<button class="sdrbot-icon-btn sdrbot-btn-close" aria-label="Tutup chat" title="Tutup">' +
              '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>' +
            '</button>' +
          '</div>' +
        '</div>' +
        '<div class="sdrbot-topics" aria-hidden="true">' +
          '<div class="sdrbot-topics-head">' +
            '<span>Topik aktif</span>' +
            '<button class="sdrbot-link-btn sdrbot-topics-done" type="button">Selesai</button>' +
          '</div>' +
          '<div class="sdrbot-topics-list"></div>' +
          '<div class="sdrbot-topics-hint">Pilih satu atau lebih topik.</div>' +
        '</div>' +
        '<div class="sdrbot-meta"><span class="sdrbot-meta-topics"></span></div>' +
        '<div class="sdrbot-messages" role="log" aria-live="polite"></div>' +
        '<div class="sdrbot-status" aria-live="polite"></div>' +
        '<form class="sdrbot-compose">' +
          '<textarea class="sdrbot-input" rows="1" placeholder="Tulis pertanyaan..." aria-label="Pesan"></textarea>' +
          '<button class="sdrbot-send" type="submit" aria-label="Kirim">' +
            '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"></path><path d="M22 2 15 22 11 13 2 9z"></path></svg>' +
          '</button>' +
        '</form>' +
        '<div class="sdrbot-powered">Powered by SDRBot</div>' +
      '</div>';

    var style = document.createElement('style');
    style.textContent = `.sdrbot-root,.sdrbot-root *{box-sizing:border-box}
.sdrbot-root{position:fixed;z-index:2147483000;font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1f2a1f;line-height:1.4}
.sdrbot-pos-top-right{top:20px;right:20px}
.sdrbot-pos-top-left{top:20px;left:20px}
.sdrbot-pos-bottom-right{bottom:20px;right:20px}
.sdrbot-pos-bottom-left{bottom:20px;left:20px}
.sdrbot-launcher{width:58px;height:58px;border-radius:50%;border:0;cursor:pointer;background:linear-gradient(180deg,#2e7d4f,#1f5d3a);color:#fff;box-shadow:0 10px 24px rgba(31,93,58,.35);display:flex;align-items:center;justify-content:center;transition:transform .15s ease,box-shadow .15s ease}
.sdrbot-launcher:hover{transform:translateY(-1px);box-shadow:0 12px 28px rgba(31,93,58,.42)}
.sdrbot-launcher:active{transform:translateY(0)}
.sdrbot-icon-close{display:none}
.sdrbot-root.is-open .sdrbot-icon-chat{display:none}
.sdrbot-root.is-open .sdrbot-icon-close{display:block}
.sdrbot-panel{position:absolute;width:min(360px,calc(100vw - 24px));height:min(560px,calc(100vh - 100px));background:#f7f9f5;border:1px solid #d9e3d4;border-radius:16px;box-shadow:0 16px 40px rgba(28,40,28,.18);display:none;flex-direction:column;overflow:hidden}
.sdrbot-root.is-open .sdrbot-panel{display:flex}
.sdrbot-pos-top-right .sdrbot-panel,.sdrbot-pos-top-left .sdrbot-panel{top:72px}
.sdrbot-pos-bottom-right .sdrbot-panel,.sdrbot-pos-bottom-left .sdrbot-panel{bottom:72px}
.sdrbot-pos-top-right .sdrbot-panel,.sdrbot-pos-bottom-right .sdrbot-panel{right:0}
.sdrbot-pos-top-left .sdrbot-panel,.sdrbot-pos-bottom-left .sdrbot-panel{left:0}
.sdrbot-header{background:linear-gradient(180deg,#2e7d4f,#246542);color:#fff;padding:12px 12px;display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.sdrbot-header-main{display:flex;align-items:center;gap:10px;min-width:0}
.sdrbot-avatar{width:36px;height:36px;border-radius:10px;background:rgba(255,255,255,.16);display:flex;align-items:center;justify-content:center;flex:0 0 auto}
.sdrbot-title-wrap{min-width:0}
.sdrbot-title{font-weight:700;font-size:15px;line-height:1.2}
.sdrbot-subtitle{font-size:11px;opacity:.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sdrbot-header-actions{display:flex;gap:4px;flex:0 0 auto}
.sdrbot-icon-btn{width:32px;height:32px;border:0;border-radius:8px;background:rgba(255,255,255,.12);color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center}
.sdrbot-icon-btn:hover{background:rgba(255,255,255,.22)}
.sdrbot-topics{display:none;border-bottom:1px solid #d9e3d4;background:#fff;padding:10px 12px;max-height:180px;overflow:auto}
.sdrbot-topics.is-open{display:block}
.sdrbot-topics-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;font-weight:700;color:#2f4a35;margin-bottom:8px}
.sdrbot-link-btn{border:0;background:none;color:#2e7d4f;font-size:12px;font-weight:600;cursor:pointer;padding:0}
.sdrbot-topics-list{display:flex;flex-wrap:wrap;gap:6px 10px}
.sdrbot-topic-item{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#334635;cursor:pointer}
.sdrbot-topic-item input{accent-color:#2e7d4f}
.sdrbot-topics-hint{margin-top:8px;font-size:11px;color:#6b7a6d}
.sdrbot-meta{padding:6px 12px;font-size:11px;color:#5f6f61;background:#f2f6ef;border-bottom:1px solid #e3eade;min-height:30px;display:flex;align-items:center}
.sdrbot-meta-topics{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sdrbot-messages{flex:1;overflow:auto;padding:12px;background:#fbfcfa}
.sdrbot-msg{margin:0 0 10px 0;display:flex}
.sdrbot-msg-user{justify-content:flex-end}
.sdrbot-msg-bot{justify-content:flex-start}
.sdrbot-bubble{max-width:84%;padding:9px 11px;border-radius:14px;font-size:13px;white-space:pre-wrap;word-wrap:break-word}
.sdrbot-msg-user .sdrbot-bubble{background:#2e7d4f;color:#fff;border-bottom-right-radius:4px}
.sdrbot-msg-bot .sdrbot-bubble{background:#fff;color:#223024;border:1px solid #dbe5d7;border-bottom-left-radius:4px}
.sdrbot-msg-meta{display:block;margin-top:4px;font-size:10px;opacity:.75}
.sdrbot-status{min-height:0;padding:0 12px;font-size:11px;color:#6b7a6d}
.sdrbot-status:not(:empty){padding:4px 12px 6px}
.sdrbot-status.is-error{color:#a63a2b}
.sdrbot-compose{display:flex;gap:8px;padding:10px 12px;border-top:1px solid #d9e3d4;background:#fff;align-items:flex-end}
.sdrbot-input{flex:1;resize:none;min-height:40px;max-height:120px;padding:9px 10px;border:1px solid #d4dfcf;border-radius:10px;font:inherit;font-size:13px;color:#1f2a1f;background:#fff;outline:none}
.sdrbot-input:focus{border-color:#8eb39a;box-shadow:0 0 0 3px rgba(46,125,79,.08)}
.sdrbot-send{width:40px;height:40px;border:0;border-radius:10px;background:#2e7d4f;color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;flex:0 0 auto}
.sdrbot-send:hover{background:#246542}
.sdrbot-send:disabled,.sdrbot-icon-btn:disabled{opacity:.6;cursor:not-allowed}
.sdrbot-powered{padding:6px 10px 8px;text-align:center;font-size:10px;color:#7a887b;background:#fff}
.sdrbot-empty{margin:24px 8px;text-align:center;color:#6f7e71;font-size:12px}
@media (max-width:480px){
  .sdrbot-pos-top-right,.sdrbot-pos-bottom-right{right:10px}
  .sdrbot-pos-top-left,.sdrbot-pos-bottom-left{left:10px}
  .sdrbot-pos-top-right,.sdrbot-pos-top-left{top:10px}
  .sdrbot-pos-bottom-right,.sdrbot-pos-bottom-left{bottom:10px}
  .sdrbot-panel{width:calc(100vw - 20px);height:min(70vh,620px)}
}`;
    document.head.appendChild(style);
    document.body.appendChild(root);

    var launcher = root.querySelector('.sdrbot-launcher');
    var panel = root.querySelector('.sdrbot-panel');
    var titleEl = root.querySelector('.sdrbot-title');
    var subtitleEl = root.querySelector('.sdrbot-subtitle');
    var btnTopics = root.querySelector('.sdrbot-btn-topics');
    var btnReset = root.querySelector('.sdrbot-btn-reset');
    var btnClose = root.querySelector('.sdrbot-btn-close');
    var topicsWrap = root.querySelector('.sdrbot-topics');
    var topicsList = root.querySelector('.sdrbot-topics-list');
    var topicsDone = root.querySelector('.sdrbot-topics-done');
    var metaTopics = root.querySelector('.sdrbot-meta-topics');
    var messagesEl = root.querySelector('.sdrbot-messages');
    var statusEl = root.querySelector('.sdrbot-status');
    var form = root.querySelector('.sdrbot-compose');
    var input = root.querySelector('.sdrbot-input');
    var sendBtn = root.querySelector('.sdrbot-send');

    titleEl.textContent = cfg.title;
    subtitleEl.textContent = cfg.subtitle;

    function setStatus(msg, isError) {
      statusEl.textContent = msg || '';
      statusEl.className = 'sdrbot-status' + (isError ? ' is-error' : '');
    }

    function scrollBottom() {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function renderMessages() {
      messagesEl.innerHTML = '';
      if (!state.messages.length) {
        var empty = document.createElement('div');
        empty.className = 'sdrbot-empty';
        empty.textContent = cfg.welcome;
        messagesEl.appendChild(empty);
        return;
      }
      state.messages.forEach(function (m) {
        var row = document.createElement('div');
        row.className = 'sdrbot-msg ' + (m.role === 'user' ? 'sdrbot-msg-user' : 'sdrbot-msg-bot');
        var bubble = document.createElement('div');
        bubble.className = 'sdrbot-bubble';
        bubble.textContent = m.text;
        if (m.meta) {
          var meta = document.createElement('span');
          meta.className = 'sdrbot-msg-meta';
          meta.textContent = m.meta;
          bubble.appendChild(meta);
        }
        row.appendChild(bubble);
        messagesEl.appendChild(row);
      });
      scrollBottom();
    }

    function activeTopicNames() {
      var map = {};
      state.topics.forEach(function (t) { map[t.id] = t.topic; });
      return state.selectedTopicIds.map(function (id) { return map[id]; }).filter(Boolean);
    }

    function renderMeta() {
      var names = activeTopicNames();
      metaTopics.textContent = names.length ? ('Topik: ' + names.join(', ')) : 'Topik: -';
      metaTopics.title = metaTopics.textContent;
    }

    function renderTopics() {
      topicsList.innerHTML = '';
      if (!state.topics.length) {
        var msg = document.createElement('div');
        msg.className = 'sdrbot-topics-hint';
        msg.textContent = state.loadingTopics ? 'Memuat topik...' : 'Topik tidak tersedia.';
        topicsList.appendChild(msg);
        return;
      }
      state.topics.forEach(function (t) {
        var label = document.createElement('label');
        label.className = 'sdrbot-topic-item';
        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.value = String(t.id);
        cb.checked = state.selectedTopicIds.indexOf(t.id) !== -1;
        cb.addEventListener('change', function () {
          var id = t.id;
          var idx = state.selectedTopicIds.indexOf(id);
          if (cb.checked && idx === -1) state.selectedTopicIds.push(id);
          if (!cb.checked && idx !== -1) state.selectedTopicIds.splice(idx, 1);
          if (state.selectedTopicIds.length === 0) {
            cb.checked = true;
            state.selectedTopicIds.push(id);
          }
          saveSelectedTopics();
          renderMeta();
        });
        var span = document.createElement('span');
        span.textContent = t.topic;
        label.appendChild(cb);
        label.appendChild(span);
        topicsList.appendChild(label);
      });
    }

    function ensureDefaultTopicSelection() {
      if (state.selectedTopicIds.length > 0) {
        state.selectedTopicIds = state.selectedTopicIds.filter(function (id) {
          return state.topics.some(function (t) { return t.id === id; });
        });
      }
      if (state.selectedTopicIds.length === 0 && state.topics.length > 0) {
        var def = state.topics.find(function (t) { return String(t.topic).toLowerCase() === String(cfg.defaultTopic).toLowerCase(); });
        state.selectedTopicIds = [def ? def.id : state.topics[0].id];
      }
      saveSelectedTopics();
    }

    async function apiPost(path, body) {
      var res = await fetch(cfg.baseUrl + '/' + String(path).replace(/^\/+/, ''), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-API-KEY': cfg.apiKey
        },
        body: JSON.stringify(body || {})
      });
      var data = null;
      try { data = await res.json(); } catch (e) {}
      if (!res.ok || !data || data.ok !== true) {
        var msg = (data && (data.error || data.message)) || ('Request gagal (HTTP ' + res.status + ')');
        throw new Error(msg);
      }
      return data;
    }

    async function loadTopics(force) {
      if (state.loadingTopics) return;
      if (state.topics.length && !force) { renderTopics(); renderMeta(); return; }
      state.loadingTopics = true;
      renderTopics();
      try {
        var data = await apiPost('topics', {});
        state.topics = (data.topics || []).map(function (t) {
          return { id: parseInt(t.id, 10), topic: String(t.topic || '') };
        }).filter(function (t) { return t.id > 0 && t.topic; });
        ensureDefaultTopicSelection();
        setStatus('');
      } catch (e) {
        setStatus(e.message || 'Gagal memuat topik.', true);
      } finally {
        state.loadingTopics = false;
        renderTopics();
        renderMeta();
      }
    }

    function openPanel() {
      state.open = true;
      root.classList.add('is-open');
      launcher.setAttribute('aria-expanded', 'true');
      panel.setAttribute('aria-hidden', 'false');
      if (!state.topics.length) loadTopics(false);
      setTimeout(function () { input.focus(); }, 50);
    }
    function closePanel() {
      state.open = false;
      root.classList.remove('is-open');
      launcher.setAttribute('aria-expanded', 'false');
      panel.setAttribute('aria-hidden', 'true');
      state.topicsOpen = false;
      topicsWrap.classList.remove('is-open');
    }

    launcher.addEventListener('click', function () {
      if (state.open) closePanel(); else openPanel();
    });
    btnClose.addEventListener('click', closePanel);
    btnTopics.addEventListener('click', function () {
      state.topicsOpen = !state.topicsOpen;
      topicsWrap.classList.toggle('is-open', state.topicsOpen);
      if (state.topicsOpen && !state.topics.length) loadTopics(false);
    });
    topicsDone.addEventListener('click', function () {
      state.topicsOpen = false;
      topicsWrap.classList.remove('is-open');
    });

    btnReset.addEventListener('click', function () {
      if (!confirm('Mulai sesi chat baru dan hapus riwayat tampilan?')) return;
      state.sessionId = '';
      state.messages = [];
      saveSession();
      saveMessages();
      setStatus('Sesi baru dimulai.');
      renderMessages();
      input.focus();
    });

    async function sendMessage() {
      var text = input.value.trim();
      if (!text || state.sending) return;
      if (!state.topics.length) await loadTopics(false);
      ensureDefaultTopicSelection();
      var topicIds = state.selectedTopicIds.slice();
      if (!topicIds.length) {
        setStatus('Pilih minimal satu topik.', true);
        state.topicsOpen = true;
        topicsWrap.classList.add('is-open');
        return;
      }

      state.messages.push({ role: 'user', text: text });
      input.value = '';
      input.style.height = 'auto';
      renderMessages();
      saveMessages();
      setStatus('Mengirim...');
      state.sending = true;
      sendBtn.disabled = true;

      try {
        var payload = { input: text, topics_id: topicIds };
        if (state.sessionId) payload.session_id = state.sessionId;
        var data = await apiPost('chat', payload);
        if (data.meta && data.meta.session_id) {
          state.sessionId = String(data.meta.session_id);
          saveSession();
        }
        state.messages.push({
          role: 'bot',
          text: String(data.response || '(respons kosong)'),
          meta: data.topic ? ('topik: ' + data.topic) : ''
        });
        saveMessages();
        renderMessages();
        setStatus('');
      } catch (e) {
        state.messages.push({ role: 'bot', text: 'Error: ' + (e.message || 'Gagal mengirim pesan.'), meta: 'error' });
        saveMessages();
        renderMessages();
        setStatus(e.message || 'Gagal mengirim pesan.', true);
      } finally {
        state.sending = false;
        sendBtn.disabled = false;
        input.focus();
      }
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      sendMessage();
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });
    input.addEventListener('input', function () {
      this.style.height = 'auto';
      this.style.height = Math.min(this.scrollHeight, 120) + 'px';
    });

    renderMessages();
    renderMeta();
    // preload topics lazily when opened; but also try once silently so meta shows names if cached selection exists
    loadTopics(false);
  }

  // Public API
  window.SdrBotWidget = { init: init };

  function autoInit() {
    var cfg = getScriptConfig();
    if (cfg.baseUrl && cfg.apiKey) init(cfg);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoInit);
  } else {
    autoInit();
  }
})();
