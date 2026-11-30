/* ===== SETUP: paste your Supabase project values (Project Settings → API) ===== */
const SUPABASE_URL = 'https://gvorhljuxjmbrndtlqfl.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_6T-sBcZHExEeuVaOxdRb5Q_OEK-DAGC';
/* ================================================================================ */

const MAX_MB = 50; // Supabase free plan caps any single file at 50 MB
const MODELS = ['Sora', 'Kling', 'Veo', 'Runway', 'Midjourney', 'Other'];
const HANDLE = /^[a-z0-9_]{3,20}$/;
const DEMO = !/^https?:\/\//.test(SUPABASE_URL) || SUPABASE_ANON_KEY.includes('YOUR_KEY');
const sb = DEMO ? null : window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (s, e = document) => e.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { user: null, channel: null, videos: [], cat: 'All', q: '' };

/* ---------- demo data (used until Supabase keys are set) ---------- */
const G = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/';
const day = n => new Date(Date.now() - n * 864e5).toISOString();
const DC = [
  { id: 'c1', name: 'Neon Dreams', handle: 'neondreams', bio: 'Cyberpunk cityscapes and dreamy loops, all generated.', avatar: '#e11d48' },
  { id: 'c2', name: 'Prompt Lab', handle: 'promptlab', bio: 'Testing the same prompt across every model.', avatar: '#0ea5e9' },
  { id: 'c3', name: 'Synthetic Cinema', handle: 'syntheticcinema', bio: 'Short films from text. No cameras.', avatar: '#16a34a' }
];
const DV = [
  ['v1', 'c1', 'Neon city flythrough (placeholder)', 'Sora', 'Aerial drone shot flying through a rainy neon-lit Tokyo at night, cinematic, 35mm', 'BigBuckBunny.mp4', 596, 48200, 2],
  ['v2', 'c2', 'Same prompt, 4 models (placeholder)', 'Kling', 'A fox running through snow at golden hour, slow motion', 'ElephantsDream.mp4', 653, 12400, 5],
  ['v3', 'c3', 'The last lighthouse (placeholder)', 'Veo', 'A lone lighthouse keeper watches a storm roll in, moody, film grain', 'Sintel.mp4', 888, 301000, 9],
  ['v4', 'c1', 'Chrome butterflies (placeholder)', 'Runway', 'Macro shot of chrome butterflies emerging from a cocoon', 'ForBiggerBlazes.mp4', 15, 980, 1],
  ['v5', 'c2', 'Surreal desert market (placeholder)', 'Midjourney', 'Surreal bazaar in a desert with floating lanterns, ultra detailed', 'ForBiggerEscapes.mp4', 15, 6700, 14],
  ['v6', 'c3', 'Tiny robot learns to dance (placeholder)', 'Other', 'A tiny robot learns to dance in an empty warehouse, soft light', 'ForBiggerFun.mp4', 60, 154000, 30]
].map(([id, channel_id, title, ai_model, prompt, f, duration_sec, views, d]) =>
  ({ id, channel_id, title, ai_model, prompt, video_url: G + f, source_type: 'url', duration_sec, views, created_at: day(d), thumbnail_url: null }));
const T = { videos: DV, likes: [], subscriptions: [], comments: [] };

/* ---------- helpers ---------- */
const fmtNum = n => { n = +n || 0; return n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace('.0', '') + 'K' : String(n); };
const fmtDur = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
const ago = d => {
  const s = (Date.now() - new Date(d)) / 1000;
  for (const [n, v] of [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]])
    if (s >= v) { const k = Math.floor(s / v); return `${k} ${n}${k > 1 ? 's' : ''} ago`; }
  return 'just now';
};
const ytId = u => { const m = String(u).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([\w-]{11})/); return m && m[1]; };
const probeDuration = src => new Promise(r => {
  const v = document.createElement('video'); v.preload = 'metadata';
  const t = setTimeout(() => r(null), 6000);
  v.onloadedmetadata = () => { clearTimeout(t); r(isFinite(v.duration) ? Math.round(v.duration) : null); };
  v.onerror = () => { clearTimeout(t); r(null); };
  v.src = src;
});
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 3500); }
function avatar(c = {}, size = 36) {
  const a = c.avatar || '#7c3aed', st = `width:${size}px;height:${size}px;font-size:${size * .42}px;`;
  return /^https?:/.test(a)
    ? `<div class="av" style="${st}background-image:url('${esc(a)}')"></div>`
    : `<div class="av" style="${st}background:${esc(a)}">${esc((c.name || '?')[0].toUpperCase())}</div>`;
}
function thumb(v) {
  if (v.thumbnail_url) return `<img loading="lazy" src="${esc(v.thumbnail_url)}" alt="">`;
  const y = ytId(v.video_url);
  if (y) return `<img loading="lazy" src="https://i.ytimg.com/vi/${y}/hqdefault.jpg" alt="">`;
  return `<video muted playsinline preload="metadata" src="${esc(v.video_url)}#t=0.5"></video>`;
}

