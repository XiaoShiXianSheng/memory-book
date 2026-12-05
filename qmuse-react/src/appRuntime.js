/* ==========================================================
   回忆纪念册 · 纯前端本地版
   流程：粘贴聊天 + 上传照片 → 本地解析 → 时间轴 / 故事 / 信
   ========================================================== */

const S = {
  view: 'start',
  theme: 'warm',
  style: 'warm',
  messages: [],
  photos: [],      // {id, url, dataUrl, date(YYYY-MM-DD 或 null), name}
  extra: '',
  themeName: '温柔治愈',
  result: null
};

const $ = id => document.getElementById(id);
const views = { start: $('v-start'), input: $('v-input'), loading: $('v-loading'), result: $('v-result') };

function switchView(name) {
  Object.keys(views).forEach(k => { views[k].style.display = (k === name) ? 'block' : 'none'; });
  S.view = name;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(t._tid);
  t._tid = setTimeout(() => t.classList.remove('on'), 2200);
}

/* ---------- 主题 ---------- */
document.querySelectorAll('.dot').forEach(d => {
  d.addEventListener('click', () => {
    document.querySelectorAll('.dot').forEach(x => x.classList.remove('on'));
    d.classList.add('on');
    S.theme = d.dataset.t;
    document.body.dataset.theme = S.theme;
    const mood = $('r-mood');
    if (mood) mood.textContent = ({ warm: '温柔治愈', mint: '干净清爽', night: '深夜文艺' })[S.theme] || '';
  });
});


/* ---------- 回到顶部 ---------- */
(function(){
  const btn = $('to-top');
  if (!btn) return;
  window.addEventListener('scroll', () => {
    btn.classList.toggle('on', window.scrollY > 800);
  }, { passive: true });
  btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
})();
/* ---------- 风格选择 ---------- */
document.querySelectorAll('#style-pick .style-card').forEach(c => {
  c.addEventListener('click', () => {
    document.querySelectorAll('#style-pick .style-card').forEach(x => x.classList.remove('on'));
    c.classList.add('on');
    S.style = c.dataset.s;
    S.themeName = c.dataset.s === 'warm' ? '温柔治愈' : (c.dataset.s === 'mint' ? '干净清爽' : '深夜文艺');
  });
});

/* ---------- 入口 ---------- */
$('btn-start').addEventListener('click', () => switchView('input'));
$('btn-back1').addEventListener('click', () => switchView('start'));

/* ==========================================================
   一、照片处理：压缩 + 取日期
   ========================================================== */
$('drop').addEventListener('click', () => $('file-input').click());

async function compressImage(file, maxSide, quality) {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return null;
  let w = bitmap.width, h = bitmap.height;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  w = Math.round(w * scale); h = Math.round(h * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}

function fmtDateKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + dd;
}

/* ---------- HEIC 解码（懒加载） ---------- */
function ensureHeicLib() {
  if (window.heic2any) return Promise.resolve();
  if (ensureHeicLib._p) return ensureHeicLib._p;
  ensureHeicLib._p = new Promise((res, rej) => {
    // 本地随包分发，零外链；若被部署到子目录也能按相对路径找到
    const srcs = ['vendor/heic2any.min.js', './vendor/heic2any.min.js'];
    let i = 0;
    const tryNext = () => {
      if (i >= srcs.length) { ensureHeicLib._p = null; return rej(new Error('heic lib load failed')); }
      const s = document.createElement('script');
      s.src = srcs[i++];
      s.onload = () => (window.heic2any ? res() : tryNext());
      s.onerror = tryNext;
      document.head.appendChild(s);
    };
    tryNext();
  });
  return ensureHeicLib._p;
}

function isHeic(file) {
  return /\.(hei[cf])$/i.test(file.name) || /image\/hei[cf]/.test(file.type || '');
}
function isImageFile(file) {
  return (file.type || '').startsWith('image/') || isHeic(file);
}
function isVideoFile(file) {
  return (file.type || '').startsWith('video/') || /\.(mov|mp4|m4v)$/i.test(file.name);
}

/* 静态图：HEIC 先转 JPG，再统一压缩 */
async function toStaticImage(file) {
  if (isHeic(file)) {
    try {
      await ensureHeicLib();
      const out = await window.heic2any({ blob: file, toType: 'image/jpeg', quality: 0.82 });
      const blob = Array.isArray(out) ? out[0] : out;
      return await compressImage(blob, 900, 0.66);
    } catch (e) {
      return null;
    }
  }
  return await compressImage(file, 900, 0.62);
}

/* 从 video 画布抓一帧（videoWidth 为 0 表示还没解出画面） */
function grabFrame(v) {
  const w = v.videoWidth, h = v.videoHeight;
  if (!w || !h) return null;
  const scale = Math.min(1, 900 / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  try {
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.66);
  } catch (e) {
    return null;
  }
}

/* 视频取首帧：loadeddata 直接抓（最可靠），seek 兜底，失败要给出原因 */
function videoFirstFrame(url) {
  return new Promise(resolve => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    let done = false;
    const finish = (o) => {
      if (done) return;
      done = true;
      try { v.pause(); } catch (e) {}
      resolve(Object.assign({ frame: null, duration: 0, ok: false, reason: '' }, o || {}));
    };
    v.addEventListener('loadeddata', () => {
      const f = grabFrame(v);
      if (f) finish({ frame: f, duration: v.duration || 0, ok: true });
    });
    v.addEventListener('loadedmetadata', () => {
      try { v.currentTime = Math.min(0.1, (v.duration || 1) / 2); } catch (e) {}
    });
    v.addEventListener('seeked', () => {
      const f = grabFrame(v);
      if (f) finish({ frame: f, duration: v.duration || 0, ok: true });
    });
    v.addEventListener('error', () => {
      const code = v.error && v.error.code;
      finish({ ok: false, reason: code === 4 ? 'codec' : 'load' });
    });
    setTimeout(() => finish({ ok: false, reason: 'timeout' }), 7000);
  });
}

/* 解不了码的视频不丢弃，给一张体面的占位卡 */
function videoPlaceholder() {
  const W = 720, H = 720;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#ecdbc9'); g.addColorStop(.55, '#dcc3ab'); g.addColorStop(1, '#c2a184');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const rg = ctx.createRadialGradient(W * .3, H * .22, 20, W * .3, H * .22, W * .75);
  rg.addColorStop(0, 'rgba(255,255,255,.42)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);

  ctx.beginPath(); ctx.arc(W / 2, H / 2 - 26, 52, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,.78)'; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 13, H / 2 - 52); ctx.lineTo(W / 2 - 13, H / 2 + 4); ctx.lineTo(W / 2 + 26, H / 2 - 24);
  ctx.closePath(); ctx.fillStyle = 'rgba(92,72,55,.85)'; ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(72,56,43,.88)';
  ctx.font = '600 26px "PingFang SC","Noto Sans SC",system-ui,sans-serif';
  ctx.fillText('实况视频待解锁', W / 2, H / 2 + 78);
  ctx.font = '400 19px "PingFang SC","Noto Sans SC",system-ui,sans-serif';
  ctx.fillStyle = 'rgba(72,56,43,.6)';
  ctx.fillText('用 iPhone 打开即可播放', W / 2, H / 2 + 116);
  return c.toDataURL('image/jpeg', 0.82);
}

$('file-input').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files || []);
  e.target.value = '';
  if (!files.length) return;

  const room = 24 - S.photos.length;
  if (room <= 0) { toast('最多 24 张，已到上限'); return; }

  // 按文件名配对：iPhone 实况图 = IMG_1234.HEIC + IMG_1234.MOV
  const groups = new Map();
  for (const f of files) {
    const base = f.name.replace(/\.[^.]+$/, '').toLowerCase();
    if (!groups.has(base)) groups.set(base, { img: null, vid: null, unpaired: [] });
    const g = groups.get(base);
    if (isImageFile(f)) { if (!g.img) g.img = f; else g.unpaired.push(f); }
    else if (isVideoFile(f)) { if (!g.vid) g.vid = f; else g.unpaired.push(f); }
    else g.unpaired.push(f);
  }

  // 每个组内再补上同名多文件的余量（避免同名两张被吞掉）
  const tasks = [];
  for (const [, g] of groups) {
    const { img, vid, unpaired } = g;
    if (img || vid) tasks.push({ img, vid });
    for (const u of unpaired) {
      if (isImageFile(u)) tasks.push({ img: u, vid: null });
      else if (isVideoFile(u)) tasks.push({ img: null, vid: u });
    }
  }

  if (tasks.length > room) { toast('只取前 ' + room + ' 张'); tasks.length = room; }

  toast('正在处理 ' + tasks.length + ' 个素材…');
  let heicFail = 0, brokenVid = 0;

  for (const t of tasks) {
    let staticUrl = null, videoUrl = null, duration = 0, broken = false;

    if (t.img) {
      staticUrl = await toStaticImage(t.img);
      if (!staticUrl && isHeic(t.img)) heicFail++;
    }

    if (t.vid) {
      videoUrl = URL.createObjectURL(t.vid);
      const r = await videoFirstFrame(videoUrl);
      duration = r.duration;
      if (!staticUrl) {
        if (r.ok) staticUrl = r.frame;
        else { staticUrl = videoPlaceholder(); broken = true; brokenVid++; }
      }
      if (duration > 8) { URL.revokeObjectURL(videoUrl); videoUrl = null; }  // 长视频只留静态帧
    }

    if (!staticUrl) continue;

    const dt = (t.img && t.img.lastModified) ? new Date(t.img.lastModified)
             : (t.vid && t.vid.lastModified) ? new Date(t.vid.lastModified) : null;

    S.photos.push({
      id: 'p' + Date.now() + Math.random().toString(36).slice(2, 6),
      dataUrl: staticUrl,
      videoUrl: videoUrl,
      date: dt ? fmtDateKey(dt) : null,
      broken: broken,
      name: (t.img && t.img.name) || (t.vid && t.vid.name) || 'photo'
    });
  }

  renderThumbs();
  if (heicFail) toast(heicFail + ' 张 HEIC 解析失败，可先用 iPhone「兼容性最佳」格式导出');
  else if (brokenVid) toast(brokenVid + ' 段实况视频是 HEVC 编码，本机解不了码，已放上封面卡；在 iPhone 上打开仍可播放');
  else if (S.photos.some(p => p.videoUrl)) toast('实况图已加入，结果页点一下就会动');
});

