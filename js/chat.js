/**
 * chat.js — منطق چت: تولید پیام، رندر حباب‌ها، رنگ‌بندی کاربران.
 * وابسته به AudioEngine و protocol.
 */
import { encodeMessage, Reassembler } from './protocol.js';
import { t } from './i18n.js';

// رنگ ثابت برای هر نام کاربری (هش ساده → hue)
function colorFor(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${h}, 70%, 60%)`;
}

function initials(name) {
  const parts = name.trim().split(/\s+/);
  return (parts[0]?.[0] || '?').toUpperCase() + (parts[1]?.[0] || '').toUpperCase();
}

function timeLabel(ts) {
  const d = new Date(ts);
  return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
}

export class Chat {
  constructor({ engine, username, listEl, statusEl }) {
    this.engine = engine;
    this.username = username;
    this.listEl = listEl;
    this.statusEl = statusEl;
    this._msgCounter = Math.floor(Math.random() * 256); // شناسه‌ی اولیه تصادفی
    this._seen = new Set();  // "user|id" برای جلوگیری از نمایش تکراری
    this.reassembler = new Reassembler((msg) => this._onMessage(msg));
  }

  async start() {
    await this.engine.startListening((payload) => this.reassembler.handlePacket(payload));
    this.setStatus(t('status_ready'));
  }

  setStatus(text) { if (this.statusEl) this.statusEl.textContent = text; }

  /** ارسال یک پیام متنی */
  async send(text) {
    text = (text || '').trim();
    if (!text) return;
    const id = this._msgCounter = (this._msgCounter + 1) & 0xFF;
    const message = { u: this.username, t: text, id, ts: Date.now() };

    // نمایش فوری پیام خودم (outgoing)
    this._render(message, true);
    this._seen.add(this.username + '|' + id);

    const packets = await encodeMessage(message, id);
    this.setStatus(`${t('status_sending')} (${packets.length})`);
    await this.engine.playPackets(packets, (sent, total) => {
      this.setStatus(`${t('status_sending')}: ${sent} ${t('of')} ${total}`);
    });
    this.setStatus(t('status_ready'));
  }

  _onMessage(msg) {
    if (!msg || typeof msg.t !== 'string') return;
    const key = (msg.u || '?') + '|' + msg.id;
    if (this._seen.has(key)) return;   // پیام خودم یا تکراری
    this._seen.add(key);
    if (this._seen.size > 256) this._seen.delete(this._seen.values().next().value);
    this._render(msg, msg.u === this.username);
  }

  _render(msg, mine) {
    // حذف hint خالی بودن
    const hint = this.listEl.querySelector('.empty-hint');
    if (hint) hint.remove();

    const row = document.createElement('div');
    row.className = 'msg-row ' + (mine ? 'mine' : 'theirs');

    const name = msg.u || '?';
    const col = colorFor(name);

    if (!mine) {
      const av = document.createElement('div');
      av.className = 'avatar';
      av.style.background = col;
      av.textContent = initials(name);
      row.appendChild(av);
    }

    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    if (!mine) {
      const nm = document.createElement('div');
      nm.className = 'sender';
      nm.style.color = col;
      nm.textContent = name;
      bubble.appendChild(nm);
    }
    const body = document.createElement('div');
    body.className = 'text';
    body.textContent = msg.t;
    bubble.appendChild(body);

    const time = document.createElement('div');
    time.className = 'time';
    time.textContent = timeLabel(msg.ts || Date.now());
    bubble.appendChild(time);

    row.appendChild(bubble);
    this.listEl.appendChild(row);
    this.listEl.scrollTop = this.listEl.scrollHeight;
  }

  clear() {
    this.listEl.innerHTML = '';
  }
}
