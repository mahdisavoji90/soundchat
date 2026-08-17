/**
 * protocol.js — لایه پروتکل انتقال داده روی صدا (broadcast، بدون ACK)
 *
 * قاب پیام (frame) قبل از تبدیل به صدا:
 *   یک شیء JSON: { u: username, t: text, id: msgId, ts: timestamp }
 *   → به بایت تبدیل، gzip (در صورت کوچک‌تر شدن)، سپس قطعه‌قطعه (chunk) می‌شود.
 *
 * هدر هر پکت (6 بایت):
 *   [0] flags   : بیت0 = فشرده(gzip)
 *   [1] msgId   : شناسه پیام (0-255، چرخشی) — برای گروه‌بندی پکت‌های یک پیام
 *   [2] idxHi   [3] idxLo : شماره پکت (0-based)
 *   [4] totHi   [5] totLo : تعداد کل پکت‌ها
 *   سپس داده‌ی پکت.
 *
 * گیرنده پکت‌ها را بر اساس msgId گروه می‌کند و وقتی همه رسید، بازسازی می‌کند.
 */

export const HEADER_SIZE = 6;
export const CHUNK_SIZE = 130;         // سقف ~135 بایت payload در ggwave
export const FLAG_COMPRESSED = 0x01;

const HAS_COMPRESSION = (typeof CompressionStream !== 'undefined');

// ── gzip helpers (بومی مرورگر) ──
async function gzip(uint8) {
  if (!HAS_COMPRESSION) return null;
  const cs = new CompressionStream('gzip');
  const w = cs.writable.getWriter();
  w.write(uint8); w.close();
  return await drain(cs.readable);
}
async function gunzip(uint8) {
  const ds = new DecompressionStream('gzip');
  const w = ds.writable.getWriter();
  w.write(uint8); w.close();
  return await drain(ds.readable);
}
async function drain(readable) {
  const chunks = [];
  const reader = readable.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  const len = chunks.reduce((a, c) => a + c.length, 0);
  const out = new Uint8Array(len);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}

/**
 * یک پیام چت را به آرایه‌ای از پکت‌های آماده‌ی ارسال (Uint8Array) تبدیل می‌کند.
 * @param {{u:string,t:string,id:number,ts:number}} message
 * @param {number} msgId  شناسه 0-255
 * @returns {Promise<Uint8Array[]>}
 */
export async function encodeMessage(message, msgId) {
  const json = JSON.stringify(message);
  let data = new TextEncoder().encode(json);
  let flags = 0;

  if (HAS_COMPRESSION) {
    try {
      const gz = await gzip(data);
      if (gz && gz.length < data.length) {
        data = gz;
        flags |= FLAG_COMPRESSED;
      }
    } catch (_) { /* fallback: بدون فشرده‌سازی */ }
  }

  const total = Math.max(1, Math.ceil(data.length / CHUNK_SIZE));
  const packets = [];
  for (let i = 0; i < total; i++) {
    const slice = data.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
    const pkt = new Uint8Array(HEADER_SIZE + slice.length);
    pkt[0] = flags;
    pkt[1] = msgId & 0xFF;
    pkt[2] = (i >> 8) & 0xFF;
    pkt[3] = i & 0xFF;
    pkt[4] = (total >> 8) & 0xFF;
    pkt[5] = total & 0xFF;
    pkt.set(slice, HEADER_SIZE);
    packets.push(pkt);
  }
  return packets;
}

/**
 * Reassembler — پکت‌های دریافتی را بر اساس msgId گروه و پیام کامل را بازسازی می‌کند.
 * پیام‌های ناقص پس از TTL دور ریخته می‌شوند تا حافظه پر نشود.
 */
export class Reassembler {
  constructor(onComplete, { ttlMs = 30000 } = {}) {
    this.onComplete = onComplete;   // (messageObj) => void
    this.buffers = new Map();       // msgId -> { chunks, total, flags, count, seen, ts }
    this.ttlMs = ttlMs;
    this.done = new Set();          // msgId هایی که کامل شده‌اند (جلوگیری از پردازش دوباره)
  }

  async handlePacket(payload) {
    if (!payload || payload.length < HEADER_SIZE) return;
    const flags = payload[0];
    const msgId = payload[1];
    const idx = (payload[2] << 8) | payload[3];
    const total = (payload[4] << 8) | payload[5];
    const data = payload.slice(HEADER_SIZE);
    if (total === 0 || idx >= total) return;

    // اگر این msgId اخیراً کامل شده، پکت‌های تکراریِ بازپخش‌شده را نادیده بگیر
    if (this.done.has(msgId)) return;

    this._gc();

    let entry = this.buffers.get(msgId);
    if (!entry) {
      entry = { chunks: new Array(total), total, flags, count: 0, ts: Date.now() };
      this.buffers.set(msgId, entry);
    }
    if (entry.chunks[idx] !== undefined) return; // تکراری
    entry.chunks[idx] = data;
    entry.count++;
    entry.ts = Date.now();

    if (entry.count === entry.total) {
      this.buffers.delete(msgId);
      this.done.add(msgId);
      // نگه‌داشتن فقط 64 شناسه‌ی اخیر
      if (this.done.size > 64) this.done.delete(this.done.values().next().value);
      await this._finish(entry);
    }
  }

  async _finish(entry) {
    let len = entry.chunks.reduce((a, c) => a + (c ? c.length : 0), 0);
    let all = new Uint8Array(len);
    let off = 0;
    for (const c of entry.chunks) { if (c) { all.set(c, off); off += c.length; } }

    if (entry.flags & FLAG_COMPRESSED) {
      try { all = await gunzip(all); }
      catch (e) { console.error('[protocol] gunzip failed', e); return; }
    }

    try {
      const msg = JSON.parse(new TextDecoder().decode(all));
      this.onComplete(msg);
    } catch (e) {
      console.error('[protocol] JSON parse failed', e);
    }
  }

  _gc() {
    const now = Date.now();
    for (const [id, e] of this.buffers) {
      if (now - e.ts > this.ttlMs) this.buffers.delete(id);
    }
  }
}