/* ---------- data ---------- */
async function loadVideos() {
  if (DEMO) { S.videos = T.videos.map(v => ({ ...v, channels: DC.find(c => c.id === v.channel_id) })).sort((a, b) => b.created_at.localeCompare(a.created_at)); return; }
  const { data, error } = await sb.from('videos').select('*, channels(*)').order('created_at', { ascending: false }).limit(100);
  if (error) toast(error.message);
  S.videos = data || [];
}
async function getChannel(id) {
  if (DEMO) return DC.find(c => c.id === id);
  const { data } = await sb.from('channels').select('*').eq('id', id).maybeSingle();
  return data;
}
async function cnt(t, col, val) {
  if (DEMO) return T[t].filter(r => r[col] === val).length;
  const { count } = await sb.from(t).select('*', { count: 'exact', head: true }).eq(col, val);
  return count || 0;
}
async function has(t, col, val) {
  if (!S.user) return false;
  if (DEMO) return T[t].some(r => r[col] === val && r.user_id === S.user.id);
  const { data } = await sb.from(t).select('user_id').eq(col, val).eq('user_id', S.user.id).maybeSingle();
  return !!data;
}
async function toggle(t, col, val) {
  if (!S.user) return authModal();
  const on = await has(t, col, val);
  if (DEMO) { T[t] = on ? T[t].filter(r => !(r[col] === val && r.user_id === S.user.id)) : [...T[t], { [col]: val, user_id: S.user.id }]; return; }
  const { error } = on
    ? await sb.from(t).delete().eq(col, val).eq('user_id', S.user.id)
    : await sb.from(t).insert({ [col]: val, user_id: S.user.id });
  if (error) toast(error.message);
}

/* ---------- auth & channel ---------- */
let chain = Promise.resolve();
const setUser = u => (chain = chain.then(() => _setUser(u)).catch(console.error));
async function _setUser(u) {
  S.user = u || null; S.channel = null;
  if (u) {
    if (DEMO) S.channel = DC.find(c => c.owner === u.id) || null;
    else {
      const { data } = await sb.from('channels').select('*').eq('owner', u.id).maybeSingle();
      S.channel = data;
      const p = localStorage.getItem('pendingChannel');
      if (!S.channel && p) { localStorage.removeItem('pendingChannel'); await createChannel(JSON.parse(p)); }
    }
  }
  renderUserMenu();
}
async function initAuth() {
  if (DEMO) return renderUserMenu();
  const { data } = await sb.auth.getSession();
  await setUser(data.session?.user);
  sb.auth.onAuthStateChange((_e, s) => setTimeout(() => setUser(s?.user), 0));
}
async function createChannel(f) {
  const row = { name: f.name.trim(), handle: f.handle.trim().toLowerCase().replace(/^@/, ''), bio: (f.bio || '').trim(), avatar: f.avatar };
  if (!row.name || !HANDLE.test(row.handle)) { toast('Enter a channel name and a handle of 3–20 letters, numbers or underscores.'); return null; }
  if (DEMO) { const c = { ...row, id: 'c' + Date.now(), owner: S.user.id }; DC.push(c); S.channel = c; renderUserMenu(); return c; }
  const { data, error } = await sb.from('channels').insert({ ...row, owner: S.user.id }).select().single();
  if (error) { toast(error.code === '23505' ? 'That @handle is taken. Try another.' : error.message); return null; }
  S.channel = data; renderUserMenu(); return data;
}
const chanFrom = f => ({ name: f.name || '', handle: f.handle || '', bio: f.bio || '', avatar: (f.avatarUrl || '').trim() || f.avatarColor });
async function doAuth(mode, f) {
  if (mode === 'up') {
    const ch = chanFrom(f);
    if (!ch.name.trim() || !HANDLE.test(ch.handle.trim().toLowerCase().replace(/^@/, ''))) return toast('Enter a channel name and a handle of 3–20 letters, numbers or underscores.');
  }
  if (DEMO) {
    await setUser({ id: 'u_' + f.email, email: f.email });
    if (mode === 'up' && !S.channel) await createChannel(chanFrom(f));
  } else if (mode === 'up') {
    const { data, error } = await sb.auth.signUp({ email: f.email, password: f.password });
    if (error) return toast(error.message);
    localStorage.setItem('pendingChannel', JSON.stringify(chanFrom(f)));
    if (data.session) await setUser(data.session.user);
    else { closeModal(); return toast('Check your email to confirm, then sign in. Your channel is created automatically.'); }
  } else {
    const { data, error } = await sb.auth.signInWithPassword({ email: f.email, password: f.password });
    if (error) return toast(error.message);
    await setUser(data.user);
  }
  closeModal();
  if (S.user && !S.channel) channelModal(); else toast('Signed in');
}
async function signOut() { if (!DEMO) await sb.auth.signOut(); await setUser(null); location.hash = ''; route(); }

