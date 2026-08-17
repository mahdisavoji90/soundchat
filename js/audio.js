/**
 * audio.js — موتور صوتی: انکد/پخش پکت‌ها و شنود پیوسته‌ی محیط.
 *
 * این ماژول یک نمونه‌ی ggwave می‌سازد، پکت‌ها را به موج صوتی تبدیل و پخش می‌کند،
 * و به‌طور پیوسته از میکروفون پکت‌ها را رمزگشایی و از طریق callback بیرون می‌دهد.
 *
 * حالت پخش «صف»‌دار است: چند پکت پشت سر هم بدون تداخل پخش می‌شوند.
 * موقع پخشِ خودِ دستگاه، رمزگشایی موقتاً نادیده گرفته می‌شود تا صدای خودمان
 * دوباره به‌عنوان پیام دریافتی پردازش نشود (echo suppression ساده).
 */

const SAMPLE_RATE = 48000;
const GUARD_MS = 60;   // فاصله‌ی کوتاه بین پخش پکت‌های پشت‌سرهم

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.ggwave = null;
    this.instance = null;      // نمونه‌ی مشترک برای decode پیوسته
    this.protocol = null;      // پروتکل داده (قابل‌شنیدن/فراصوت)
    this.ultrasound = false;
    this.listening = false;
    this.playing = false;      // در حال پخش صدای خودمان
    this._muteDecodeUntil = 0; // تا این زمان، رمزگشایی نادیده گرفته شود
    this._stream = null;
    this._proc = null;
    this._onPacket = null;
  }

  async init() {
    // ggwave به‌صورت全局 (script معمولی) بارگذاری شده و window.ggwave را ست می‌کند
    const factory = window.ggwave_factory || window.ggwave;
    if (!factory) throw new Error('ggwave library not loaded');
    this.ggwave = await factory();
    this._selectProtocol();
  }

  _selectProtocol() {
    const P = this.ggwave.ProtocolId;
    this.protocol = this.ultrasound
      ? P.GGWAVE_PROTOCOL_ULTRASOUND_FASTEST
      : P.GGWAVE_PROTOCOL_AUDIBLE_FASTEST;
  }

  setUltrasound(on) {
    this.ultrasound = !!on;
    this._selectProtocol();
  }

  _ensureCtx() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: SAMPLE_RATE });
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  /** شروع شنود پیوسته میکروفون. onPacket(Uint8Array) برای هر پکت خام صدا زده می‌شود. */
  async startListening(onPacket) {
    if (this.listening) { this._onPacket = onPacket; return; }
    this._ensureCtx();
    this._onPacket = onPacket;

    this._stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, latency: 0 }
    });

    const params = this.ggwave.getDefaultParameters();
    params.sampleRateInp = this.ctx.sampleRate;
    params.sampleRateOut = this.ctx.sampleRate;
    // RX_AND_TX تا هم‌زمان بشنویم و بفرستیم
    const rxtx = this.ggwave.GGWAVE_OPERATING_MODE_RX_AND_TX;
    params.operatingMode = (rxtx !== undefined) ? rxtx : 6;
    if ('soundMarkerThreshold' in params) params.soundMarkerThreshold = 3;
    this.instance = this.ggwave.init(params);

    const source = this.ctx.createMediaStreamSource(this._stream);
    this._proc = this.ctx.createScriptProcessor(4096, 1, 1);
    this._proc.onaudioprocess = (e) => {
      // موقع پخش صدای خودمان، رمزگشایی را رها کن
      if (Date.now() < this._muteDecodeUntil) return;
      const audio = e.inputBuffer.getChannelData(0);
      const src = new Float32Array(audio);
      const copy = new ArrayBuffer(src.byteLength);
      new Float32Array(copy).set(src);
      const int8 = new Int8Array(copy);
      const res = this.ggwave.decode(this.instance, int8);
      if (res && res.length > 0 && this._onPacket) {
        this._onPacket(new Uint8Array(res));
      }
    };
    source.connect(this._proc);
    this._proc.connect(this.ctx.destination);
    this.listening = true;
  }

  stopListening() {
    if (this._proc) { this._proc.disconnect(); this._proc = null; }
    if (this._stream) { this._stream.getTracks().forEach(t => t.stop()); this._stream = null; }
    if (this.instance != null) { this.ggwave.free(this.instance); this.instance = null; }
    this.listening = false;
  }

  /** یک پکت را به موج صوتی تبدیل و پخش می‌کند (Promise تا پایان پخش). */
  _playPacket(payload) {
    return new Promise((resolve) => {
      this._ensureCtx();
      const params = this.ggwave.getDefaultParameters();
      params.sampleRateInp = this.ctx.sampleRate;
      params.sampleRateOut = this.ctx.sampleRate;
      const inst = this.ggwave.init(params);

      const waveform = this.ggwave.encode(inst, payload, this.protocol, 50);
      const buf = new ArrayBuffer(waveform.length);
      new Uint8Array(buf).set(new Uint8Array(waveform.buffer, waveform.byteOffset, waveform.length));
      const floatData = new Float32Array(buf);

      const audioBuffer = this.ctx.createBuffer(1, floatData.length, this.ctx.sampleRate);
      audioBuffer.getChannelData(0).set(floatData);

      // در طول پخش + کمی حاشیه، رمزگشایی را خاموش کن (عدم شنیدن صدای خود)
      const durMs = (floatData.length / this.ctx.sampleRate) * 1000;
      this._muteDecodeUntil = Date.now() + durMs + 250;

      const node = this.ctx.createBufferSource();
      node.buffer = audioBuffer;
      node.connect(this.ctx.destination);
      node.onended = () => { this.ggwave.free(inst); resolve(); };
      node.start();
    });
  }

  /** پخش صفی از پکت‌ها با فاصله‌ی محافظ. onProgress(sent,total) اختیاری. */
  async playPackets(packets, onProgress) {
    this.playing = true;
    for (let i = 0; i < packets.length; i++) {
      await this._playPacket(packets[i]);
      if (onProgress) onProgress(i + 1, packets.length);
      if (i < packets.length - 1) await new Promise(r => setTimeout(r, GUARD_MS));
    }
    this.playing = false;
  }
}
