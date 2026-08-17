/** i18n.js — دوزبانه فارسی/انگلیسی با ذخیره در localStorage */

export const I18N = {
  fa: {
    app_title: "چت صوتی",
    app_subtitle: "گفتگوی محلی از طریق امواج صوتی",
    join_title: "به گفتگو بپیوندید",
    join_desc: "یک نام برای خود انتخاب کنید تا دیگران شما را بشناسند.",
    name_placeholder: "نام شما...",
    join_btn: "ورود به چت",
    name_required: "لطفاً یک نام وارد کنید.",
    msg_placeholder: "پیام خود را بنویسید...",
    send_btn: "ارسال",
    status_ready: "آماده — در حال شنود محیط",
    status_listening: "🎧 در حال شنود...",
    status_sending: "📤 در حال ارسال",
    status_mic_denied: "دسترسی میکروفون رد شد. برای دریافت پیام لازم است.",
    status_lib_error: "خطا در بارگذاری کتابخانه صوتی.",
    ultra_label: "🔇 حالت فراصوت",
    you: "شما",
    sending_pkt: "ارسال پکت",
    of: "از",
    cleared: "گفتگو پاک شد",
    clear_btn: "پاک کردن",
    empty_hint: "هنوز پیامی نیست. اولین نفری باشید که سلام می‌کند! 👋",
  },
  en: {
    app_title: "Sound Chat",
    app_subtitle: "Local conversation over sound waves",
    join_title: "Join the chat",
    join_desc: "Pick a name so others can recognize you.",
    name_placeholder: "Your name...",
    join_btn: "Enter chat",
    name_required: "Please enter a name.",
    msg_placeholder: "Type your message...",
    send_btn: "Send",
    status_ready: "Ready — listening to environment",
    status_listening: "🎧 Listening...",
    status_sending: "📤 Sending",
    status_mic_denied: "Microphone denied. It's required to receive messages.",
    status_lib_error: "Failed to load audio library.",
    ultra_label: "🔇 Ultrasound mode",
    you: "You",
    sending_pkt: "Sending packet",
    of: "of",
    cleared: "Chat cleared",
    clear_btn: "Clear",
    empty_hint: "No messages yet. Be the first to say hi! 👋",
  }
};

let currentLang = localStorage.getItem('sc_lang') || 'fa';

export function getLang() { return currentLang; }
export function t(key) { return (I18N[currentLang] && I18N[currentLang][key]) || key; }

export function setLang(lang) {
  currentLang = lang;
  localStorage.setItem('sc_lang', lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = (lang === 'fa') ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.getAttribute('data-i18n'));
  });
  document.querySelectorAll('[data-i18n-ph]').forEach(el => {
    el.placeholder = t(el.getAttribute('data-i18n-ph'));
  });
}