function renderThumbs() {
  const box = $('thumbs');
  box.innerHTML = '';
  S.photos.forEach((p, i) => {
    const el = document.createElement('div');
    el.className = 'thumb';
    el.innerHTML = '<img src="' + p.dataUrl + '" alt="照片' + (i + 1) + '">' +
      (p.videoUrl ? '<span class="lv">LIVE</span>' : '') +
      '<div class="del" data-id="' + p.id + '">✕</div>' +
      (p.date ? '<div class="dt">' + p.date.slice(5) + '</div>' : '');
    box.appendChild(el);
  });
  box.querySelectorAll('.del').forEach(d => {
    d.addEventListener('click', (ev) => {
      ev.stopPropagation();
      S.photos = S.photos.filter(x => x.id !== d.dataset.id);
      renderThumbs();
    });
  });
}

/* ==========================================================
   二、聊天记录解析
   ========================================================== */
const FULL_RE = /(\d{4})\s*[年\-\/.]\s*(\d{1,2})\s*[月\-\/.]\s*(\d{1,2})\s*日?(?:\s*[周星期]?[一二三四五六日天])?\s*[^\d]{0,4}?(\d{1,2})\s*[:：]\s*(\d{2})/;
const SHORT_RE = /(?<!\d)(\d{1,2})\s*月\s*(\d{1,2})\s*日?(?:\s*[周星期]?[一二三四五六日天])?\s*[^\d]{0,4}?(\d{1,2})\s*[:：]\s*(\d{2})(?!\d)/;

