/* MovieAura — Full app (family mode always ON). Replace API_KEY placeholder. */
const API_KEY = 'df65b0a640dcbc7db221f7751ec8f1be';
const API_BASE = 'https://api.themoviedb.org/3';
const IMG_W200 = 'https://image.tmdb.org/t/p/w300';
const IMG_W500 = 'https://image.tmdb.org/t/p/w500';

// Elements
const typeMovie = document.getElementById('typeMovie');
const typeTV = document.getElementById('typeTV');
const searchInput = document.getElementById('searchInput');
const clearSearch = document.getElementById('clearSearch');
const genreSelect = document.getElementById('genreSelect');
const yearInput = document.getElementById('yearInput');
const sortSelect = document.getElementById('sortSelect');
const heroRow = document.getElementById('heroRow');
const grid = document.getElementById('grid');
const resultsMeta = document.getElementById('resultsMeta');
const sentinel = document.getElementById('sentinel');
const wishlistList = document.getElementById('wishlistList');
const clearWishlist = document.getElementById('clearWishlist');
const modal = document.getElementById('modal');
const modalBody = document.getElementById('modalBody');
const modalClose = document.getElementById('modalClose');
const toast = document.getElementById('toast');

let state = {
  contentType: 'movie',
  mode: 'discover',
  tab: 'now',
  query: '',
  page: 1,
  total_pages: 1,
  loading: false,
  items: []
};

const W_KEY = 'movieaura_wishlist_v1';

function saveWishlist(list){ localStorage.setItem(W_KEY, JSON.stringify(list)); }
function getWishlist(){ try{ return JSON.parse(localStorage.getItem(W_KEY) || '[]'); }catch{return []; } }
function isWish(type,id){ return getWishlist().some(i=>i.id===id && i.type===type); }
function addToWishlist(item){ const list=getWishlist(); if(!isWish(item.type,item.id)){ list.unshift(item); saveWishlist(list); renderWishlist(); showToast('Added to wishlist'); } else { showToast('Already in wishlist'); } }
function removeFromWishlist(type,id){ let list=getWishlist(); list=list.filter(i=>!(i.type===type && i.id===id)); saveWishlist(list); renderWishlist(); showToast('Removed'); }
window.removeFromWishlist = removeFromWishlist;

function showToast(msg){ toast.textContent=msg; toast.classList.add('show'); setTimeout(()=>toast.classList.remove('show'),1600); }

async function api(path, params={}){
  const url = new URL(API_BASE + path);
  url.searchParams.set('api_key', API_KEY);
  url.searchParams.set('language','en-US');
  // Family mode always ON
  url.searchParams.set('include_adult','false');
  if(path.startsWith('/discover/movie') || path.startsWith('/movie/')){
    url.searchParams.set('certification_country','US');
    url.searchParams.set('certification.lte','PG-13');
  }
  for(const k in params) if(params[k] !== '' && params[k] != null) url.searchParams.set(k, params[k]);
  const res = await fetch(url);
  if(!res.ok) throw new Error('API error '+res.status);
  return res.json();
}

async function init(){
  bindEvents();
  setType('movie');
  await Promise.all([loadGenres(), loadHero()]);
  await fetchAndAppend(true);
  renderWishlist();
  if(API_KEY.includes('REPLACE_WITH')) showToast('Add your TMDB API key in src/app.js');
}

