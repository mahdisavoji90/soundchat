# 🔊 Sound Chat — چت صوتی محلی

انتقال پیام متنی بین چند نفر در یک فضا، فقط از طریق **امواج صوتی** (بدون اینترنت، بدون بلوتوث، بدون سرور). مبتنی بر [ggwave](https://github.com/ggerganov/ggwave).

هر کاربر یک نام انتخاب می‌کند، پیام می‌نویسد و دکمهٔ ارسال را می‌زند؛ پیام به‌صورت صدا پخش می‌شود و هر کسی که در اطراف در حال شنود باشد، آن را همراه با نام فرستنده دریافت می‌کند — دقیقاً مثل یک پیام‌رسان، اما روی صدا.

## ✨ ویژگی‌ها

- 🎨 رابط شیشه‌ای (glassmorphism) مدرن و ریسپانسیو
- 🌐 دوزبانه: فارسی (RTL) و انگلیسی (LTR)
- 👤 انتخاب نام کاربری پیش از ورود
- 💬 نمایش پیام‌ها در حباب، با آواتار رنگی و نام فرستنده
- 🗜️ فشرده‌سازی خودکار gzip (تا چند برابر داده بیشتر در همان زمان)
- 🔇 حالت فراصوت (بی‌صدا برای گوش انسان)
- 📡 پخش گروهی (broadcast) — چند نفر هم‌زمان دریافت می‌کنند

## 🚀 اجرا

چون از ES Modules استفاده می‌کند، باید از طریق یک سرور HTTP سرو شود (نه `file://`):

```bash
python3 -m http.server 8080
# سپس مرورگر: http://localhost:8080/
```

روی GitHub Pages نیز مستقیماً کار می‌کند.

> **میکروفون:** مرورگر برای شنود به اجازهٔ میکروفون نیاز دارد. برای بهترین نتیجه، همهٔ دستگاه‌ها نزدیک هم و در محیط کم‌نویز باشند.

## 📂 ساختار (ماژولار)

```
index.html        صفحه + مودال ورود
style.css         تم شیشه‌ای + حباب‌های چت
ggwave.js         موتور کدینگ صوتی (UMD)
js/
├── protocol.js   قاب‌بندی پیام، chunk، gzip، بازساز (Reassembler)
├── audio.js      موتور صدا: پخش پکت + شنود پیوسته میکروفون
├── i18n.js       ترجمه FA/EN + سوییچ زبان
├── chat.js       منطق چت، رندر حباب‌ها، رنگ کاربران
└── app.js        راه‌اندازی، مودال نام، اتصال رویدادها
```

## 🔧 پروتکل

هر پیام یک شیء JSON است: `{ u: نام, t: متن, id: شناسه, ts: زمان }` که پس از تبدیل به بایت (و gzip در صورت کوچک‌تر شدن) به پکت‌های ۱۳۰ بایتی شکسته می‌شود.

هدر هر پکت (۶ بایت):

| بایت | معنی |
|------|------|
| 0 | پرچم‌ها (بیت۰ = فشرده) |
| 1 | شناسهٔ پیام (msgId، ۰–۲۵۵) |
| 2–3 | شمارهٔ پکت |
| 4–5 | تعداد کل پکت‌ها |

گیرنده پکت‌ها را بر اساس `msgId` گروه می‌کند و پس از دریافت کامل، بازسازی و رمزگشایی می‌کند. ارتباط **بدون ACK** است (چون پخش گروهی است).

## 📄 مجوز

MIT

---

# 🔊 Sound Chat — Local chat over sound

Send text messages between people in the same room using **sound waves only** — no internet, no Bluetooth, no server. Powered by [ggwave](https://github.com/ggerganov/ggwave).

Each user picks a name, types a message, hits send; the message plays as sound and anyone nearby who is listening receives it along with the sender's name — just like a messenger, but over audio.

## Features

- Modern glassmorphism, responsive UI
- Bilingual: Persian (RTL) & English (LTR)
- Username before joining
- Chat bubbles with colored avatars & sender names
- Automatic gzip compression (multiplies effective throughput)
- Ultrasound mode (inaudible to humans)
- Broadcast — multiple receivers at once

## Run

Because it uses ES Modules, serve over HTTP (not `file://`):

```bash
python3 -m http.server 8080
# then open http://localhost:8080/
```

Works directly on GitHub Pages too.

## License

MIT