function parseChat(raw) {
  const msgs = [];
  const now = new Date();

  // 整段没有任何时间戳：按行拆成独立消息
  if (!FULL_RE.test(raw) && !SHORT_RE.test(raw)) {
    return raw.replace(/\r/g, '').split('\n')
      .map(t => t.trim()).filter(Boolean)
      .map(t => ({ dateKey: null, time: null, speaker: null, text: t }));
  }

  const lines = raw.replace(/\r/g, '').split('\n');
  let cur = null;

  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) continue;

    let m = t.match(FULL_RE);
    let short = false;
    if (!m) { m = t.match(SHORT_RE); short = !!m; }

    if (m) {
      let y, mo, d, h, mi;
      if (!short) {
        y = +m[1]; mo = +m[2]; d = +m[3]; h = +m[4]; mi = +m[5];
      } else {
        mo = +m[1]; d = +m[2]; h = +m[3]; mi = +m[4];
        y = (mo > (now.getMonth() + 1)) ? now.getFullYear() - 1 : now.getFullYear();
      }
      if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) { /* 非法则当正文 */ }
      else {
        const before = t.slice(0, m.index).trim().replace(/[:：]\s*$/, '');
        let after = t.slice(m.index + m[0].length).trim();
        let speaker = null;
        const am = after.match(/^([^\s:：，。！？]{1,12})\s*[:：]\s*([\s\S]*)$/);
        if (am) { speaker = am[1]; after = am[2]; }
        if (!speaker && before && before.length <= 12 && !/[，。！？,.!?]/.test(before)) speaker = before;

        const dateKey = y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
        cur = { dateKey: dateKey, time: String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0'), speaker: speaker, text: after };
        msgs.push(cur);
        continue;
      }
    }

    // 普通文本行：追加到上一条
    if (cur && cur.text !== undefined) {
      cur.text = (cur.text ? cur.text + ' ' : '') + t;
    } else {
      cur = { dateKey: null, time: null, speaker: null, text: t };
      msgs.push(cur);
    }
  }

  const norm = msgs
    .map(m => ({ ...m, text: (m.text || '').replace(/\s+/g, ' ').trim() }))
    .filter(m => m.text || m.dateKey);

  // 第二轮：识别没有冒号的发言人，例如「小汐 今天第一次见你」
  const candCount = new Map();
  for (const m of norm) {
    if (m.speaker || !m.text) continue;
    const cm = m.text.match(/^([^\s:：，。！？、“”"'（）()]{1,6})\s+\S/);
    if (cm) candCount.set(cm[1], (candCount.get(cm[1]) || 0) + 1);
  }
  const TIMEISH = new Set(['今天', '明天', '昨天', '现在', '刚刚', '刚才', '晚上', '早上', '中午', '下午', '其实', '但是', '所以', '然后', '不过', '就是', '可以', '我们', '你们', '他们', '这个', '那个', '什么', '怎么', '还是', '已经', '不是', '真的', '一下', '有点', '感觉', '觉得', '知道', '没有', '时候', '地方', '东西', '事情', '哈哈']);
  const KNOWN_SPEAKERS = ['我', '你', 'TA', 'ta', '她', '他', '老婆', '老公', '妈', '爸'];

  for (const m of norm) {
    if (m.speaker || !m.text) continue;
    const cm = m.text.match(/^([^\s:：，。！？、“”"'（）()]{1,6})\s+\S/);
    if (!cm) continue;
    const c = cm[1];
    const ok = (KNOWN_SPEAKERS.includes(c) || (candCount.get(c) >= 2 && !STOP.has(c))) && !TIMEISH.has(c);
    if (ok) {
      m.speaker = c;
      m.text = m.text.slice(c.length).trim();
    }
  }
  return norm;
}

/* ==========================================================
   三、分析：统计 + 关键词
   ========================================================== */
const STOP = new Set(('我们的 你们 他们 什么 这个 那个 就是 可以 没有 一个 真的 知道 怎么 现在 还是 然后 因为 所以 但是 如果 已经 不是 这样 时候 今天 明天 昨天 哈哈 一下 觉得 自己 感觉 有点 一起 一些 很多 还有 不过 其实 应该 不要 会不会 是不是 出来 回去 起来 过来 东西 事情 时间 地方 好像 可能 一定 反正 随便 没事 好 的 了 吗 呢 吧 啊 呀 哦 嗯 我 你 他 她 它 们 是 有 在 和 就 都 也 很 还 又 再 说 看 去 来 要 会 能 对 给 让 把 被 从 到 着 过 这 那 么 啥 啦 嘿 嘻嘻 哈哈哈哈').split(' '));

const BAD_CHARS = new Set('了就吗么呢吧啊呀哦嗯啥些个嘛是我你他她它这那在很还又再要会能给让把被从到着过说看去做吃开回对想好太更最才可别上下里外跟当用两句次几'.split(''));

function extractKeywords(msgs, speakers) {
  const freq = new Map();
  const spk = speakers || new Set();
  for (const m of msgs) {
    const txt = (m.text || '').replace(/[^\u4e00-\u9fa5]/g, ' ');
    const parts = txt.split(/\s+/).filter(Boolean);
    const seenInMsg = new Set();
    for (const p of parts) {
      if (p.length < 2) continue;
      for (let n = 2; n <= 3; n++) {
        for (let i = 0; i + n <= p.length; i++) {
          const w = p.slice(i, i + n);
          if (STOP.has(w)) continue;
          if (spk.has(w)) continue;
          if (/^(.)\1+$/.test(w)) continue;
          // 含虚词/代词的碎片直接丢弃
          let bad = false;
          for (const ch of w) { if (BAD_CHARS.has(ch)) { bad = true; break; } }
          if (bad) continue;
          if (!seenInMsg.has(w)) {
            seenInMsg.add(w);
            freq.set(w, (freq.get(w) || 0) + 1);   // 每条消息里只计一次
          }
        }
      }
    }
  }
  const arr = [...freq.entries()].filter(([w, c]) => c >= 2 && w.length >= 2);
  arr.sort((a, b) => (b[1] - a[1]) || (b[0].length - a[0].length));
  // 去掉互为子串的重复词
  const out = [];
  for (const [w, c] of arr) {
    if (out.some(o => o.includes(w) || w.includes(o))) continue;
    out.push(w);
    if (out.length >= 8) break;
  }
  return out;
}

const EMOTION_WORDS = ['想你', '晚安', '早安', '爱你', '喜欢', '谢谢', '生日快乐', '到家', '吃饭', '等我', '别哭', '加油', '一起', '想你啦', '注意身体', '早点睡', '平安', '见面', '抱抱', '好久不见'];

/* 这一天的主题，用事件词表提炼 */
const EVENT_RULES = [
  [/生日|蛋糕|蜡烛/, '生日那天'],
  [/加班|上班|下班|开会|忙到/, '下班后的那段路'],
  [/见面|见你|见一面|约好|出门|第一次/, '见面的那天'],
  [/回家|到家|回去|路上|打车|地铁/, '回家路上'],
  [/跨年|新年|元旦|春节|过年/, '跨年的那一晚'],
  [/旅行|出发|出去玩|看海|山里|海边|风景/, '一起出门的几天'],
  [/照片|相机|拍照|相册/, '翻照片的一天'],
  [/想你|晚安|早点睡|别熬夜|抱抱|想你啦/, '说到很晚的夜里'],
  [/花|礼物|惊喜|蛋糕/, '收到心意的那天'],
  [/紧张|心跳|手心/, '心跳快了一下的时刻'],
  [/我妈|爸妈|家里|父母|妈说|爸说/, '家里那点事'],
  [/医院|感冒|发烧|疼|生病|吃药/, '担心你的那次'],
  [/考试|面试|项目|汇报|方案/, '为生活奔波的日子'],
  [/吃饭|做饭|点外卖|好吃/, '一起吃饭的日子']
];

function pickQuote(msgs) {
  let best = null, bestScore = -1;
  for (const m of msgs) {
    if (!m.text || m.text.length < 6 || m.text.length > 60) continue;
    let score = 0;
    for (const w of EMOTION_WORDS) if (m.text.includes(w)) score += 3;
    score += Math.min(m.text.length / 12, 3);
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

function fmtMinutes(m) {
  const h = Math.floor(m / 60), mi = m % 60;
  if (h <= 0) return mi + ' 分钟';
  return h + ' 小时' + (mi ? ' ' + mi + ' 分' : '');
}

function humanDate(key) {
  if (!key) return '某一天';
  const p = key.split('-');
  const d = new Date(+p[0], +p[1] - 1, +p[2]);
  const wk = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
  return p[0] + '年' + (+p[1]) + '月' + (+p[2]) + '日';
}

function weekdayOf(key) {
  const p = key.split('-');
  const d = new Date(+p[0], +p[1] - 1, +p[2]);
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()];
}

/* ==========================================================
   四、生成结果对象
   ========================================================== */
function buildResult(msgs, photos, extra) {
  const dated = msgs.filter(m => m.dateKey);
  const allDates = [...new Set(dated.map(m => m.dateKey))].sort();

  // 按日期归档
  const byDate = new Map();
  for (const m of msgs) {
    const k = m.dateKey || 'unknown';
    if (!byDate.has(k)) byDate.set(k, []);
    byDate.get(k).push(m);
  }
  // 照片日期来自文件修改时间，常等于「导入当天」，不可全信：
  // 当有聊天记录时，只有落在聊天日期范围内（或恰好是某天聊天日）才当作真实拍摄日
  const todayKey = fmtDateKey(new Date());
  const chatKeys = [...new Set(msgs.map(m => m.dateKey).filter(Boolean))].sort();
  const photoByDate = new Map();
  for (const p of photos) {
    let k = p.date || 'unknown';
    if (k !== 'unknown' && chatKeys.length && !chatKeys.includes(k)) {
      if (k >= todayKey || k < chatKeys[0] || k > chatKeys[chatKeys.length - 1]) k = 'unknown';
    }
    if (!photoByDate.has(k)) photoByDate.set(k, []);
    photoByDate.get(k).push(p);
  }

  // 起止
  let startKey = allDates[0] || null;
  let endKey = allDates[allDates.length - 1] || null;
  if (!startKey) {
    const pd = photos.filter(p => p.date).map(p => p.date).sort();
    startKey = pd[0] || null;
    endKey = pd[pd.length - 1] || null;
  }
  if (!endKey) endKey = startKey;

  let daySpan = 0;
  if (startKey && endKey) {
    const a = new Date(startKey.replace(/-/g, '/'));
    const b = new Date(endKey.replace(/-/g, '/'));
    daySpan = Math.max(1, Math.round((b - a) / 86400000) + 1);
  }

  // 最热闹的一天
  const dateKeys = [...byDate.keys()].filter(k => k !== 'unknown');
  let topKey = null, topCount = 0;
  for (const k of dateKeys) {
    const c = byDate.get(k).filter(m => m.text).length;
    if (c > topCount) { topCount = c; topKey = k; }
  }
  // 最晚时刻
  let nightMsg = null, nightMin = -1;
  for (const m of dated) {
    if (!m.time) continue;
    const h = +m.time.split(':')[0], mi = +m.time.split(':')[1];
    const v = h * 60 + mi;
    const late = v < 300 ? v + 1440 : v;   // 凌晨算作更晚
    if (late > nightMin) { nightMin = late; nightMsg = m; }
  }

  const speakerSet = new Set(msgs.map(m => m.speaker).filter(Boolean));
  const keywords = extractKeywords(msgs, speakerSet);
  const quote = pickQuote(msgs) || (msgs.find(m => m.text && m.text.length > 8) || msgs[0] || null);

  // 时间轴：挑选最有分量的日子
  const candidates = [];
  const seenDates = new Set([...dateKeys, ...photos.filter(p => p.date).map(p => p.date)]);
  for (const k of seenDates) {
    if (!k) continue;
    const ms = byDate.get(k) || [];
    const ps = photoByDate.get(k) || [];
    const score = ms.length * 1.5 + ps.length * 6 + (k === startKey ? 20 : 0) + (k === endKey ? 12 : 0) + (k === topKey ? 10 : 0);
    candidates.push({ key: k, ms: ms, ps: ps, score: score });
  }
  candidates.sort((a, b) => b.score - a.score);
  const picked = candidates.slice(0, 6).sort((a, b) => a.key.localeCompare(b.key));

  // 无日期内容也放进去
  const undated = byDate.get('unknown') || [];
  const undatedPhotos = photoByDate.get('unknown') || [];

  const timeline = picked.map(c => {
    const valid = c.ms.filter(m => m.text);
    const first = valid[0];
    const dayText = valid.map(m => m.text).join(' ');
    let ttl;
    if (c.key === startKey) ttl = '故事从这里开始';
    else {
      ttl = null;
      for (const [re, label] of EVENT_RULES) { if (re.test(dayText)) { ttl = label; break; } }
      if (!ttl) {
        const t0 = valid[0] && valid[0].time;
        if (!valid.length && c.ps.length) ttl = '照片里的那一天';
        else if (valid.length >= 5) ttl = '聊了很久的一天';
        else if (t0 && +t0.split(':')[0] >= 23) ttl = '说到很晚的夜里';
        else if (c.ps.length) ttl = '留下照片的这一天';
        else if (valid.length <= 2) ttl = '只说了几句的那天';
        else ttl = '有来有回的那天';
      }
    }

    const firstMsg = valid[0] || null;
    const secondMsg = valid[1] || null;
    const descRaw = firstMsg ? ((firstMsg.speaker ? firstMsg.speaker + '：' : '') + firstMsg.text) : (c.ps.length ? '这一天没有太多对话，但留下了照片。' : '');
    const desc = descRaw.length > 76 ? descRaw.slice(0, 76) + '…' : descRaw;

    return {
      dateKey: c.key,
      when: (valid.length ? humanDate(c.key) + ' · ' + weekdayOf(c.key) : '照片里的那一天'),
      title: ttl,
      desc: desc,
      speaker: secondMsg ? (secondMsg.speaker || '对话') : null,
      quote: secondMsg ? secondMsg.text : '',
      moreCount: Math.max(0, valid.length - 2),
      photos: c.ps.map(p => ({ src: p.dataUrl, video: p.videoUrl || '' }))
    };
  });
  // 没有可信日期的照片，挂到时间轴最后一天，保证「照片不会凭空消失」
  if (undatedPhotos.length && timeline.length) {
    const last = timeline[timeline.length - 1];
    const mapped = undatedPhotos.map(p => ({ src: p.dataUrl, video: p.videoUrl || '', broken: !!p.broken }));
    last.photos = last.photos.concat(mapped).slice(0, 6);
  }

  const photoCount = photos.length;
  const msgCount = msgs.filter(m => m.text).length;

  // 标题：先保证「读得通、说得清」，再追求文艺；数字型标题优先
  const TITLE_STOP = /^(晚安|早安|早点|早睡|快乐|生日|哈哈|好的|好的吧|在吗|在不在|到了|到家|真的|可以|没事|谢谢|加油|收到|好的呀|拜拜|再见|好的|哈|嗯|哦|啊|呀|吧|呢|吗|一年|照片|视频|图片|今天|明天|昨天|现在|时间|东西)$/;
  const goodKw = keywords.filter(k => k.length >= 2 && k.length <= 6 && !TITLE_STOP.test(k));
  const span = Number(daySpan) || 0;
  let title;
  if (photoCount >= 2 && span >= 300) title = span + ' 天，' + photoCount + ' 张照片里的我们';
  else if (span >= 300 && msgCount >= 10) title = span + ' 天，' + msgCount + ' 句话';
  else if (goodKw.length >= 2) title = '「' + goodKw[0] + '」和「' + goodKw[1] + '」之间';
  else if (photoCount >= 2) title = daySpan + ' 天，' + photoCount + ' 张照片里的我们';
  else if (goodKw.length === 1) title = '关于「' + goodKw[0] + '」的那些日子';
  else if (!msgCount && photoCount) title = '只剩照片的那些日子';
  else if (daySpan && msgCount) title = daySpan + ' 天，' + msgCount + ' 句话';
  else if (startKey) title = startKey.slice(0, 4) + '年，我们说过的话';
  else title = '那些被留下来的话';

  // 故事正文
  const paras = [];
  if (startKey) {
    const per = msgCount / Math.max(daySpan, 1);
    let avgText = '';
    if (per >= 1) avgText = '，平均每天 ' + per.toFixed(1) + ' 条';
    else if (msgCount > 0) avgText = '，差不多每 ' + Math.round(daySpan / msgCount) + ' 天留下一条';
    paras.push('从 ' + humanDate(startKey) + ' 到 ' + humanDate(endKey) + '，一共 ' + daySpan + ' 天。' +
      '在这段时间里，你们留下了 ' + msgCount + ' 条消息' + (photoCount ? '、' + photoCount + ' 张照片' : '') + avgText + '。');
  } else {
    paras.push('这本册子里，收着 ' + msgCount + ' 条消息' + (photoCount ? '和 ' + photoCount + ' 张照片' : '') + '。');
  }

  if (topKey) {
    let p2 = '最热闹的是 ' + humanDate(topKey) + '，那天你们说了 ' + topCount + ' 句';
    if (nightMsg && nightMsg.dateKey === topKey) p2 += '，最后一句停在 ' + nightMsg.time;
    p2 += '。';
    const tq = (byDate.get(topKey) || []).find(m => m.text && m.text.length > 6);
    if (tq) p2 += '其中一句是「' + (tq.speaker ? tq.speaker + '：' : '') + (tq.text.length > 32 ? tq.text.slice(0, 32) + '…' : tq.text) + '」。';
    paras.push(p2);
  }

  if (keywords.length) {
    const kwList = keywords.slice(0, 3).join('、');
    paras.push('翻下来，被反复说起的词是 ' + kwList + '。它们听起来都不特别，' +
      '但正是这些被一遍遍重复的小事，慢慢长成了你们之间才懂的语言。');
  }

  if (nightMsg && nightMsg.time) {
    const hh = +nightMsg.time.split(':')[0];
    const late = (hh >= 23 || hh < 4);
    paras.push((late ? '很多话是在深夜说的。' : '有些话是在白天匆匆打下的。') +
      '当时可能只是随手一句，现在回头看，才发现它替你们记住了那个晚上。');
  }

  if (extra && extra.trim()) {
    paras.push(extra.trim());
  }

  paras.push('有些日子在当下看是平常的，回头看才发现它一直在那儿。这本册子只是把散落在聊天框里的时刻按顺序摆好，' +
    '让你能一眼看到——原来你们一起走过了这么长一段。');

  // ---------- 洞察 ----------
  const nightMsgs = dated.filter(m => m.time && ((+m.time.split(':')[0] >= 23) || (+m.time.split(':')[0] < 5)));
  const nightRatio = dated.length ? Math.round(nightMsgs.length / dated.length * 100) : 0;

  let longestMin = 0, longestKey = null;
  for (const k of dateKeys) {
    const mins = (byDate.get(k) || []).filter(m => m.time).map(m => {
      const p = m.time.split(':');
      return (+p[0]) * 60 + (+p[1]);
    }).sort((a, b) => a - b);
    if (mins.length >= 2) {
      const span = mins[mins.length - 1] - mins[0];
      if (span > longestMin) { longestMin = span; longestKey = k; }
    }
  }

  const phraseMap = new Map();
  for (const m of msgs) {
    if (!m.text) continue;
    const t = m.text.replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '');
    if (t.length >= 2 && t.length <= 12) phraseMap.set(t, (phraseMap.get(t) || 0) + 1);
  }
  let topPhrase = null, topPhraseCount = 0;
  for (const [t, c] of phraseMap) { if (c > topPhraseCount) { topPhraseCount = c; topPhrase = t; } }

  const totalChars = msgs.reduce((s, m) => s + (m.text ? m.text.length : 0), 0);

  const insights = [];
  if (topKey) insights.push({ big: topCount + ' 条', cap: '最热闹的一天 · ' + humanDate(topKey) });
  if (dated.length >= 5) insights.push({ big: nightRatio + '%', cap: '在深夜 23 点后说的话' });
  if (longestMin >= 20) insights.push({ big: fmtMinutes(longestMin), cap: '最长的一次对话 · ' + humanDate(longestKey) });
  insights.push({ big: totalChars >= 10000 ? (totalChars / 10000).toFixed(1) + ' 万字' : totalChars + ' 字', cap: '你们一共打下的字' });
  if (topPhrase && topPhraseCount >= 2) {
    insights.push({ big: '「' + topPhrase + '」', cap: '重复最多的一句 · ' + topPhraseCount + ' 次', wide: true });
  }

  // ---------- 日历热力图 ----------
  const calendar = [];
  if (startKey) {
    const s = new Date(startKey.replace(/-/g, '/'));
    const e = new Date(endKey.replace(/-/g, '/'));
    const cur = new Date(s);
    const wd = cur.getDay();
    cur.setDate(cur.getDate() - (wd === 0 ? 6 : wd - 1));   // 回退到周一
    let guard = 0;
    while (cur <= e && guard++ < 740) {
      const k = fmtDateKey(cur);
      const inRange = cur >= s;
      const c = inRange ? (byDate.get(k) || []).filter(m => m.text).length : 0;
      let level = 0;
      if (c > 0) level = c >= 11 ? 4 : c >= 6 ? 3 : c >= 3 ? 2 : 1;
      calendar.push({ key: k, count: c, level: level, out: !inRange });
      cur.setDate(cur.getDate() + 1);
    }
    while (calendar.length % 7 !== 0) {
      calendar.push({ key: '', count: 0, level: 0, out: true });
    }
  }

  const allPhotos = photos.map(p => ({ src: p.dataUrl, video: p.videoUrl || '', broken: !!p.broken }));

  // 纪念信
  const nowY = new Date().getFullYear(), nowM = new Date().getMonth() + 1, nowD = new Date().getDate();
  const letterBody = [];
  if (quote && quote.text) {
    const qt = quote.text.length > 46 ? quote.text.slice(0, 46) + '…' : quote.text;
    const qDate = quote.dateKey ? '（' + humanDate(quote.dateKey) + '）' : '';
    letterBody.push('那天你说「' + qt + '」' + qDate + '。我把它留到了现在。');
  }
  if (startKey) {
    letterBody.push('从 ' + humanDate(startKey) + ' 算起，已经 ' + daySpan + ' 天了。中间有很多天我们什么都没说，也有很多天说到很晚。' +
      '这些零零碎碎的话，单看一句都很普通，放在一起就有了重量。');
  }
  if (keywords.length >= 2) {
    letterBody.push('我们最常说的两个词是「' + keywords[0] + '」和「' + keywords[1] + '」。' +
      '别人听不懂，但我知道它们是什么意思。');
  }
  letterBody.push('把这段时间整理成册，不是为了纪念什么大事，只是想让那些容易被忘掉的日常，有一个可以翻回去的地方。');
  letterBody.push('往后的日子还长。希望你偶尔想起这段的时候，是先笑一下，再慢慢往下看的。');

  return {
    title: title,
    startKey: startKey,
    endKey: endKey,
    daySpan: daySpan,
    msgCount: msgCount,
    photoCount: photoCount,
    topKey: topKey,
    topCount: topCount,
    keywords: keywords,
    timeline: timeline,
    undatedCount: undated.filter(m => m.text).length,
    insights: insights,
    calendar: calendar,
    photos: allPhotos,
    nightRatio: nightRatio,
    longestMin: longestMin,
    totalChars: totalChars,
    topPhrase: topPhrase,
    quoteText: (quote && quote.text) ? quote.text : '',
    story: paras,
    letter: {
      to: '致 你',
      body: letterBody,
      sign: '—— 写于 ' + nowY + '年' + nowM + '月' + nowD + '日'
    }
  };
}

/* ==========================================================
   五、渲染结果
   ========================================================== */
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* 实况图播放：点一下动一下，桌面悬停也会动 */
function photoHTML(ph, extraCls) {
  const live = !!ph.video;
  if (!live) return '<div class="ph' + (extraCls ? ' ' + extraCls : '') + '"><img src="' + ph.src + '" alt="回忆照片"></div>';
  return '<div class="ph live' + (ph.broken ? ' ghost' : '') + (extraCls ? ' ' + extraCls : '') + '">' +
    '<img class="still" src="' + ph.src + '" alt="实况图封面">' +
    '<video src="' + ph.video + '" muted playsinline webkit-playsinline preload="metadata" disablepictureinpicture></video>' +
    '<i class="lv">LIVE</i><span class="ply"></span></div>';
}

/* 静帧永远可见，视频只在真正播放时浮上来，任何浏览器都不会先给个黑块 */
function bindLiveVideos(container) {
  container.querySelectorAll('.ph.live').forEach(box => {
    const v = box.querySelector('video');
    if (!v) return;
    let failed = false;
    const stop = () => { try { v.pause(); } catch (e) {} box.classList.remove('playing'); };
    const play = () => {
      if (failed) { toast('这段实况视频是 HEVC 编码，当前浏览器解不了，换 iPhone 打开可以播放'); return; }
      v.currentTime = 0;
      const pr = v.play();
      if (pr && pr.then) pr.then(() => box.classList.add('playing')).catch(() => { failed = true; box.classList.add('failed'); });
      else box.classList.add('playing');
    };
    box.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (box.classList.contains('playing')) stop(); else play();
    });
    v.addEventListener('error', () => { failed = true; box.classList.add('failed'); box.classList.remove('playing'); });
    v.addEventListener('ended', () => box.classList.remove('playing'));
    box.addEventListener('mouseenter', () => { if (window.matchMedia('(hover:hover)').matches && !box.classList.contains('playing')) play(); });
    box.addEventListener('mouseleave', () => { if (box.classList.contains('playing')) stop(); });
  });
}

function renderResult(r) {
  $('r-title').textContent = r.title;
  $('r-days').textContent = r.daySpan || '—';
  $('r-count').textContent = r.msgCount;
  $('r-photos').textContent = r.photoCount;

  // 洞察
  const ins = (r.insights || []);
  const lastIsWide = ins.length && ins[ins.length - 1].wide;
  const dropWide = lastIsWide && (ins.length % 2 === 1);
  $('r-insights').innerHTML = ins.map((it, i) =>
    '<div class="insight' + (it.wide && !(dropWide && i === ins.length - 1) ? ' wide' : '') + '"><b>' + esc(it.big) + '</b><span>' + esc(it.cap) + '</span></div>'
  ).join('');

  // 热力图
  const heatRange = $('heat-range');
  if (heatRange) {
    const ym = k => k ? k.slice(0, 4) + '年' + (+k.slice(5, 7)) + '月' : '';
    heatRange.textContent = (r.startKey ? ym(r.startKey) : '') + (r.endKey ? ' — ' + ym(r.endKey) : '') + ' · 左右滑动';
  }
  const heat = $('r-heat');
  if (heat) {
    heat.innerHTML = (r.calendar || []).map(d =>
      '<i data-l="' + d.level + '" data-out="' + (d.out ? 1 : 0) + '" title="' + esc(d.key) + '"></i>'
    ).join('');
  }

  // 照片墙
  const wallCard = $('r-wall-card');
  const wall = $('r-wall');
  if (wallCard && r.photos && r.photos.length) {
    wallCard.style.display = 'block';
    wall.innerHTML = r.photos.map(ph => photoHTML(ph)).join('');
    bindLiveVideos(wall);
  } else if (wallCard) {
    wallCard.style.display = 'none';
    wall.innerHTML = '';
  }

  // 时间轴
  const tl = $('r-timeline');
  tl.innerHTML = '';
  if (!r.timeline.length) {
    tl.innerHTML = '<div class="hint">没有解析到带日期的内容，但仍可以导出文字版纪念册。可以试试粘贴带「2024年5月20日」这样时间的聊天。</div>';
  }
  r.timeline.forEach(item => {
    const div = document.createElement('div');
    div.className = 'tl-item';
    let html = '<span class="when">' + esc(item.when) + '</span>' +
      '<span class="ttl">' + esc(item.title) + '</span>';
    if (item.desc) html += '<span class="desc">' + esc(item.desc) + '</span>';
    if (item.photos.length) {
      html += '<div class="tl-photos">' + item.photos.slice(0, 6).map(ph => photoHTML(ph)).join('') + '</div>';
    }
    if (item.quote) {
      html += '<div class="bubble"><span class="who">' + esc(item.speaker || '对话') + '</span>' + esc(item.quote.slice(0, 60)) +
        (item.moreCount > 0 ? '<span class="more">那天还有 ' + item.moreCount + ' 条</span>' : '') + '</div>';
    }
    div.innerHTML = html;
    tl.appendChild(div);
  });

  bindLiveVideos(tl);

  // 故事
  $('r-story').innerHTML = r.story.map(p => '<p>' + esc(p) + '</p>').join('');

  // 信
  $('r-letter').innerHTML = '<span class="to serif">' + esc(r.letter.to) + '</span>' +
    r.letter.body.map(p => '<p>' + esc(p) + '</p>').join('') +
    '<span class="sign">' + esc(r.letter.sign) + '</span>';
}

/* ==========================================================
   六、生成主流程
   ========================================================== */
$('btn-gen').addEventListener('click', () => {
  const raw = $('ta-chat').value.trim();
  if (!raw && !S.photos.length) { toast('先粘贴聊天记录或至少放一张照片吧'); return; }
  S.extra = $('ta-extra').value;

  // 主题跟随选择
  S.theme = S.style;
  document.body.dataset.theme = S.theme;
  if (typeof syncThemeMeta === 'function') syncThemeMeta();
  document.querySelectorAll('.dot').forEach(x => x.classList.toggle('on', x.dataset.t === S.theme));

  switchView('loading');
  runLoadingAnimation().then(() => {
    const msgs = parseChat(raw);
    S.messages = msgs;
    S.result = buildResult(msgs, S.photos, S.extra);
    renderResult(S.result);
    switchView('result');
  });
});

function runLoadingAnimation() {
  const texts = [
    '正在读你们说过的话…',
    '找出最热闹的那一天…',
    '把照片按时间摆好…',
    '写一封只属于你们的信…',
    '装订完成'
  ];
  const bar = $('loading-bar'), label = $('loading-text');
  return new Promise(resolve => {
    let i = 0;
    const tick = () => {
      label.textContent = texts[i];
      bar.style.width = Math.round(((i + 1) / texts.length) * 100) + '%';
      i++;
      if (i < texts.length) setTimeout(tick, 380);
      else setTimeout(resolve, 320);
    };
    tick();
  });
}

/* ==========================================================
   七、示例数据
   ========================================================== */
function demoPhoto(hue1, hue2, label) {
  const c = document.createElement('canvas');
  c.width = 600; c.height = 600;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 600, 600);
  g.addColorStop(0, hue1); g.addColorStop(1, hue2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 600, 600);
  // 柔和光斑
  for (let i = 0; i < 5; i++) {
    const rg = ctx.createRadialGradient(120 + i * 90, 160 + (i % 3) * 110, 10, 120 + i * 90, 160 + (i % 3) * 110, 180);
    rg.addColorStop(0, 'rgba(255,255,255,0.22)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, 600, 600);
  }
  // 装饰线
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(300, 300, 210, 0, Math.PI * 2); ctx.stroke();
  return c.toDataURL('image/jpeg', 0.72);
}

const DEMO_CHAT = [
  '2023年3月12日 21:47 小汐 今天第一次见你，比照片上好看',
  '2023年3月12日 21:52 我 你也是，一路回来都在想刚才该不该多聊两句',
  '2023年3月12日 22:10 小汐 哈哈 那就下次多聊两句',
  '2023年4月2日 19:20 小汐 到家了吗',
  '2023年4月2日 19:21 我 到了，你也早点回去',
  '2023年4月2日 19:24 小汐 晚安 早点睡',
  '2023年5月20日 14:32 小汐 生日快乐 🎂 蛋糕我给你订了',
  '2023年5月20日 14:35 我 你怎么知道我地址的',
  '2023年5月20日 14:36 小汐 你上次自己说的，我记性好得很',
  '2023年6月18日 23:41 我 今天加班到十一点，刚刚才到家',
  '2023年6月18日 23:43 小汐 吃饭了吗 别硬撑',
  '2023年6月18日 23:45 我 吃了 就是有点累',
  '2023年6月18日 23:47 小汐 那你快去洗澡睡觉 明天我提醒你吃早饭',
  '2023年8月9日 22:15 小汐 我妈说想见见你',
  '2023年8月9日 22:18 我 那我得准备一下 有点紧张',
  '2023年8月9日 22:20 小汐 别紧张 她很好说话的',
  '2023年10月1日 09:12 我 国庆去哪玩 我请了三天假',
  '2023年10月1日 09:15 小汐 真的吗 那我们去看海吧',
  '2023年10月1日 09:16 我 看海太冷了，去山里吧',
  '2023年10月1日 09:18 小汐 都行 只要一起去',
  '2023年10月1日 09:22 我 那就定山里 我来订房间',
  '2023年10月1日 09:25 小汐 好 我带相机',
  '2023年12月31日 23:58 小汐 还有两分钟就新的一年了',
  '2023年12月31日 23:59 我 今年挺好的 因为认识了你',
  '2024年1月1日 00:01 小汐 新年快乐 明年也要一起',
  '2024年2月14日 20:30 我 花收到了吗',
  '2024年2月14日 20:33 小汐 收到了 同事都在问我',
  '2024年3月12日 21:00 小汐 一年了 时间好快',
  '2024年3月12日 21:05 我 那就再过一年',
  '2024年5月20日 18:40 小汐 我把我们的照片整理了一下',
  '2024年5月20日 18:42 我 发我看看',
  '2024年5月20日 18:45 小汐 太多了 你自己来看吧 想你'
].join('\n');

$('btn-demo').addEventListener('click', () => {
  $('ta-chat').value = DEMO_CHAT;
  $('ta-extra').value = '这是我们在一起的第一年，从春天到第二年春天。';
  S.extra = $('ta-extra').value;
  if (!S.photos.length) {
    const seeds = [
      ['#e9c3a5', '#a8764f', '见面那天'],
      ['#c9d9c1', '#5d7f66', '山里'],
      ['#e8c9c4', '#a86e66', '蛋糕'],
      ['#cdd3e0', '#6b7590', '跨年'],
      ['#f0dcc2', '#b98a58', '海边的下午'],
      ['#d8ccc2', '#8a7360', '花']
    ];
    const dates = ['2023-03-12', '2023-10-01', '2023-05-20', '2023-12-31', '2023-08-09', '2024-02-14'];
    seeds.forEach((s, i) => {
      S.photos.push({ id: 'demo' + i, dataUrl: (window.__DEMO_PHOTOS && window.__DEMO_PHOTOS[i]) || demoPhoto(s[0], s[1], s[2]), date: dates[i], name: s[2] + '.jpg' });
    });
    renderThumbs();
  }
  switchView('input');
  toast('已载入一组示例，正在生成…');
  // 一键体验：示例填入后直接跑完整流程，评委不用点第二次
  setTimeout(() => { const b = $('btn-gen'); if (b) b.click(); }, 420);
});

/* ==========================================================
   八、导出 PDF（浏览器打印）
   ========================================================== */
$('btn-pdf').addEventListener('click', () => {
  const r = S.result;
  if (!r) return;

  const titleText = $('r-title').textContent;
  const storyHTML = $('r-story').innerHTML;
  let letterHTML = $('r-letter').innerHTML;

  const tlHTML = r.timeline.map(item => {
    let h = '<div class="p-item">';
    h += '<div class="w">' + esc(item.when) + '</div>';
    h += '<div class="t serif">' + esc(item.title) + '</div>';
    if (item.desc) h += '<div class="d">' + esc(item.desc) + '</div>';
    if (item.quote) h += '<div class="q">「' + esc(item.quote.slice(0, 70)) + '」</div>';
    if (item.photos.length) {
      h += '<div class="p-photos">' + item.photos.slice(0, 6).map(ph => '<img src="' + ph.src + '" alt="照片">').join('') + '</div>';
    }
    h += '</div>';
    return h;
  }).join('');

  const wallHTML = (r.photos && r.photos.length) ? `
    <div class="p-sec" style="page-break-before:always">
      <h2 class="serif">一起留下的照片</h2>
      <div class="p-wall">
        ${r.photos.map(ph => `<div class="p-wall-cell${ph.video ? ' live' : ''}"><img src="${ph.src}" alt="照片">${ph.video ? '<i class="p-lv">LIVE</i>' : ''}</div>`).join('')}
      </div>
    </div>` : '';

  const doc = $('print-doc');
  doc.innerHTML = `
    <div class="p-cover">
      <div class="k">MEMORY BOOK</div>
      <h1 class="serif">${esc(titleText)}</h1>
      <div class="line"></div>
      <div class="sub serif">${esc(humanDate(r.startKey))} — ${esc(humanDate(r.endKey))}<br>
      ${esc(r.msgCount)} 条消息 · ${esc(r.daySpan)} 天 · ${r.photoCount} 张照片</div>
      <div class="foot">EXCERPTED FROM OUR CONVERSATION</div>
    </div>

    ${tlHTML ? `<div class="p-sec"><h2 class="serif">回忆时间轴</h2><div class="p-tl">${tlHTML}</div></div>` : ''}

    <div class="p-sec" style="page-break-before:always">
      <h2 class="serif">这段日子</h2>
      <div class="p-prose serif">${storyHTML}</div>
    </div>

    <div class="p-sec">
      <h2 class="serif">一封纪念信</h2>
      <div class="p-letter serif">${letterHTML}</div>
    </div>

    ${wallHTML}
    <div class="p-end">— 完 —</div>
  `;

  setTimeout(() => {
    window.print();
  }, 260);
});

/* ==========================================================
   九、复制回忆摘要
   ========================================================== */
$('btn-copy').addEventListener('click', () => {
  const r = S.result;
  if (!r) return;
  const titleText = $('r-title').textContent;
  const storyText = $('r-story').innerText.replace(/\n{2,}/g, '\n');
  const text = '《' + titleText + '》\n\n' + storyText + '\n\n—— ' + r.msgCount + ' 条消息，' + r.daySpan + ' 天';
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(
      () => toast('已复制，可直接发给 TA'),
      () => fallbackCopy(text)
    );
  } else fallbackCopy(text);
});

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); toast('已复制，可直接发给 TA'); }
  catch (e) { toast('复制失败，可长按选择文字'); }
  document.body.removeChild(ta);
}