/* ---------- modals ---------- */
function openModal(html) {
  closeModal();
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="dialog" role="dialog" aria-modal="true"><button class="x" aria-label="Close">×</button>${html}</div>`;
  m.onclick = e => { if (e.target === m || e.target.classList.contains('x')) closeModal(); };
  document.body.appendChild(m); return m;
}
const closeModal = () => document.querySelector('.modal')?.remove();
document.addEventListener('keydown', e => e.key === 'Escape' && closeModal());
function wireTabs(m, cb) {
  m.querySelectorAll('.tab').forEach(b => b.onclick = () => {
    m.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x === b));
    m.querySelectorAll('[data-p]').forEach(p => p.hidden = p.dataset.p !== b.dataset.t);
    m.dataset.mode = b.dataset.t; cb && cb(b.dataset.t);
  });
  m.dataset.mode = m.querySelector('.tab').dataset.t;
}
const channelFields = (c = {}) => `
  <label>Channel name<input name="name" maxlength="40" value="${esc(c.name)}"></label>
  <label>@handle<input name="handle" maxlength="21" placeholder="mychannel" value="${esc(c.handle)}"></label>
  <label>Bio<textarea name="bio" rows="2" maxlength="300">${esc(c.bio)}</textarea></label>
  <div class="two"><label>Avatar colour<input type="color" name="avatarColor" value="#7c5cff"></label>
  <label>or avatar image URL<input name="avatarUrl" type="url" placeholder="https://…"></label></div>`;

function authModal() {
  const m = openModal(`<h2>Welcome to AI-Tube</h2>
    <div class="tabs"><button class="tab on" data-t="in">Sign in</button><button class="tab" data-t="up">Sign up</button></div>
    <form id="af"><label>Email<input name="email" type="email" required autocomplete="email"></label>
    <label>Password<input name="password" type="password" minlength="6" required autocomplete="current-password"></label>
    <div data-p="up" hidden><h3>Create your channel</h3>${channelFields()}</div>
    <button class="btn primary" type="submit">Sign in</button></form>`);
  wireTabs(m, t => $('.primary', m).textContent = t === 'up' ? 'Sign up & create channel' : 'Sign in');
  $('#af', m).onsubmit = async e => { e.preventDefault(); await doAuth(m.dataset.mode, Object.fromEntries(new FormData(e.target))); };
}
function channelModal() {
  const m = openModal(`<h2>Create your channel</h2><form id="cf">${channelFields()}<button class="btn primary" type="submit">Create channel</button></form>`);
  $('#cf', m).onsubmit = async e => {
    e.preventDefault();
    if (await createChannel(chanFrom(Object.fromEntries(new FormData(e.target))))) { closeModal(); toast('Channel created'); }
  };
}
function uploadModal() {
  const m = openModal(`<h2>Upload a video</h2>
    <form id="uf"><label>Title<input name="title" maxlength="120"></label>
    <label>AI model<select name="ai_model">${MODELS.map(x => `<option>${x}</option>`).join('')}</select></label>
    <label>Prompt / description<textarea name="prompt" rows="3" maxlength="2000"></textarea></label>
    <label>Thumbnail URL (optional)<input name="thumb" type="url" placeholder="https://…"></label>
    <div class="tabs"><button type="button" class="tab on" data-t="file">Upload MP4</button><button type="button" class="tab" data-t="url">Video URL</button></div>
    <div data-p="file"><label>MP4 file (max ${MAX_MB} MB)<input name="vfile" type="file" accept="video/mp4"></label></div>
    <div data-p="url" hidden><label>Direct .mp4 link or YouTube URL<input name="url" type="url" placeholder="https://…"></label></div>
    <button class="btn primary" type="submit">Publish</button></form>`);
  wireTabs(m);
  $('#uf', m).onsubmit = e => { e.preventDefault(); doUpload(e.target, m.dataset.mode); };
}
async function doUpload(form, mode) {
  const f = Object.fromEntries(new FormData(form)), btn = $('button[type=submit]', form);
  try {
    if (!f.title.trim()) throw Error('Add a title.');
    btn.disabled = true; btn.textContent = 'Publishing…';
    let url, src;
    if (mode === 'file') {
      const file = form.vfile.files[0];
      if (!file) throw Error('Choose an .mp4 file.');
      if (file.type !== 'video/mp4') throw Error('Only .mp4 files are supported.');
      if (file.size > MAX_MB * 1048576) throw Error(`File is over ${MAX_MB} MB. Host it elsewhere and use the Video URL tab.`);
      if (DEMO) url = URL.createObjectURL(file);
      else {
        const path = `${S.user.id}/${Date.now()}-${file.name.replace(/[^\w.-]/g, '_')}`;
        const { error } = await sb.storage.from('ai-videos').upload(path, file, { contentType: 'video/mp4', cacheControl: '3600' });
        if (error) throw error;
        url = sb.storage.from('ai-videos').getPublicUrl(path).data.publicUrl;
      }
      src = 'upload';
    } else {
      url = (f.url || '').trim();
      if (!/^https?:\/\//.test(url)) throw Error('Enter a valid http(s) link.');
      src = ytId(url) ? 'youtube' : 'url';
    }
    const row = { channel_id: S.channel.id, title: f.title.trim(), ai_model: f.ai_model, prompt: f.prompt.trim(), thumbnail_url: f.thumb.trim() || null, video_url: url, source_type: src, duration_sec: ytId(url) ? null : await probeDuration(url) };
    if (DEMO) T.videos.push({ id: 'v' + Date.now(), views: 0, created_at: new Date().toISOString(), ...row });
    else { const { error } = await sb.from('videos').insert(row); if (error) throw error; }
    closeModal(); await loadVideos(); location.hash = ''; route(); toast('Published');
  } catch (e) { toast(e.message || 'Upload failed'); btn.disabled = false; btn.textContent = 'Publish'; }
}

/* ---------- views ---------- */
function renderUserMenu() {
  const el = $('#userMenu');
  if (!S.user) { el.innerHTML = '<button class="btn primary" id="signin">Sign In / Create Channel</button>'; $('#signin').onclick = authModal; return; }
  el.innerHTML = `<div class="menu"><button class="btn" id="mbtn" style="padding:3px" aria-label="Account menu">${avatar(S.channel || { name: S.user.email }, 34)}</button>
    <div class="menu-pop" id="pop" hidden>${S.channel
      ? `<button data-a="mine">My channel (@${esc(S.channel.handle)})</button>`
      : '<button data-a="make">Create channel</button>'}<button data-a="out">Sign out</button></div></div>`;
  $('#mbtn').onclick = e => { e.stopPropagation(); $('#pop').hidden = !$('#pop').hidden; };
  $('#pop').onclick = e => {
    const a = e.target.dataset.a; $('#pop').hidden = true;
    if (a === 'mine') location.hash = '#/channel/' + S.channel.id; else if (a === 'make') channelModal(); else if (a === 'out') signOut();
  };
}
document.addEventListener('click', () => { const p = $('#pop'); if (p) p.hidden = true; });

function card(v) {
  const ch = v.channels || {};
  return `<article><a class="thumb" href="#/watch/${v.id}">${thumb(v)}<span class="badge model">${esc(v.ai_model)}</span>${v.duration_sec ? `<span class="badge dur">${fmtDur(v.duration_sec)}</span>` : ''}</a>
    <div class="meta"><a href="#/channel/${v.channel_id}" aria-label="${esc(ch.name)}">${avatar(ch, 36)}</a>
    <div><a class="title" href="#/watch/${v.id}">${esc(v.title)}</a><a class="ch" href="#/channel/${v.channel_id}">${esc(ch.name)}</a>
    <div class="sub">${fmtNum(v.views)} views • ${ago(v.created_at)}</div></div></div></article>`;
}
function renderHome() {
  const q = S.q.toLowerCase();
  const list = S.videos.filter(v => (S.cat === 'All' || v.ai_model === S.cat) && (!q || [v.title, v.prompt, v.channels?.name, v.ai_model].join(' ').toLowerCase().includes(q)));
  $('#view').innerHTML = list.length ? `<div class="grid">${list.map(card).join('')}</div>`
    : '<p class="empty">No videos match. Try another category or upload the first one.</p>';
}
async function renderWatch(id) {
  const v = S.videos.find(x => x.id === id);
  if (!v) return $('#view').innerHTML = '<p class="empty">Video not found.</p>';
  const y = ytId(v.video_url), ch = v.channels || {};
  const player = y
    ? `<iframe src="https://www.youtube.com/embed/${y}" allowfullscreen allow="autoplay; encrypted-media; picture-in-picture"></iframe>`
    : `<video controls autoplay playsinline src="${esc(v.video_url)}"></video>`;
  $('#view').innerHTML = `<div class="watch"><div class="player">${player}</div>
    <h1>${esc(v.title)}</h1>
    <div class="row between gap"><div class="row gap"><a href="#/channel/${v.channel_id}">${avatar(ch, 44)}</a>
      <div><a class="ch strong" href="#/channel/${v.channel_id}">${esc(ch.name)}</a><div class="sub" id="subcount">&nbsp;</div></div>
      <button class="btn" id="subBtn">Subscribe</button></div>
      <button class="btn" id="likeBtn">👍 <span id="likeCount">0</span></button></div>
    <div class="desc"><div class="sub">${fmtNum(v.views + 1)} views • ${ago(v.created_at)} • <span class="tag">${esc(v.ai_model)}</span></div>
      <h3>AI prompt</h3><p class="prompt">${esc(v.prompt || 'No prompt shared.')}</p></div>
    <section><h3 id="ccount">Comments</h3>
      <form class="cform" id="cform"><input name="body" maxlength="1000" placeholder="Add a comment" aria-label="Add a comment"><button class="btn" type="submit">Comment</button></form>
      <div id="clist"></div></section></div>`;
  v.views++; if (!DEMO) sb.rpc('increment_views', { vid: id });
  const refresh = async () => {
    if (!$('#likeBtn')) return;
    $('#likeCount').textContent = await cnt('likes', 'video_id', id);
    $('#likeBtn').classList.toggle('on', await has('likes', 'video_id', id));
    $('#subcount').textContent = fmtNum(await cnt('subscriptions', 'channel_id', v.channel_id)) + ' subscribers';
    const s = await has('subscriptions', 'channel_id', v.channel_id);
    $('#subBtn').textContent = s ? 'Subscribed' : 'Subscribe'; $('#subBtn').classList.toggle('on', s);
  };
  $('#likeBtn').onclick = async () => { await toggle('likes', 'video_id', id); refresh(); };
  $('#subBtn').onclick = async () => { await toggle('subscriptions', 'channel_id', v.channel_id); refresh(); };
  $('#cform').onsubmit = async e => {
    e.preventDefault();
    if (!S.user) return authModal();
    if (!S.channel) return channelModal();
    const body = e.target.body.value.trim(); if (!body) return;
    if (DEMO) T.comments.push({ id: 'm' + Date.now(), video_id: id, user_id: S.user.id, channel_id: S.channel.id, body, created_at: new Date().toISOString() });
    else { const { error } = await sb.from('comments').insert({ video_id: id, user_id: S.user.id, channel_id: S.channel.id, body }); if (error) return toast(error.message); }
    e.target.reset(); loadComments(id);
  };
  refresh(); loadComments(id);
}
async function loadComments(id) {
  let list;
  if (DEMO) list = T.comments.filter(c => c.video_id === id).map(c => ({ ...c, channels: DC.find(x => x.id === c.channel_id) })).reverse();
  else { const { data } = await sb.from('comments').select('*, channels(name,avatar,handle)').eq('video_id', id).order('created_at', { ascending: false }); list = data || []; }
  if (!$('#clist')) return;
  $('#ccount').textContent = `${list.length} comment${list.length === 1 ? '' : 's'}`;
  $('#clist').innerHTML = list.map(c => `<div class="comment">${avatar(c.channels, 36)}<div><div><strong>@${esc(c.channels?.handle)}</strong> <span class="sub">${ago(c.created_at)}</span></div><p>${esc(c.body)}</p></div></div>`).join('');
}
async function renderChannel(id) {
  const c = await getChannel(id);
  if (!c) return $('#view').innerHTML = '<p class="empty">Channel not found.</p>';
  const col = /^#/.test(c.avatar) ? c.avatar : '#6d4aff', vids = S.videos.filter(v => v.channel_id === id);
  $('#view').innerHTML = `<div class="banner" style="background:linear-gradient(120deg,${esc(col)},#15151b 85%)"></div>
    <div class="chead">${avatar(c, 88)}<div><h1>${esc(c.name)}</h1><div class="sub">@${esc(c.handle)} • <span id="subcount">0 subscribers</span> • ${vids.length} video${vids.length === 1 ? '' : 's'}</div>
    <p>${esc(c.bio)}</p><button class="btn" id="subBtn">Subscribe</button></div></div>
    ${vids.length ? `<div class="grid">${vids.map(card).join('')}</div>` : '<p class="empty">This channel has no videos yet.</p>'}`;
  const refresh = async () => {
    if (!$('#subBtn')) return;
    $('#subcount').textContent = fmtNum(await cnt('subscriptions', 'channel_id', id)) + ' subscribers';
    const s = await has('subscriptions', 'channel_id', id);
    $('#subBtn').textContent = s ? 'Subscribed' : 'Subscribe'; $('#subBtn').classList.toggle('on', s);
  };
  $('#subBtn').onclick = async () => { await toggle('subscriptions', 'channel_id', id); refresh(); };
  refresh();
}
function route() {
  const [, p, id] = location.hash.split('/');
  window.scrollTo(0, 0);
  $('#pills').hidden = !!p;
  if (p === 'watch') return renderWatch(id);
  if (p === 'channel') return renderChannel(id);
  renderHome();
}

/* ---------- boot ---------- */
$('#pills').innerHTML = ['All', ...MODELS].map(m => `<button class="pill${m === 'All' ? ' on' : ''}">${m}</button>`).join('');
$('#pills').onclick = e => {
  if (!e.target.classList.contains('pill')) return;
  S.cat = e.target.textContent;
  document.querySelectorAll('.pill').forEach(b => b.classList.toggle('on', b === e.target));
  renderHome();
};
$('#search').oninput = e => { S.q = e.target.value; if (location.hash.length > 2) { location.hash = ''; } else renderHome(); };
$('#uploadBtn').onclick = () => !S.user ? authModal() : !S.channel ? channelModal() : uploadModal();
window.addEventListener('hashchange', route);
$('#demo').hidden = !DEMO;
(async () => { await initAuth(); await loadVideos(); route(); })();

/* ---------- admin panel ----------
   The code is never stored in this file. It is checked on the server (Supabase)
   by the admin_* functions in admin.sql, so view-source can't reveal it. */
let ADMIN = null; // code held in memory only, cleared on lock or refresh
async function adminRpc(fn, args = {}) {
  const { data, error } = await sb.rpc(fn, { code: ADMIN, ...args });
  if (error) { toast(error.message); return null; }
  return data;
}
function adminGate() {
  if (DEMO) return toast('The admin panel needs your Supabase keys.');
  if (ADMIN) return adminPanel();
  const m = openModal(`<h2>Admin</h2><form id="gf"><label>Admin code<input name="code" type="password" autocomplete="off" autofocus></label><button class="btn primary" type="submit">Unlock</button></form>`);
  $('#gf', m).onsubmit = async e => {
    e.preventDefault();
    const code = e.target.code.value;
    const { data, error } = await sb.rpc('admin_login', { code });
    if (error) return toast(error.message.includes('function') ? 'Run admin.sql in Supabase first.' : error.message);
    if (!data) return toast('Wrong code.');
    ADMIN = code; adminPanel();
  };
}
async function adminPanel() {
  const m = openModal(`<h2>Admin panel</h2>
    <div class="tabs"><button class="tab on" data-t="channels">Channels</button><button class="tab" data-t="videos">Videos</button><button class="tab" data-t="settings">Settings</button></div>
    <div id="ap"><p class="sub">Loading…</p></div>`);
  $('.dialog', m).classList.add('wide');
  const ap = $('#ap', m);
  let d, tab = 'channels';
  const load = async () => {
    d = await adminRpc('admin_data');
    if (!d) { ADMIN = null; closeModal(); toast('Admin code rejected. Unlock again.'); return false; }
    return true;
  };
  const render = () => {
    if (tab === 'channels') {
      ap.innerHTML = d.channels.length ? `<div class="atable-wrap"><table class="atable"><tr><th>Channel</th><th>Handle</th><th>Videos</th><th>Created</th><th></th></tr>${d.channels.map(c =>
        `<tr><td>${esc(c.name)}</td><td>@${esc(c.handle)}</td><td>${c.videos}</td><td>${ago(c.created_at)}</td><td><div class="acts"><button class="btn sm danger" data-act="delch" data-id="${c.id}" data-name="${esc(c.name)}">Delete</button></div></td></tr>`).join('')}</table></div>` : '<p class="empty">No channels yet.</p>';
    } else if (tab === 'videos') {
      ap.innerHTML = d.videos.length ? `<div class="atable-wrap"><table class="atable"><tr><th>Video</th><th>Channel</th><th>Model</th><th>Views</th><th></th></tr>${d.videos.map(v =>
        `<tr><td>${esc(v.title)}${v.flagged ? '<span class="flagtag">Flagged</span>' : ''}</td><td>${esc(v.channel_name)}</td><td>${esc(v.ai_model)}</td><td>${fmtNum(v.views)}</td><td><div class="acts">
        <button class="btn sm" data-act="${v.flagged ? 'unflag' : 'flag'}" data-id="${v.id}">${v.flagged ? 'Unflag' : 'Flag'}</button>
        <button class="btn sm danger" data-act="delvid" data-id="${v.id}" data-name="${esc(v.title)}">Delete</button></div></td></tr>`).join('')}</table></div>
        <p class="sub">Flagged videos are hidden from everyone until you unflag them.</p>` : '<p class="empty">No videos yet.</p>';
    } else {
      ap.innerHTML = `<form id="codeForm"><h3>Change admin code</h3>
        <label>New code (8+ characters)<input name="n1" type="password" autocomplete="new-password"></label>
        <label>Repeat new code<input name="n2" type="password" autocomplete="new-password"></label>
        <button class="btn primary" type="submit">Change code</button></form>
        <button class="btn" data-act="lock" style="margin-top:14px">Lock admin panel</button>`;
    }
  };
  wireTabs(m, t => { tab = t; render(); });
  ap.onclick = async e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const { act, id, name } = b.dataset; let ok;
    if (act === 'lock') { ADMIN = null; closeModal(); return toast('Admin locked'); }
    if (act === 'flag' || act === 'unflag') ok = await adminRpc('admin_flag_video', { vid: id, flag: act === 'flag' });
    else if (act === 'delvid') {
      if (!confirm(`Delete the video “${name}”? This can't be undone.`)) return;
      ok = await adminRpc('admin_delete_video', { vid: id });
    } else if (act === 'delch') {
      if (!confirm(`Delete the channel “${name}” with all its videos and comments? This can't be undone.`)) return;
      const rm = confirm('Also delete the owner’s sign-in account, so they can’t just make a new channel?\n\nOK = delete the account too\nCancel = keep the account');
      ok = await adminRpc('admin_delete_channel', { cid: id, remove_account: rm });
    }
    if (ok === false) { ADMIN = null; closeModal(); return toast('Admin code rejected.'); }
    if (ok) {
      toast('Done');
      if (await load()) render();
      loadVideos().then(() => { if (location.hash.length < 3) renderHome(); });
    }
  };
  ap.onsubmit = async e => {
    e.preventDefault();
    const { n1, n2 } = Object.fromEntries(new FormData(e.target));
    if (n1.length < 8) return toast('Use at least 8 characters.');
    if (n1 !== n2) return toast('The two codes don’t match.');
    const ok = await adminRpc('admin_set_code', { new_code: n1 });
    if (ok) { ADMIN = n1; e.target.reset(); toast('Admin code changed'); }
  };
  if (await load()) render();
}
$('#adminBtn').onclick = adminGate;