function bindEvents(){
  typeMovie.addEventListener('click', ()=>setType('movie'));
  typeTV.addEventListener('click', ()=>setType('tv'));
  document.querySelectorAll('.tab').forEach(t=> t.addEventListener('click', ()=>{ setTab(t.dataset.tab); }));
  searchInput.addEventListener('input', debounce(()=>{
    state.query = searchInput.value.trim();
    state.page = 1; state.mode = state.query ? 'search' : 'discover';
    clearGrid(); fetchAndAppend(true);
  },350));
  clearSearch.addEventListener('click', ()=>{ searchInput.value=''; state.query=''; state.mode='discover'; state.page=1; clearGrid(); fetchAndAppend(true); });
  yearInput.addEventListener('change', ()=>{ state.page=1; clearGrid(); fetchAndAppend(true); });
  sortSelect.addEventListener('change', ()=>{ state.page=1; clearGrid(); fetchAndAppend(true); });
  clearWishlist.addEventListener('click', ()=>{ saveWishlist([]); renderWishlist(); showToast('Wishlist cleared'); });

  document.addEventListener('click', (e)=>{
    const fav = e.target.closest('.fav-btn');
    if(fav){ const type=fav.dataset.type; const id=+fav.dataset.id; const title=fav.dataset.title; const poster=fav.dataset.poster; const vote=fav.dataset.vote; const item={type,id,title,poster_path:poster,vote_average:vote}; if(isWish(type,id)) removeFromWishlist(type,id); else addToWishlist(item); updateFavButtons(); }
    const card = e.target.closest('.card');
    if(card && !e.target.classList.contains('fav-btn')) openModal(card.dataset.type, +card.dataset.id);
  });
  modalClose.addEventListener('click', closeModal);
  modal.addEventListener('click', (e)=>{ if(e.target===modal) closeModal(); });

  const io = new IntersectionObserver(entries=>{
    entries.forEach(ent=>{ if(ent.isIntersecting && !state.loading && state.page < state.total_pages){ state.page++; fetchAndAppend(false); } });
  }, { rootMargin: '800px' });
  io.observe(sentinel);
}

function setType(type){
  state.contentType = type;
  typeMovie.classList.toggle('active', type==='movie');
  typeTV.classList.toggle('active', type==='tv');
  const tabNow = document.querySelector('.tab[data-tab="now"]');
  const tabUpcoming = document.querySelector('.tab[data-tab="upcoming"]');
  if(type==='movie'){ tabNow.textContent='Now Playing'; tabUpcoming.textContent='Upcoming'; }
  else { tabNow.textContent='On The Air'; tabUpcoming.textContent='Airing Today'; }
  document.querySelectorAll('.tab').forEach(t=> t.classList.remove('active'));
  document.querySelector('.tab[data-tab="'+state.tab+'"]').classList.add('active');
  state.page = 1; state.items = []; clearGrid(); loadGenres(); loadHero(); fetchAndAppend(true);
}

function setTab(tab){
  state.tab = tab;
  document.querySelectorAll('.tab').forEach(t=> t.classList.toggle('active', t.dataset.tab===tab));
  loadHero(); state.page = 1; clearGrid(); fetchAndAppend(true);
}

function clearGrid(){ grid.innerHTML=''; resultsMeta.textContent=''; state.items=[]; }

async function loadGenres(){
  try{
    const data = await api('/genre/' + state.contentType + '/list');
    genreSelect.innerHTML = '<option value="">Genre: Any</option>' + (data.genres||[]).map(g=>`<option value="${g.id}">${g.name}</option>`).join('');
    const drama = (data.genres||[]).find(g=>/drama/i.test(g.name));
    if(drama){ const opt = document.createElement('option'); opt.value=drama.id; opt.textContent='Drama (quick)'; genreSelect.prepend(opt); }
  }catch(err){ console.error(err); }
}

async function loadHero(){
  try{
    let path;
    if(state.contentType==='movie'){
      if(state.tab==='now') path = '/movie/now_playing';
      else if(state.tab==='upcoming') path = '/movie/upcoming';
      else path = '/movie/top_rated';
    } else {
      if(state.tab==='now') path = '/tv/on_the_air';
      else if(state.tab==='upcoming') path = '/tv/airing_today';
      else path = '/tv/top_rated';
    }
    const data = await api(path, { page:1, region:'US' });
    const items = (data.results||[]).filter(i=> !i.adult).slice(0,12);
    heroRow.innerHTML = items.map(i=>`
      <div class="hero-card" data-type="${state.contentType}" data-id="${i.id}">
        <img src="${i.poster_path ? IMG_W500 + i.poster_path : ''}" alt="poster">
        <div class="label">${(i.title || i.name || '').slice(0,28)}</div>
      </div>
    `).join('');
    heroRow.querySelectorAll('.hero-card').forEach(h=> h.onclick = ()=> openModal(h.dataset.type, +h.dataset.id));
  }catch(err){ console.error(err); }
}