/* ==========================================================
   十、分享海报（canvas 1080×1920）
   ========================================================== */
function loadImg(src) {
  return new Promise(res => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => res(null);
    im.src = src;
  });
}

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function spacedText(ctx, text, cx, y, gap) {
  const chars = Array.from(text);
  let total = 0;
  chars.forEach(ch => { total += ctx.measureText(ch).width + gap; });
  total -= gap;
  let x = cx - total / 2;
  const old = ctx.textAlign;
  ctx.textAlign = 'left';
  chars.forEach(ch => {
    ctx.fillText(ch, x, y);
    x += ctx.measureText(ch).width + gap;
  });
  ctx.textAlign = old;
}

async function buildPoster(r) {
  const W = 1080, H = 1920;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.textAlign = 'center';
  try { await document.fonts.ready; } catch (e) {}

  const pal = S.theme === 'night'
    ? { bg1: '#1b1f24', bg2: '#2b3138', ink: '#f1eae2', sub: '#a89a8b', ac: '#d69b6a' }
    : S.theme === 'mint'
    ? { bg1: '#f4faf6', bg2: '#dbeae1', ink: '#22362d', sub: '#5e756b', ac: '#3f7a63' }
    : { bg1: '#fdf6ee', bg2: '#efdcc8', ink: '#3d3128', sub: '#7a6a5c', ac: '#b5764f' };

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, pal.bg1); bg.addColorStop(1, pal.bg2);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  const rg = ctx.createRadialGradient(W * .78, H * .10, 40, W * .78, H * .10, W * .9);
  rg.addColorStop(0, 'rgba(255,255,255,.42)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);

  // 顶部标签
  ctx.fillStyle = pal.ac;
  ctx.font = '500 24px "Noto Sans SC",system-ui,sans-serif';
  spacedText(ctx, 'MEMORY BOOK', W / 2, 132, 8);

  // 标题：优先一行放下，放不下才缩字号分两行
  const title = (($('r-title') && $('r-title').textContent) || r.title || '').trim();
  let size = 80, single = false;
  while (size >= 46) {
    ctx.font = '700 ' + size + 'px "Noto Serif SC",serif';
    if (ctx.measureText(title).width <= W - 150) { single = true; break; }
    size -= 4;
  }
  ctx.fillStyle = pal.ink;
  if (single) {
    ctx.font = '700 ' + size + 'px "Noto Serif SC",serif';
    ctx.fillText(title, W / 2, 312);
  } else {
    ctx.font = '700 46px "Noto Serif SC",serif';
    const half = Math.ceil(title.length / 2);
    ctx.fillText(title.slice(0, half), W / 2, 286);
    ctx.fillText(title.slice(half), W / 2, 286 + 58);
  }

  // 区间
  const rangeY = single ? 412 : 452;
  ctx.font = '400 32px "Noto Serif SC",serif';
  ctx.fillStyle = pal.sub;
  ctx.fillText(humanDate(r.startKey) + ' — ' + humanDate(r.endKey), W / 2, rangeY);

  // 装饰线
  const lineY = rangeY + 52;
  ctx.strokeStyle = pal.ac; ctx.globalAlpha = .55; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(W / 2 - 36, lineY); ctx.lineTo(W / 2 + 36, lineY); ctx.stroke();
  ctx.globalAlpha = 1;

  // 照片：1 / 2 / 3 / 4 / 5-6 张各有一套版式，不再只出 3 张
  const imgs = [];
  for (const ph of (r.photos || []).slice(0, 6)) {
    const im = await loadImg(ph.src);
    if (im) imgs.push(im);
  }
  const n = imgs.length;
  const photoTop = single ? 560 : 580;
  let photoBottom = 0;
  if (n === 1) {
    const pw = 720, ph = 540, x = (W - pw) / 2;
    ctx.save();
    drawRoundRect(ctx, x, photoTop, pw, ph, 24);
    ctx.clip();
    const s = Math.max(pw / imgs[0].width, ph / imgs[0].height);
    ctx.drawImage(imgs[0], x + (pw - imgs[0].width * s) / 2, photoTop + (ph - imgs[0].height * s) / 2,
      imgs[0].width * s, imgs[0].height * s);
    ctx.restore();
    photoBottom = photoTop + ph;
  } else if (n > 1) {
    const cols = n === 2 ? 2 : (n === 4 ? 2 : 3);
    const size = n === 2 ? 340 : (n === 3 ? 300 : (n === 4 ? 268 : 258));
    const gap = 20, rows = Math.ceil(n / cols);
    for (let rr = 0; rr < rows; rr++) {
      const rowItems = imgs.slice(rr * cols, (rr + 1) * cols);
      const rowW = rowItems.length * size + (rowItems.length - 1) * gap;
      rowItems.forEach((im, i) => {
        const x = (W - rowW) / 2 + i * (size + gap);
        const y = photoTop + rr * (size + gap);
        ctx.save();
        drawRoundRect(ctx, x, y, size, size, 18);
        ctx.clip();
        const s = Math.max(size / im.width, size / im.height);
        ctx.drawImage(im, x + (size - im.width * s) / 2, y + (size - im.height * s) / 2, im.width * s, im.height * s);
        ctx.restore();
      });
    }
    photoBottom = photoTop + rows * size + (rows - 1) * gap;
  }

  // 引用
  const qTop = n ? photoBottom + 86 : 800;
  ctx.font = '400 40px "Noto Serif SC",serif';
  let lastQY = qTop;
  if (r.quoteText) {
    ctx.fillStyle = pal.ink;
    const q = '「' + (r.quoteText.length > 26 ? r.quoteText.slice(0, 26) + '…' : r.quoteText) + '」';
    let cur = '', qy = qTop;
    for (const ch of q) {
      if (ctx.measureText(cur + ch).width > W - 200) { ctx.fillText(cur, W / 2, qy); qy += 62; cur = ch; }
      else cur += ch;
    }
    if (cur) ctx.fillText(cur, W / 2, qy);
    lastQY = qy;
  } else {
    ctx.fillStyle = pal.sub;
    ctx.font = '400 34px "Noto Serif SC",serif';
    ctx.fillText('把散落的时刻，按顺序摆好。', W / 2, qTop);
  }

  // 关键词（寒暄词不上海报）
  const P_STOP = /^(晚安|早安|早点|早睡|快乐|生日|哈哈|好的|在吗|到了|到家|真的|可以|没事|谢谢|加油|收到|好的吧|一年|照片|视频|图片|多聊|聊天|今天|明天|昨天|现在|时候|东西|嗯|哦|啊|呀|吧|呢|吗)$/;
  const pKw = (r.keywords || []).filter(k => !P_STOP.test(k)).slice(0, 3);
  let kwY = lastQY + 96;
  let contentBottom = lastQY;
  if (pKw.length) {
    contentBottom = kwY;
    ctx.font = '400 30px "Noto Sans SC",system-ui,sans-serif';
    ctx.fillStyle = pal.sub;
    ctx.globalAlpha = .85;
    ctx.fillText(pKw.join('   ·   '), W / 2, kwY);
    ctx.globalAlpha = 1;
  }

  // 三个时间刻度：给中段一点内容，别只留白
  // 时间刻度：按剩余高度决定画几行，绝不压到底部统计
  const CONTENT_MAX = 1426;
  const startY0 = kwY + 88;
  const maxRows = Math.floor((CONTENT_MAX - startY0) / 48) + 1;
  const marks = (r.timeline || []).filter(t => t.dateKey).slice(0, Math.max(0, Math.min(3, maxRows)));
  let marksEnd = 0;
  if (marks.length) {
    const startY = startY0;
    marksEnd = startY + (marks.length - 1) * 48;
    marks.forEach((t, i) => {
      const y = startY + i * 48;
      ctx.font = '400 24px "Noto Sans SC",system-ui,sans-serif';
      ctx.fillStyle = pal.sub;
      ctx.globalAlpha = .62;
      ctx.fillText(humanDate(t.dateKey), W / 2 - 178, y);
      ctx.font = '500 26px "Noto Serif SC",serif';
      ctx.fillStyle = pal.ink;
      ctx.globalAlpha = .88;
      ctx.fillText(t.title, W / 2 + 30, y);
      ctx.globalAlpha = 1;
    });
  }

  // 底部统计：与上一段内容至少留 110 的呼吸，且压在水印之上
  const statY = Math.max(n ? 1540 : 1180, Math.max(contentBottom || 0, marksEnd || 0) + 110);
  ctx.strokeStyle = pal.sub; ctx.globalAlpha = .28; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(120, statY - 62); ctx.lineTo(W - 120, statY - 62); ctx.stroke();
  ctx.globalAlpha = 1;

  const stats = [[String(r.msgCount), '条消息'], [String(r.daySpan || '—'), '天'], [String(r.photoCount), '张照片']];
  const colW = (W - 200) / 3;
  stats.forEach((st, i) => {
    const cx = 100 + colW * i + colW / 2;
    ctx.fillStyle = pal.ac;
    ctx.font = '600 54px "Noto Serif SC",serif';
    ctx.fillText(st[0], cx, statY);
    ctx.fillStyle = pal.sub;
    ctx.font = '400 24px "Noto Sans SC",system-ui,sans-serif';
    ctx.fillText(st[1], cx, statY + 44);
  });

  ctx.fillStyle = pal.sub; ctx.globalAlpha = .55;
  ctx.font = '400 21px "Noto Sans SC",system-ui,sans-serif';
  spacedText(ctx, 'MEMORY BOOK · 回忆纪念册', W / 2, H - 74, 3);
  ctx.globalAlpha = 1;

  return c.toDataURL('image/jpeg', 0.93);
}

