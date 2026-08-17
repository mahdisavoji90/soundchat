/**
 * app.js — نقطه‌ی شروع: بارگذاری ماژول‌ها، مودال نام کاربری، اتصال رویدادها.
 */
import { AudioEngine } from './audio.js';
import { Chat } from './chat.js';
import { setLang, getLang, t } from './i18n.js';

const $ = (id) => document.getElementById(id);

let engine, chat;

window.addEventListener('DOMContentLoaded', () => {
  setLang(getLang());

  // سوییچ زبان
  $('langFa').onclick = () => switchLang('fa');
  $('langEn').onclick = () => switchLang('en');
  highlightLang();

  // ورود با نام کاربری
  $('joinBtn').onclick = join;
  $('nameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });

  // ارسال پیام
  $('sendBtn').onclick = doSend;
  $('msgInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doSend(); }
  });

  // پاک کردن
  $('clearBtn').onclick = () => { if (chat) chat.clear(); };

  // حالت فراصوت — دکمه‌ی کنار کادر پیام (پیش‌فرض روشن = بی‌صداتر)
  let ultra = (localStorage.getItem('sc_ultra') ?? '1') === '1';
  const applyUltra = () => {
    const btn = $('ultraBtn');
    btn.classList.toggle('active', ultra);
    $('ultraIcon').textContent = ultra ? '🔇' : '🔊';
    btn.title = ultra ? 'فراصوت (بی‌صداتر) — روشن' : 'قابل‌شنیدن — روشن';
    if (engine) engine.setUltrasound(ultra);
    // هماهنگ‌سازی با سوییچ بالای صفحه اگر وجود داشت
    const tog = $('ultraToggle'); if (tog) tog.checked = ultra;
  };
  $('ultraBtn').onclick = () => {
    ultra = !ultra;
    localStorage.setItem('sc_ultra', ultra ? '1' : '0');
    applyUltra();
  };
  const topTog = $('ultraToggle');
  if (topTog) topTog.addEventListener('change', (e) => {
    ultra = e.target.checked;
    localStorage.setItem('sc_ultra', ultra ? '1' : '0');
    applyUltra();
  });
  applyUltra();

  // در دسترس‌سازی برای join()
  window.__getUltra = () => ultra;
});

function switchLang(lang) { setLang(lang); highlightLang(); }
function highlightLang() {
  const l = getLang();
  $('langFa').classList.toggle('active', l === 'fa');
  $('langEn').classList.toggle('active', l === 'en');
}

async function join() {
  const name = $('nameInput').value.trim();
  if (!name) { $('joinError').textContent = t('name_required'); return; }
  $('joinError').textContent = '';
  $('joinBtn').disabled = true;
  $('joinBtn').textContent = '...';

  try {
    engine = new AudioEngine();
    await engine.init();
    engine.setUltrasound(window.__getUltra ? window.__getUltra() : true);

    chat = new Chat({
      engine,
      username: name,
      listEl: $('messages'),
      statusEl: $('status'),
    });
    await chat.start();

    // گذار از مودال به صفحه‌ی چت
    $('joinOverlay').classList.add('hidden');
    $('chatApp').classList.remove('hidden');
    $('meLabel').textContent = name;
    $('msgInput').focus();
  } catch (err) {
    console.error(err);
    const key = (err && /denied|Permission|NotAllowed/i.test(String(err.name || err.message)))
      ? 'status_mic_denied' : 'status_lib_error';
    $('joinError').textContent = t(key);
    $('joinBtn').disabled = false;
    $('joinBtn').textContent = t('join_btn');
  }
}

async function doSend() {
  const input = $('msgInput');
  const text = input.value.trim();
  if (!text || !chat) return;
  input.value = '';
  input.focus();
  try {
    await chat.send(text);
  } catch (e) {
    console.error('[send] failed', e);
  }
}