async function fetchAndAppend(reset){
  state.loading = true;
  if(reset) { grid.innerHTML = Array.from({length:8}).map(()=>`<div class="card skeleton" style="height:340px;border-radius:12px;background:rgba(255,255,255,.04)"></div>`).join(''); }
  try{
    let data;
    if(state.mode==='search' && state.query){
      data = await api('/search/' + state.contentType, { query: state.query, page: state.page, include_adult:false });
    } else {
      const params = { page: state.page, sort_by: sortSelect.value };
      if(genreSelect.value) params.with_genres = genreSelect.value;
      if(yearInput.value){ if(state.contentType==='movie') params.primary_release_year = yearInput.value; else params.first_air_date_year = yearInput.value; }
      data = await api('/discover/' + state.contentType, params);
    }
    state.total_pages = Math.min(data.total_pages || 1, 500);
    const items = (data.results||[])
      .filter(i=> !i.adult)
      .map(i=>({ type: state.contentType, id:i.id, title: i.title||i.name, poster_path:i.poster_path, vote_average:i.vote_average, release_date:i.release_date||i.first_air_date }));
    if(reset) grid.innerHTML='';
    state.items = state.items.concat(items);
    renderCards(items);
    resultsMeta.textContent = ((data.total_results||state.items.length)||0).toLocaleString() + ' results';
  }catch(err){
    console.error(err);
    if(reset) grid.innerHTML = '<p>Error loading results. Check API key in src/app.js</p>';
  }finally{ state.loading = false; }
}

function renderCards(items){
  const html = items.map(i=>`
    <article class="card" data-id="${i.id}" data-type="${i.type}" tabindex="0">
      <button class="fav-btn ${isWish(i.type,i.id)?'active':''}" data-type="${i.type}" data-id="${i.id}" data-title="${escapeHtml(i.title)}" data-poster="${i.poster_path||''}" data-vote="${i.vote_average||0}">★</button>
      <img src="${i.poster_path? IMG_W200 + i.poster_path : ''}" alt="${escapeHtml(i.title)}">
      <div class="body">
        <div class="title">${escapeHtml(i.title)}</div>
        <div class="meta"><span>${(i.release_date||'—').slice(0,4)}</span><strong>⭐ ${i.vote_average||'—'}</strong></div>
      </div>
    </article>
  `).join('');
  grid.insertAdjacentHTML('beforeend', html);
  updateFavButtons();
}

function updateFavButtons(){ document.querySelectorAll('.fav-btn').forEach(b=>{ const t=b.dataset.type; const id=+b.dataset.id; b.classList.toggle('active', isWish(t,id)); }); }

async function openModal(type,id){
  try{
    modal.classList.remove('hidden'); modalBody.innerHTML = `<div style="height:280px" class="skeleton"></div>`;
    const data = await api(`/${type}/${id}`, { append_to_response: 'videos,credits,release_dates,content_ratings' });
    renderModal(type,data);
  }catch(err){ console.error(err); modalBody.innerHTML = '<p>Failed to load details.</p>'; }
}

function getRatingBadge(m, type){
  if(type==='movie'){ const rds = (m.release_dates && m.release_dates.results) ? m.release_dates.results : []; const us = rds.find(r=> r.iso_3166_1==='US'); const cert = (us && us.release_dates && us.release_dates[0] && us.release_dates[0].certification) || ''; return cert || 'NR'; }
  else { const cr = (m.content_ratings && m.content_ratings.results) ? m.content_ratings.results : []; const us = cr.find(r=> r.iso_3166_1==='US'); return (us && us.rating) || 'NR'; }
}