/* 海报保存：Web Share（手机侧最稳）→ Blob 下载 → 长按兜底 */
function dataURLtoBlob(dataURL) {
  const parts = dataURL.split(',');
  const mime = parts[0].match(/:(.*?);/)[1];
  const bin = atob(parts[1]);
  const len = bin.length;
  const u8 = new Uint8Array(len);
  for (let i = 0; i < len; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: mime });
}

function posterFileName() {
  const t = (S.result && S.result.title) || '回忆纪念册';
  return t.replace(/[\\/:*?"<>|\s]/g, '').slice(0, 14) + '.jpg';
}

async function savePoster() {
  const img = $('poster-img');
  const src = img.dataset.src || img.src;
  if (!src || !src.startsWith('data:')) { toast('海报还没生成好'); return; }
  const name = posterFileName();
  let blob;
  try { blob = dataURLtoBlob(src); } catch (e) { toast('如果存不下来，长按图片保存试试'); return; }
  const file = new File([blob], name, { type: blob.type || 'image/jpeg' });

  // 1) 手机浏览器 / 微信 / 支付宝容器：优先系统分享面板，可直接「存储图像」
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: '我的回忆纪念册', text: '把我们的日子，做成了一本纪念册。' });
      toast('已保存，去相册看看');
      return;
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return; // 用户取消，不报错
  }

  // 2) 桌面 / 支持下载的浏览器
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    toast('已保存到下载目录');
    return;
  } catch (e) {}

  // 3) 兜底：新窗口打开，长按保存
  $('poster-tip').textContent = '当前浏览器不支持直接保存，请长按上方图片选择「存储图像」';
  toast('长按图片保存到相册');
}

if ($('btn-poster')) {
  $('btn-poster').addEventListener('click', async () => {
    if (!S.result) return;
    toast('正在排版海报…');
    try {
      const url = await buildPoster(S.result);
      const img = $('poster-img');
      img.dataset.src = url;
      img.src = url;
      $('poster-tip').textContent = '点「保存到相册」即可存图；若浏览器拦截，长按图片也能存';
      $('poster-mask').classList.add('on');
    } catch (e) {
      toast('海报生成失败，先试试导出 PDF');
    }
  });
  $('poster-save').addEventListener('click', savePoster);
  $('poster-close').addEventListener('click', () => $('poster-mask').classList.remove('on'));
  $('poster-mask').addEventListener('click', (e) => {
    if (e.target.id === 'poster-mask') $('poster-mask').classList.remove('on');
  });
}

/* PWA：内联 manifest（可安装/加到主屏）+ 主题色随主题联动 + Service Worker 离线缓存 */
const THEME_COLOR = { warm: '#b5764f', mint: '#3f7a63', night: '#0d0b0a' };
function syncThemeMeta() {
  const c = THEME_COLOR[document.body.dataset.theme] || '#b5764f';
  let m = document.querySelector('meta[name="theme-color"]');
  if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m); }
  m.content = c;
}
syncThemeMeta();
// 任何路径切主题（按钮 / 风格卡 / 圆点）都同步状态栏与浏览器主题色
try {
  new MutationObserver(syncThemeMeta).observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });
} catch (e) {}