function isFamilySafeDetail(m, type){
  if(m.adult) return false;
  const badge = getRatingBadge(m, type);
  const okMovie = ['G','PG','PG-13','U','UA','A'].includes(badge);
  const okTV = ['TV-Y','TV-Y7','TV-G','TV-PG'].includes(badge) || badge==='NR';
  return (type==='movie') ? okMovie : okTV;
}

function renderModal(type,m){
  const title = m.title || m.name || '—';
  const year = (m.release_date||m.first_air_date||'').slice(0,4) || '—';
  const genres = (m.genres||[]).map(g=>`<span class="tag">${g.name}</span>`).join(' ');
  const cast = (m.credits?.cast||[]).slice(0,6).map(c=>c.name).join(', ');
  const trailer = (m.videos?.results||[]).find(v=> v.type==='Trailer' && v.site==='YouTube');
  const rating = getRatingBadge(m, type);
  const safe = isFamilySafeDetail(m, type);

  modalBody.innerHTML = `
    <div style="display:flex;gap:1rem;align-items:flex-start">
      <img src="${m.poster_path?IMG_W500+m.poster_path:''}" alt="" style="width:180px;border-radius:8px"/>
      <div>
        <h2>${escapeHtml(title)} <small>(${year})</small></h2>
        <div class="meta">⭐ ${m.vote_average||'—'} · ${m.runtime||m.episode_run_time?.[0]||'—'} min · Rated: <strong>${rating}</strong></div>
        <div style="margin:.6rem 0">${genres}</div>
        <p>${escapeHtml(m.overview||'No overview')}</p>
        <p><strong>Top Cast:</strong> ${escapeHtml(cast||'—')}</p>
        <div style="margin-top:.6rem">
          <button id="modalWish" class="btn">${ isWish(type,m.id)? "Remove Wishlist" : "Add to Wishlist" }</button>
          ${ trailer && safe ? `<button id="playTrailer" class="btn outline">Play Trailer</button>`: '' }
          ${ !safe ? `<span style="margin-left:.6rem;color:#ffadad">Hidden trailer due to family filter</span>` : ''}
        </div>
      </div>
    </div>
    ${ trailer && safe ? `<div id="trailerWrap" style="margin-top:1rem;display:none"><iframe id="trailFrame" width="100%" height="420" src="" frameborder="0" allowfullscreen></iframe></div>` : '' }
  `;
  document.getElementById('modalWish').addEventListener('click', ()=>{
    const item = { type, id:m.id, title: title, poster_path: m.poster_path, vote_average: m.vote_average };
    if(isWish(type,m.id)) removeFromWishlist(type,m.id); else addToWishlist(item);
    document.getElementById('modalWish').textContent = isWish(type,m.id)? 'Remove from Wishlist':'Add to Wishlist';
    updateFavButtons();
  });
  if(trailer && safe){
    document.getElementById('playTrailer').addEventListener('click', ()=>{
      document.getElementById('trailerWrap').style.display='block';
      document.getElementById('trailFrame').src = `https://www.youtube.com/embed/${trailer.key}?autoplay=1`;
    });
  }
}

function closeModal(){ modal.classList.add('hidden'); const f=document.getElementById('trailFrame'); if(f) f.setAttribute('src',''); }

function renderWishlist(){
  const list = getWishlist();
  if(!list.length){ wishlistList.innerHTML='No items yet.'; return; }
  wishlistList.innerHTML = list.map(i=>`
    <div class="wishlist-item">
      <img src="${i.poster_path?IMG_W200+i.poster_path:''}" alt="${escapeHtml(i.title)}">
      <div style="flex:1"><div style="font-weight:700">${escapeHtml(i.title)}</div><div style="color:#9fb0c8">⭐ ${i.vote_average||'—'}</div></div>
      <div><button class="btn small" onclick="removeFromWishlist('${i.type}',${i.id})">Remove</button></div>
    </div>
  `).join('');
}

function escapeHtml(s){ return String(s||'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function debounce(fn,ms=300){ let t; return (...a)=>{ clearTimeout(t); t=setTimeout(()=>fn(...a),ms); }; }

// start
init();