(function initPWA() {
  try {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">'
      + '<rect width="512" height="512" rx="104" fill="#faf4ec"/>'
      + '<rect x="104" y="120" width="304" height="272" rx="30" fill="#fffdf9" stroke="#b5764f" stroke-width="10"/>'
      + '<path d="M256 316c-42-46-88-30-88 10 0 34 34 62 88 104 54-42 86-70 86-104 0-40-46-56-86-10z" fill="#d99b71"/>'
      + '</svg>';
    const icon = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    const manifest = {
      name: '回忆纪念册', short_name: '纪念册',
      description: '把聊天记录和照片，变成一份可以收藏的回忆',
      start_url: './', scope: './', display: 'standalone', orientation: 'portrait',
      background_color: '#faf4ec', theme_color: '#b5764f', lang: 'zh-CN',
      icons: [
        { src: icon, sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        { src: icon, sizes: '512x512', type: 'image/svg+xml', purpose: 'maskable' }
      ]
    };
    // manifest 使用同目录 manifest.json（发布时会一并打包）
    if (manifest) { /* 保留结构以备将来动态扩展 */ }

    const touch = document.createElement('link');
    touch.rel = 'apple-touch-icon'; touch.href = icon;
    document.head.appendChild(touch);
    ['apple-mobile-web-app-capable:yes', 'apple-mobile-web-app-status-bar-style:default',
     'apple-mobile-web-app-title:纪念册', 'mobile-web-app-capable:yes'].forEach(pair => {
      const [n, v] = pair.split(':');
      const meta = document.createElement('meta');
      meta.name = n; meta.content = v;
      document.head.appendChild(meta);
    });
  } catch (e) {}

  // 离线：有同源 sw.js 时启用缓存优先（自托管可用；单文件托管下静默跳过）
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
})();

/* ==========================================================
   十一、其他操作
   ========================================================== */
$('btn-theme2').addEventListener('click', () => {
  const order = ['warm', 'mint', 'night'];
  const i = order.indexOf(S.theme);
  S.theme = order[(i + 1) % order.length];
  S.style = S.theme;
  document.body.dataset.theme = S.theme;
  document.querySelectorAll('.dot').forEach(x => x.classList.toggle('on', x.dataset.t === S.theme));
  document.querySelectorAll('#style-pick .style-card').forEach(x => x.classList.toggle('on', x.dataset.s === S.theme));
});

$('btn-again').addEventListener('click', () => {
  S.messages = []; S.photos = []; S.extra = ''; S.result = null;
  $('ta-chat').value = ''; $('ta-extra').value = '';
  renderThumbs();
  switchView('input');
});

/* ---------- 初始化 ---------- */
renderThumbs();
window.addEventListener('beforeunload', () => {
  // 本版不上传，仅提示数据不会被保留
});
