'use strict';
const $ = s => document.querySelector(s);
const main = $('main'), page = document.body.dataset.page;
const params = new URLSearchParams(location.search);
const statuses = ['Playing','Completed','Not Started','Dropped','Download'];
const ratings = ['Excellent','Good','Average','Fair','Poor'];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const esc = v => String(v ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icon = name => `<i class="bi bi-${name}" aria-hidden="true"></i>`;
const palettes = [['#adf474','#55daca'],['#be9dff','#ff84bc'],['#64cbff','#797cff'],['#ffbe72','#ff7364']];
let db, user, library, games, theme, slideTimer, observer;
const path = p => typeof p==='string' && /^Image\/[\w./-]+$/.test(p) && !p.includes('..') ? p : '';
const image = (p,cls='poster',lazy=true) => path(p) ? `<img alt="" class="${cls}" ${lazy&&page==='index'?'data-src':'src'}="${p}" ${lazy?'loading="lazy"':''}>` : '';
document.addEventListener('error',e=>{
  if(e.target.tagName==='IMG') e.target.remove();
},true);
function read(key){try{return localStorage.getItem('games:'+key)}catch{return null}}
function save(key,value){try{localStorage.setItem('games:'+key,value)}catch{}}
function validate(data){
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  for(const field of ['users','games','library','series','platforms'])
    check(Array.isArray(data[field]),'Missing list: '+field);
  for(const rows of [data.games,data.users]){
    const ids=new Set();
    for(const row of rows){
      check(typeof row.id==='string' && /^[\w-]+$/.test(row.id) && !ids.has(row.id),'Invalid or duplicate ID: '+row.id);
      ids.add(row.id);
    }
  }
  check(data.users.length && data.users.every(u=>u.name),'Check the profiles.');
  const games=new Map(data.games.map(g=>[g.id,g]));
  for(const g of data.games) check(typeof g.title==='string' && Array.isArray(g.genres) && Array.isArray(g.platforms) && g.platforms.every(p=>data.platforms.includes(p)),'Check game '+g.id);
  for(const s of data.series)check(s.order.length && s.order.every(id=>games.has(id)) && new Set(s.order).size===s.order.length,'Check series '+s.name);
  const seen=new Set();
  for(const r of data.library){
    const key=r.userId+':'+r.gameId;
    check(!seen.has(key) && games.has(r.gameId) && data.users.some(u=>u.id===r.userId) &&
      statuses.includes(r.status) && (!r.rating || ratings.includes(r.rating)) &&
      data.platforms.includes(r.platform) && Array.isArray(platformsFor(r)) &&
      platformsFor(r)[0]===r.platform && platformsFor(r).every(p=>data.platforms.includes(p)) &&
      new Set(platformsFor(r)).size===platformsFor(r).length && (!r.finishedAt || (typeof r.finishedAt==='string' && /^[1-9]\d{3}$/.test(r.finishedAt)) || /^\d{4}-\d\d-\d\d$/.test(r.finishedAt) && !isNaN(Date.parse(r.finishedAt)) && new Date(r.finishedAt).toISOString().startsWith(r.finishedAt)), 'Check library entry '+key);
    seen.add(key);
  }
  return games;
}
function applyTheme(){
  const root=document.documentElement;
  root.dataset.theme=theme.mode;
  theme.colors.forEach((c,i)=>root.style.setProperty(i?'--second':'--first',c));
  const [r,g,b]=theme.colors[0].slice(1).match(/../g).map(x=>parseInt(x,16));
  root.style.setProperty('--ink',r*.299+g*.587+b*.114>149?'#091014':'white');
  save(user.id,JSON.stringify(theme));
}
const avatar=u=>`<span class="avatar">${esc(u.name[0].toUpperCase())}${image(u.avatar,'',false)}</span>`;
function header(){
  $('header').innerHTML=`<nav class="wrap" aria-label="Main">
    <a class="brand" href="index.html">${icon('controller')} Games</a>
    <a href="index.html" class="${page==='index'?'active':''}">${icon('grid-fill')} Home</a>
    <a href="discover.html" aria-label="Discover" class="${page==='discover'?'active':''}">${icon('compass-fill')} Discover</a>
    <a href="stats.html" class="${page==='stats'?'active':''}">${icon('bar-chart-line-fill')} Stats</a>
    <div class="tools">
    <button id="mode" aria-label="Switch theme">${icon(theme.mode==='dark'?'sun':'moon-stars')}</button>
    <details><summary aria-label="Color settings">${icon('palette')}</summary>
    <section class="menu"><strong>Theme colors</strong><div class="swatches">${palettes.map(([a,b],i)=>`<button data-palette="${i}" aria-label="Palette ${i+1}" style="background:linear-gradient(120deg,${a},${b})"></button>`).join('')}</div>
    ${theme.colors.map((c,i)=>`<label>${i?'Secondary':'Primary'} <input type="color" value="${c}"></label>`).join('')}
    <button class="reset" data-palette="0">${icon('arrow-counterclockwise')} Reset colors</button></section></details>
    <details><summary class="profile-summary" aria-label="Profiles: ${esc(user.name)}">
      ${avatar(user)} <span class="profile-name">${esc(user.name)}</span>
      <small class="draft-badge" title="Local preview · Not published" hidden>Draft</small> ${icon('chevron-down')}</summary>
    <section class="menu"><strong>Profiles</strong>${db.users.map(u=>`<button data-user="${u.id}">${avatar(u)} ${esc(u.name)} ${user===u?icon('check2'):''}</button>`).join('')}
    <a class="profile-admin" href="admin.html" ${page==='admin'?'aria-current="page"':''}>${icon('gear-wide-connected')} Admin ${icon('chevron-right')}</a>
    </section></details></div></nav>`;
  updateDraftBadge();
  $('#mode').onclick=()=>{theme.mode=theme.mode==='dark'?'light':'dark';applyTheme();header();$('#mode').focus()};
  document.querySelectorAll('[data-user]').forEach(b=>b.onclick=()=>render(b.dataset.user));
  document.querySelectorAll('[data-palette]').forEach(b=>b.onclick=()=>{
    theme.colors=[...palettes[b.dataset.palette]];applyTheme();
    document.querySelectorAll('input[type=color]').forEach((el,i)=>el.value=theme.colors[i]);
  });
  document.querySelectorAll('input[type=color]').forEach((el,i)=>el.oninput=()=>{theme.colors[i]=el.value;applyTheme()});
}
function closeMenus(target){
  document.querySelectorAll('header details[open]').forEach(el=>{if(!el.contains(target))el.open=false});
}
document.addEventListener('click',e=>closeMenus(e.target));
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenus(null)});
const link = g=>'game.html?id='+g.id+'&user='+user.id;
const badge = r=>r?`<span class="badge-status s${statuses.indexOf(r.status)}">${r.status}</span>`:'';
// A remaster can retain its original place in a series while showing its own release year.
function compareSeriesEntries(a,b){
  return (a.seriesYear??a.year)-(b.seriesYear??b.year);
}
function series(g){
  const s=db.series.find(s=>s.order.includes(g.id));
  if(!s)return '';
  const releases=[...s.order.map(id=>games.get(id)),...(s.releases??[])].sort(compareSeriesEntries);

  const timeline=`<ol class="release-list">${releases.map(item=>{
    const label=`<time>${esc(item.year)}</time><span>${esc(item.title)}</span>`;
    const current=item.id===g.id;
    return `<li ${current?'aria-current="true"':''}>${item.id
      ?`<a href="${link(item)}">${label}${icon(current?'geo-alt-fill':'arrow-up-right')}</a>`
      :`<div>${label}</div>`}</li>`;
  }).join('')}</ol>`;
  const n=s.order.filter(id=>library.get(id)?.status==='Completed').length;
  if(page==='index')return `<section class="series" id="series-${g.id}" inert>
    <div class="series-head">${esc(s.name)} <span>${releases.length}</span></div>
    <div class="release-label">${n}/${s.order.length} completed in library</div>
    <progress aria-label="Library games completed" value="${n}" max="${s.order.length}"></progress>
    ${timeline}
    </section>`;
  const others=s.order.filter(id=>id!==g.id);

  return `<section class="related reveal" aria-labelledby="related-title">
    <div class="related-head">
      <h2 id="related-title">Series · <span>${esc(s.name)}</span></h2>
      <div class="series-progress"><progress aria-label="Series completed" value="${n}" max="${s.order.length}"></progress> ${n} / ${s.order.length} completed in library</div>
    </div>
    <div class="glass release-guide">
      <div class="release-heading"><strong>Selected releases</strong><span>${icon('geo-alt-fill')} Current game</span></div>
      ${timeline}
    </div>
    ${others.length?' <h3 class="library-heading">Also in your library</h3>':''}
    <div class="related-grid">${others.map(id=>{
      const game=games.get(id),record=library.get(id);
      return `<a class="glass related-card" href="${link(game)}">
        <div class="art">${icon('controller')}${image(game.cover,'poster',false)}</div>
        <div class="related-copy"><div class="part">${esc(game.year)} · ${esc(game.genres[0])}</div>
          <h3>${esc(game.title)}</h3><div class="related-meta">${badge(record)}${cardStars(record?.rating)}</div>
        </div>${icon('arrow-up-right')}</a>`;
    }).join('')}</div>
  </section>`;
}
const starCounts={Excellent:5,Good:4,Average:3,Fair:2,Poor:1};
function cardStars(rating){
  if(!rating)return '';
  const filled=starCounts[rating];
  const label=`${rating} · ${filled} out of 5`;
  return `<span class="card-stars" role="img" aria-label="${label}" title="${label}">${icon('star-fill').repeat(filled)}${icon('star').repeat(5-filled)}</span>`;
}
function card(g){
  const r=library.get(g.id);
  const panel=g.seriesName?.trim()?`<section class="series" id="series-${g.id}" data-game="${g.id}" inert></section>`:'';
  return `<article class="tile reveal">
    <a class="art" href="${link(g)}" aria-label="${esc(g.title)}"><span>${esc(g.title)}</span>${image(g.cover)}
    <div class="labels"><small data-platform="${esc(r?.platform||g.platforms[0])}">${esc(r?platformsFor(r).join(' · '):g.platforms[0])}</small>${badge(r)}</div></a>
    <div class="info"><div class="caption">
    <h3><a href="${link(g)}">${esc(g.title)}</a></h3>
    ${panel?`<button class="series-toggle" aria-expanded="false" aria-controls="series-${g.id}" aria-label="Toggle series for ${esc(g.title)}" title="Show series">${icon('layers-fill')}</button>`:''}
    <div class="meta">${esc(g.genres[0])} · ${esc(g.year)} ${cardStars(r?.rating)}</div>
    </div>${panel}</div></article>`;
}
function toggleSeries(button,open){
  button.setAttribute('aria-expanded',String(open));
  button.title=open?'Hide series':'Show series';
  button.innerHTML=icon(open?'x-lg':'layers-fill');
  let section=document.getElementById(button.getAttribute('aria-controls'));
  if(open&&section.dataset.game){
    const id=section.id;
    section.outerHTML=series(games.get(section.dataset.game));
    section=document.getElementById(id);
  }
  section.inert=!open;
  const panel=section.querySelector('.release-list');
  if(open){
    const current=panel.querySelector('[aria-current]');
    if(current)panel.scrollTop=current.getBoundingClientRect().top-panel.getBoundingClientRect().top+panel.scrollTop-panel.clientHeight/2;
  }
}
document.addEventListener('click',e=>{
  const button=e.target.closest('.series-toggle');
  document.querySelectorAll('.series-toggle[aria-expanded=true]').forEach(other=>{
    if(!other.closest('.tile').contains(e.target))toggleSeries(other,false);
  });
  if(button)toggleSeries(button,button.getAttribute('aria-expanded')!=='true');
});
document.addEventListener('keydown',e=>{
  const button=$('.series-toggle[aria-expanded=true]');
  if(e.key==='Escape' && button){toggleSeries(button,false);button.focus()}
});
let coverObserver,collectionObserver;
function watch(){
  observer?.disconnect();
  coverObserver?.disconnect();
  if(page==='index'){
    coverObserver=new IntersectionObserver(entries=>{
      for(const {isIntersecting,target} of entries){
        if(!isIntersecting||!target.isConnected||!target.dataset.src)continue;
        target.src=target.dataset.src;
        delete target.dataset.src;
        coverObserver.unobserve(target);
      }
    },{rootMargin:'360px 0px'});
    document.querySelectorAll('img[data-src]').forEach(img=>coverObserver.observe(img));
  }
  if(reduced.matches)return;
  observer=new IntersectionObserver(entries=>entries.forEach(e=>{
    if(e.isIntersecting){e.target.classList.remove('waiting');observer.unobserve(e.target)}
  }),{rootMargin:'60px'});
  document.querySelectorAll('.reveal').forEach(el=>{
    if(el.getBoundingClientRect().top>innerHeight){el.classList.add('waiting');observer.observe(el)}
    else el.classList.remove('waiting');
  });
}
function banner(){
  slideTimer?.cancel();
  const current=db.games.filter(g=>library.get(g.id)?.status==='Playing');
  const multi=current.length>1;
  let i=0, paused=reduced.matches;
  const hero=$('.hero');
  hero.onmouseenter=hero.onmouseleave=hero.onfocusin=hero.onfocusout=null;
  hero.innerHTML=`<div id="slide"></div>${multi?`<div class="controls">
  <button aria-label="Previous slide">${icon('chevron-left')}</button><button id="pause"><svg aria-hidden="true" viewBox="0 0 44 44"><circle cx="22" cy="22" r="20" pathLength="100"/></svg><span></span></button>
  <button aria-label="Next slide">${icon('chevron-right')}</button></div>`:''}`;
  function show(step=0){
    i=(i+step+current.length)%(current.length||1);
    const g=current[i];
    const slide=$('#slide'), previous=slide.querySelector('.scene');
    slide.style.setProperty('--enter',step<0?'-22px':'22px');
    slide.innerHTML=`${image(g?g.background:games.get('gow')?.background,'scene',false)}
      ${g&&!path(g.background)?image(g.cover,'hero-cover',false):''}<div class="copy"><div class="eyebrow"><b></b>${g?'Now playing':'Personal archive'} · ${esc(user.name)}</div>
      <h1>${g?esc(g.title):'Game Library'}</h1>
      <p>${g?esc(g.genres.join('  ·  '))+'  /  '+esc(g.year):db.games.length+' games &nbsp; · &nbsp; '+db.series.length+' series &nbsp; · &nbsp; '+db.platforms.length+' platforms'}</p>
      <a class="cta" href="${g?link(g):'#collection'}">${g?'View details':'Browse games'} ${icon(g?'arrow-up-right':'arrow-down')}</a></div>`;
    if(previous && !reduced.matches){
      previous.className='scene outgoing';
      slide.prepend(previous);
      setTimeout(()=>previous.remove(),450);
    }
  }
  show();
  if(!multi){document.onvisibilitychange=null;return}
  const buttons=hero.querySelectorAll('button');
  // One clock drives both the progress ring and the slide change.
  const clock=slideTimer=$('#pause circle').animate(
    [{strokeDashoffset:'100'},{strokeDashoffset:'0'}],{duration:6500,fill:'both'});
  let hovering=hero.matches(':hover'), focused=false;
  function schedule(){
    const hold=paused || document.hidden || hovering || focused;
    if(hold)clock.pause();else clock.play();
    const glyph=paused?'play-fill':'pause-fill';
    if(!buttons[1].querySelector('.bi-'+glyph))buttons[1].querySelector('span').innerHTML=icon(glyph);
    buttons[1].ariaLabel=paused?'Play slideshow':'Pause slideshow';
  }
  function advance(step){show(step);clock.currentTime=0;schedule()}
  clock.onfinish=()=>advance(1);
  buttons[0].onclick=()=>advance(-1);
  buttons[2].onclick=()=>advance(1);
  buttons[1].onclick=()=>{
    paused=!paused;
    if(!paused){hovering=false;focused=false}
    schedule();
  };
  hero.onmouseenter=()=>{hovering=true;schedule()};
  hero.onmouseleave=()=>{hovering=false;schedule()};
  hero.onfocusin=e=>{focused=e.target.matches(':focus-visible');schedule()};
  hero.onfocusout=()=>{focused=false;schedule()};
  document.onvisibilitychange=schedule;
  schedule();
}
const filterIcons={
  Status:['collection','play-circle','check2-circle','hourglass-split','stop-circle','download','person-dash'],
  Rating:['stars','trophy','hand-thumbs-up','dash-circle','emoji-frown','hand-thumbs-down']
};
const genreIcons=new Map([
  ['', 'grid'],['Action','lightning-charge'],['Adventure','compass'],['RPG','book'],
  ['Western','sunrise'],['Horror','moon-stars'],['Racing','speedometer2'],
  ['Arcade','joystick'],['Stealth','eye-slash'],['Shooter','crosshair'],
  ['Open World','globe'],['Fighting','trophy'],['Survival','heart-pulse'],
  ['Platformer','layers'],['Hack and Slash','hammer'],['Co-op','people'],
  ['Action RPG','shield-shaded'],['Dark Fantasy','moon'],['Mecha','robot'],
  ['Strategy','diagram-3'],['Simulation','sliders'],['Puzzle','puzzle']
]);
function optionIcon(name,value,index){
  if(name==='Genre')return genreIcons.get(value)||'tag';
  if(name==='Platform'){
    const platforms=new Map([['','grid'],['PS4','playstation'],['PS5','console-ps5'],['PC','pc-display']]);
    return platforms.get(value)||'controller';
  }
  return filterIcons[name][index];
}
function select(name,values,initial=''){
  const symbol={Status:'activity',Platform:'controller',Rating:'star',Genre:'tags'}[name];
  const choices=initial?values:['',...values];
  const all={Status:'All statuses',Platform:'All platforms',Rating:'All ratings',Genre:'All genres'};
  const optionSymbol=v=>optionIcon(name,v,values.indexOf(v)+1);
  return `<div class="picker">
    <button type="button" data-icon="${symbol}" id="${name}" value="${esc(initial)}" aria-label="${name}${initial?': '+esc(initial):''}" aria-expanded="false" aria-haspopup="listbox" aria-controls="${name}-list">
      ${icon(initial?optionSymbol(initial):symbol)}<span>${esc(initial||name)}</span>${icon('chevron-down')}
    </button>
    <div role="listbox" id="${name}-list" aria-label="${name}" hidden>
      ${choices.map(v=>`<button type="button" role="option" tabindex="-1" aria-selected="${v===initial}" value="${esc(v)}">
        ${icon(optionSymbol(v))}${esc(v||all[name])}${icon('check2')}
      </button>`).join('')}
    </div></div>`;
}
function seriesPicker(id){
  return `<div class="picker series-picker">
    <button type="button" id="${id}" data-icon="layers" aria-expanded="false" aria-haspopup="listbox" aria-controls="${id}-list">
      ${icon('layers')}<span>Series</span>${icon('chevron-down')}
    </button>
    <div class="series-menu" hidden>
      <div class="series-search">${icon('search')}<input type="text" autocomplete="off" placeholder="Search series…" aria-label="Search series" aria-controls="${id}-list"></div>
      ${page==='index'&&id==='Series'?`<button type="button" id="group-series" aria-pressed="false">
        ${icon('sort-down')} Group by series ${icon('check2')}
      </button>`:''}
      <div role="listbox" id="${id}-list" aria-label="Series"></div>
      <small hidden>No matching series</small>
    </div>
  </div>`;
}
function syncSeriesPicker(id,groups,value='',onChange){
  const trigger=$('#'+id),picker=trigger.parentElement;
  const names=[...new Set(groups.map(s=>s.name))].sort((a,b)=>a.localeCompare(b));
  const editing=id==='FormSeries';
  const choices=editing?[['','No series','dash-circle'],['__create__','Create new series…','plus-circle']]
    :[['','All series','collection'],['-','No series','dash-circle']];
  for(const name of names)choices.push([editing?name:'s:'+name,name,'layers']);
  const signature=JSON.stringify(names);
  if(!editing&&picker.dataset.names===signature)return;
  picker.dataset.names=signature;
  const active=choices.find(([v])=>v===value)??choices[0];
  trigger.value=active[0];
  trigger.querySelector('span').textContent=!editing&&!active[0]?'Series':active[1];
  trigger.firstElementChild.className='bi bi-'+(!editing&&!active[0]?'layers':active[2]);
  trigger.setAttribute('aria-label','Series: '+active[1]);
  picker.querySelector('[role=listbox]').innerHTML=choices.map(([v,label,symbol])=>`<button type="button" role="option" tabindex="-1" aria-selected="${v===active[0]}" value="${esc(v)}" data-label="${esc(label)}">${icon(symbol)}<span>${esc(label)}</span>${icon('check2')}</button>`).join('');
  closePicker(picker);
  bindPicker(picker,onChange);
}
function matchesSeries(game,selection){
  if(!selection)return true;
  const name=game.seriesName?.trim()||'';
  return selection==='-'?!name:name.toLowerCase()===selection.slice(2).toLowerCase();
}
function closePicker(picker,focus=false){
  const trigger=picker.firstElementChild;
  trigger.setAttribute('aria-expanded','false');
  picker.lastElementChild.hidden=true;
  if(focus)trigger.focus({preventScroll:true});
}
document.addEventListener('click',event=>{
  document.querySelectorAll('.picker').forEach(el=>{if(!el.contains(event.target))closePicker(el)});
});
function bindPicker(picker,filter){
  const [trigger,list]=picker.children;
  const options=[...list.querySelectorAll('[role=option]')];
  const search=list.querySelector('input');
  function narrow(){
    const term=search.value.trim().toLowerCase();
    for(const opt of options)opt.hidden=!!term&&!opt.dataset.label.toLowerCase().includes(term);
    const create=options.find(opt=>opt.value==='__create__');
    if(create&&!options.some(opt=>!opt.hidden))create.hidden=false;
    list.querySelector('small').hidden=options.some(opt=>!opt.hidden);
  }
  if(search)search.oninput=e=>{e.stopPropagation();narrow()};
  function choose(option){
    trigger.value=option.value;
    const label=option.dataset.label??option.value;
    const showValue=option.value||trigger.id==='FormSeries';
    trigger.firstElementChild.className=showValue?option.firstElementChild.className:'bi bi-'+trigger.dataset.icon;
    trigger.querySelector('span').textContent=showValue?label:trigger.id;
    trigger.setAttribute('aria-label',list.getAttribute('aria-label')+(showValue?': '+label:''));
    options.forEach(el=>el.setAttribute('aria-selected',String(el===option)));
    closePicker(picker,true);
    filter(search?.value.trim());
  }
  function open(){
    list.hidden=false;
    if(trigger.dataset.field){
      const rect=trigger.getBoundingClientRect();
      list.classList.toggle('above',innerHeight-rect.bottom<list.offsetHeight+62 && rect.top>innerHeight-rect.bottom);
    }
    trigger.setAttribute('aria-expanded','true');
    if(search){
      search.value='';
      narrow();
      list.querySelector('[role=listbox]').scrollTop=0;
      search.focus({preventScroll:true});
    }else list.querySelector('[aria-selected=true]').focus({preventScroll:true});
  }
  trigger.onclick=()=>list.hidden?open():closePicker(picker);
  options.forEach(el=>el.onclick=()=>choose(el));
  picker.onfocusout=e=>{if(!picker.contains(e.relatedTarget))closePicker(picker)};
  picker.onkeydown=e=>{
    if(e.key==='Escape'&&!list.hidden){e.preventDefault();e.stopPropagation();closePicker(picker,true);return}
    const visible=options.filter(opt=>!opt.hidden);
    if(e.target===search){
      if(e.key==='Enter'){e.preventDefault();if(visible.length)choose(visible[0]);return}
      if(!['ArrowDown','ArrowUp'].includes(e.key))return;
    }
    const i=visible.indexOf(e.target);
    const next={ArrowDown:i+1,ArrowUp:i<0?visible.length-1:i-1,Home:0,End:visible.length-1}[e.key];
    if(next===undefined)return;
    e.preventDefault();
    if(list.hidden)open();
    else if(visible.length)visible[(next+visible.length)%visible.length].focus();
  };
}
function resetFilters(){
  document.querySelectorAll('.filters .picker').forEach(el=>{
    const trigger=el.firstElementChild;
    trigger.value='';
    trigger.firstElementChild.className='bi bi-'+trigger.dataset.icon;
    trigger.setAttribute('aria-label',trigger.id);
    trigger.querySelector('span').textContent=trigger.id;
    el.querySelectorAll('[role=option]').forEach(opt=>opt.setAttribute('aria-selected',String(!opt.value)));
  });
  $('input[type=search]').value='';
}
function libraryFilters(statusOptions){
  return `<div class="filters">
    <label class="search">${icon('search')}<input type="search" aria-label="Search games" placeholder="Search games…"></label>
    ${select('Status',statusOptions)}${select('Platform',db.platforms)}${select('Rating',ratings)}${seriesPicker('Series')}
  </div>`;
}
// Keep the first catalog position of each series within a status.
function adjacentSeries(items){
  const blocks=new Map();
  for(const game of items){
    const key=game.seriesName?.trim().toLowerCase()||game;
    if(!blocks.has(key))blocks.set(key,[]);
    blocks.get(key).push(game);
  }
  return [...blocks.values()].flatMap(block=>block.sort(compareSeriesEntries));
}
function home(){
  main.innerHTML=`<section class="hero" aria-label="Featured games"></section>
    <section id="collection"><div class="bar"><h2>All games <small id="count"></small></h2>${libraryFilters(statuses)}</div>
    <div id="results"></div></section>`;
  banner();
  const results=$('#results'),groupToggle=$('#group-series');
  const storageKey='collection:'+user.id;
  const closed=new Set();
  try{
    const saved=JSON.parse(read(storageKey));
    if(Array.isArray(saved?.closed))saved.closed.forEach(key=>closed.add(key));
    groupToggle.setAttribute('aria-pressed',String(saved?.grouped===true));
  }catch{}
  const grouped=()=>groupToggle.getAttribute('aria-pressed')==='true';
  const remember=()=>save(storageKey,JSON.stringify({closed:[...closed],grouped:grouped()}));
  const batches=new Map();
  const capacity=()=>{
    const columns=Number(getComputedStyle(results).getPropertyValue('--columns'));
    return columns*(columns===2?3:2);
  };
  let limit=capacity();
  collectionObserver?.disconnect();
  collectionObserver=new ResizeObserver(()=>{
    const next=capacity();
    if(limit!==next){limit=next;filter()}
  });
  collectionObserver.observe(results);

  function showGroups(groups,filtered){
    results.replaceChildren();
    for(const {key,name,items,marker} of groups){
      if(!items.length)continue;
      const section=document.createElement('section');
      section.className='game-group';
      const id='games-'+results.childElementCount;
      const title=`${marker}<span>${esc(name)}</span><small>${items.length}</small>`;
      section.innerHTML=`<h3 class="section-name">${filtered?title:`<button type="button" aria-controls="${id}">${title}${icon('chevron-up')}</button>`}</h3>
        <div class="tiles" id="${id}"></div><div class="group-actions"></div>`;
      const heading=section.querySelector('button'),grid=section.querySelector('.tiles'),actions=section.lastElementChild;
      function draw(animate=false){
        const collapsed=!filtered&&closed.has(key);
        heading?.setAttribute('aria-expanded',String(!collapsed));
        grid.hidden=collapsed;
        const count=filtered?items.length:collapsed?0:Math.min(items.length,limit*(batches.get(key)||1));
        while(grid.childElementCount>count)grid.lastElementChild.remove();
        const start=grid.childElementCount;
        grid.insertAdjacentHTML('beforeend',items.slice(start,count).map(card).join(''));
        if(animate&&!reduced.matches){
          for(const tile of [...grid.children].slice(start)){
            tile.animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'translateY(0)'}],{duration:400,easing:'ease-out'});
          }
        }
        const remaining=items.length-count;
        actions.innerHTML=filtered||collapsed?'':`
          ${remaining?`<button data-more aria-controls="${id}">Show more (${remaining}) ${icon('chevron-down')}</button>`:''}
          ${count>limit?`<button data-less aria-controls="${id}">Show less ${icon('chevron-up')}</button>`:''}`.trim();
      }
      if(heading)heading.onclick=()=>{
        if(closed.has(key))closed.delete(key);
        else {closed.add(key);batches.delete(key)}
        remember();draw(true);watch();
      };
      actions.onclick=e=>{
        const button=e.target.closest('button');
        if(!button)return;
        const more=button.hasAttribute('data-more');
        if(more)batches.set(key,(batches.get(key)||1)+1);
        else batches.delete(key);
        const start=grid.childElementCount;
        draw(more);
        watch();
        if(more)grid.children[start]?.querySelector('a')?.focus({preventScroll:true});
        else{
          heading.focus({preventScroll:true});
          heading.scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'});
        }
      };
      draw();
      results.append(section);
    }
    watch();
  }
  function filter(){
    const query=$('input[type=search]').value.trim().toLowerCase();
    syncSeriesPicker('Series',db.series,$('#Series').value,filter);
    const selectedSeries=$('#Series').value;
    const list=db.games.filter(g=>{
      const r=library.get(g.id);
      return matchesSeries(g,selectedSeries)&&[g.title,g.developer,...g.genres].join(' ').toLowerCase().includes(query)
        && (!$('#Status').value||r?.status===$('#Status').value)
        && (!$('#Platform').value||(r?platformsFor(r):g.platforms).includes($('#Platform').value))
        && (!$('#Rating').value||r?.rating===$('#Rating').value);
    });
    $('#count').textContent=list.length;
    if(!list.length){
      $('#results').innerHTML=`<div class="no-results"><span>${icon('search')}</span>
        <h3 role="status">No games found</h3>
        <p>${query?'No matches for “'+esc($('input[type=search]').value.trim())+'”. ':''}Try another title or clear your filters.</p>
        <button class="cta">${icon('arrow-counterclockwise')} Clear search & filters</button></div>`;
      $('.no-results button').onclick=()=>{
        resetFilters();
        $('input[type=search]').focus();filter();
      };
      return;
    }
    const filtered=!!(query||selectedSeries||$('#Status').value||$('#Platform').value||$('#Rating').value);
    if(grouped()||selectedSeries){
      const byId=new Map(list.map(g=>[g.id,g]));
      const groups=[...db.series].sort((a,b)=>a.name.localeCompare(b.name)).map(s=>({
        key:'series:'+s.name.toLowerCase(),name:s.name,marker:icon('layers'),
        items:s.order.map(id=>byId.get(id)).filter(Boolean)
      }));
      groups.push({key:'standalone',name:'No series',marker:icon('layers'),
        items:list.filter(g=>!g.seriesName?.trim()).sort((a,b)=>a.title.localeCompare(b.title))});
      showGroups(groups,filtered);
    }else if(query){
      results.innerHTML=`<div class="tiles">${list.map(card).join('')}</div>`;
      watch();
    }else{
      showGroups([...statuses,undefined].map((status,i)=>({
        key:'status:'+status,name:status||'Unassigned',marker:`<i class="dot s${i}"></i>`,
        items:adjacentSeries(list.filter(g=>library.get(g.id)?.status===status))
      })),filtered);
    }
  }
  $('#group-series').onclick=e=>{
    const button=e.currentTarget;
    button.setAttribute('aria-pressed',String(button.getAttribute('aria-pressed')!=='true'));
    remember();
    closePicker(button.closest('.picker'),true);
    filter();
  };
  document.querySelectorAll('.filters .picker:not(.series-picker)').forEach(el=>bindPicker(el,filter));
  $('.bar').oninput=filter;
  filter();
}
function gameCrumbs(title){
  return `<nav class="crumbs game-crumbs" aria-label="Breadcrumb">
    <a href="index.html">${icon('house-door')} Home</a>${icon('chevron-right')}
    <a href="index.html#collection">Library</a>${icon('chevron-right')}
    <span aria-current="page">${esc(title)}</span>
  </nav>`;
}
function details(){
  const g=games.get(params.get('id'));
  if(!g){main.innerHTML=gameCrumbs('Game not found')+'<h1>Game not found</h1><a href="index.html#collection">Back to library</a>';return}
  document.title=g.title+' · Games';
  const r=library.get(g.id);
  const fact=(symbol,label,value)=>`<div><dt>${icon(symbol)} ${label}</dt><dd>${value||'—'}</dd></div>`;
  main.innerHTML=`${gameCrumbs(g.title)}
    <article class="hero detail">
      ${image(g.background,'scene',false)}
      <div class="detail-heading">
        <div class="art">${icon('controller')}${image(g.cover,'poster',false)}</div>
        <div class="game-heading">
          <div class="eyebrow">${esc(g.developer)}${g.year?' · '+esc(g.year):''}</div>
          <h1>${esc(g.title)}</h1>
          <div class="genre-tags">${g.genres.map(v=>`<span>${esc(v)}</span>`).join('')}</div>
        </div>
      </div>
    </article>
    <section class="about">
      <article class="glass overview">
        <h2>${icon('journal-text')} Overview</h2>
        <p>${esc(g.description)||'No description available.'}</p>
        <dl>
          ${fact('code-square','Developer',esc(g.developer))}
          ${fact('calendar3','Release year',esc(g.year))}
          ${fact('controller','Platforms',g.platforms.map(v=>`<span class="platform-tag">${esc(v)}</span>`).join(' '))}
        </dl>
      </article>
      <article class="glass record">
        <div class="record-title">${avatar(user)}<h2>${esc(user.name)}’s library</h2></div>
        <dl>
          ${fact('activity','Status',badge(r)||'Unassigned')}
          ${fact('star','Rating',cardStars(r?.rating)||'Not rated')}
          ${fact('controller','Platform',esc(platformsFor(r).join(' · ')))}
          ${r?.finishedAt?fact('calendar-check','Finished',`<time datetime="${esc(r.finishedAt)}">${esc(r.finishedAt)}</time>`):''}
        </dl>
      </article>
    </section>
    ${series(g)}`;
  watch();
}
function completionTrend(years,cumulative){
  const keys=[...years.keys()].sort();
  if(!keys.length)return '<p class="chart-empty">No completion dates yet.</p>';
  let total=0;
  const points=keys.map(year=>{
    const n=years.get(year);
    total+=n;
    return {year,value:cumulative?total:n};
  });
  const peak=Math.max(...points.map(p=>p.value));
  const step=Math.max(1,Math.ceil(peak/4)), ceiling=step*Math.min(4,Math.ceil(peak/step));
  const y=n=>166-132*n/ceiling;
  const x=i=>points.length===1?310:52+i*520/(points.length-1);
  const line=points.map(({value},i)=>x(i)+','+y(value)).join(' ');
  return `<div class="plot"><svg style="min-width:${Math.max(280,keys.length*48)}px" viewBox="0 0 610 206" role="img" aria-label="${cumulative?'Cumulative':'Annual'} completions: ${points.map(p=>p.year+' — '+p.value).join(', ')}">
    <defs>
      <linearGradient id="area" x2="0" y2="1"><stop stop-color="var(--second)" stop-opacity=".38"/><stop offset="1" stop-color="var(--second)" stop-opacity=".02"/></linearGradient>
      <linearGradient id="line" gradientUnits="userSpaceOnUse" x1="50" x2="570"><stop stop-color="var(--first)"/><stop offset="1" stop-color="var(--second)"/></linearGradient>
    </defs>
    ${Array.from({length:ceiling/step+1},(_,i)=>`<path d="M34 ${y(i*step)}H596" stroke="var(--line)" stroke-dasharray="4 5"/><text x="13" y="${y(i*step)+5}">${i*step}</text>`).join('')}
    <polygon points="${x(0)},166 ${line} ${x(keys.length-1)},166" fill="url(#area)"/>
    <polyline points="${line}" stroke="url(#line)" stroke-width="3.5" stroke-linejoin="round" fill="none"/>
    ${points.map(({year,value},i)=>`<g><circle cx="${x(i)}" cy="${y(value)}" r="5" stroke="var(--second)" stroke-width="3" fill="var(--surface)"/>
      <text class="point" x="${x(i)}" y="${y(value)-14}">${value}</text><text x="${x(i)}" y="196">${year}</text></g>`).join('')}
  </svg></div>`;
}
function stats(){
  const rows=[...library.values()];
  const counts=values=>values.reduce((m,v)=>m.set(v,(m.get(v)||0)+1),new Map());
  const groups=statuses.map(status=>rows.filter(r=>r.status===status).length);
  const years=counts(rows.filter(r=>r.status==='Completed'&&r.finishedAt).map(r=>r.finishedAt.slice(0,4)));
  const genres=counts(rows.flatMap(r=>games.get(r.gameId).genres));
  const selections=rows.flatMap(platformsFor),platforms=counts(selections);
  const rated=rows.filter(r=>r.rating);
  const scores=counts(rated.map(r=>r.rating));
  const share=n=>100*n/(rows.length||1);
  const percent=Math.round(share(groups[1]));
  const hue=i=>`var(--chart-${i%5})`;
  let offset=0;
  const arcs=groups.map((n,i)=>{
    const start=offset;
    offset+=share(n);
    return n?`<circle cx="60" cy="60" r="51" pathLength="100" stroke="${hue(i)}" stroke-dasharray="${share(n)} 100" stroke-dashoffset="-${start}"/>`:'';
  }).join('');
  const legend=(keys,values)=>keys.map((key,i)=>`<div class="legend-item"><i style="background:${hue(i)}"></i>${esc(key)}<b>${values[i]}</b></div>`).join('');
  main.innerHTML=`<nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">${icon('house-door')} Home</a>${icon('chevron-right')}<span aria-current="page">Stats</span></nav>
    <div class="stats-title"><h1>Gaming stats</h1><span>${avatar(user)} ${esc(user.name)}</span></div>
    <section class="numbers" aria-label="Library totals">${['Total games',...statuses].map((s,i)=>`<article class="panel">
      ${icon(['collection','play-circle','check-circle','clock','pause-circle','download'][i])}<span>${s}</span><strong>${i?groups[i-1]:rows.length}</strong></article>`).join('')}</section>
    ${rows.length?'':'<p class="empty">No games assigned to this profile yet.</p>'}
    <section class="charts" aria-label="Charts">
      <div class="chart-column">
        <article class="panel reveal trend"><div class="chart-head"><h2>Completed games</h2>
          <div class="period"><button aria-pressed="true">Cumulative</button><button aria-pressed="false">Yearly</button></div></div>
          <div id="timeline" aria-live="polite">${completionTrend(years,true)}</div>
        </article>
        <article class="panel reveal"><div class="chart-head"><h2>Genres</h2><small>${genres.size} genres</small></div>
          <div class="genre-list">${[...genres].sort((a,b)=>b[1]-a[1]).map(([key,n])=>`<div>
          <div class="chart-row">${esc(key)}<b>${n}</b></div><div class="track"><i style="width:${share(n)}%"></i></div></div>`).join('')||'<p>No genres yet.</p>'}</div>
        </article>
      </div>
      <div class="chart-column">
        <article class="panel reveal"><h2>Game status</h2><div class="distribution">
          <div class="donut"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="51" stroke="var(--line)"/>${arcs}</svg>
          <div><strong>${percent}%</strong> Completed</div></div>
          <div class="legend">${legend(statuses,groups)}</div></div>
        </article>
        ${tasteRadar()}
        <article class="panel reveal"><h2>Platforms</h2><div class="segments" aria-hidden="true">${db.platforms.map((p,i)=>`<i style="width:${100*(platforms.get(p)||0)/(selections.length||1)}%;background:${hue(i)}"></i>`).join('')}</div>
          <div class="platform-key">${legend(db.platforms,db.platforms.map(p=>platforms.get(p)||0))}</div>
        </article>
        <article class="panel reveal"><div class="chart-head"><h2>Ratings</h2><small>${rated.length} rated</small></div>
          <div class="score-list">${ratings.map(key=>`<div>${cardStars(key)}<div class="track"><i style="width:${100*(scores.get(key)||0)/(rated.length||1)}%"></i></div><b>${scores.get(key)||0}</b></div>`).join('')}</div>
        </article>
      </div>
    </section>`;
  const buttons=main.querySelectorAll('.period button');
  buttons.forEach((button,i)=>button.onclick=()=>{
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    $('#timeline').innerHTML=completionTrend(years,i===0);
  });
  watch();
}
const profileData=new Map();
function exportData(id,source){
  const file={userId:id,library:source.library.map(({userId,...entry})=>entry)};
  const originals=new Map(sharedCatalog.games.map(g=>[g.id,g]));
  const edits=source.games.filter(g=>originals.has(g.id))
    .map(g=>gameChanges(g,originals.get(g.id))).filter(edit=>Object.keys(edit).length>1);
  if(edits.length)file.editedGames=edits;
  if(source.customGames.length)file.customGames=source.customGames;
  if(source.hiddenGames.length)file.hiddenGames=source.hiddenGames;
  return file;
}
// Shared per-profile drafts, scoped to this installation.
const editorPath=new URL('admin.html',location.href).pathname;
const draftKey=id=>'games:editor:'+editorPath+':'+id;
const draftTTL=24*60*60*1000;
let activeDraft=null, expiryTimer;
const platformsFor=row=>row?.platforms??(row?[row.platform]:[]);
const retired=new Set(['destiny','playroom','rev2','city']);
let sharedCatalog;
const editableFields=['title','developer','year','description','genres','platforms','seriesName'];
function gameChanges(game,original){
  const changes={id:game.id};
  for(const field of editableFields){
    if(JSON.stringify(game[field])!==JSON.stringify(original[field]))changes[field]=game[field];
  }
  return changes;
}
function visibleSeries(entries){
  const groups=new Map(sharedCatalog.series.map(s=>[s.name.toLowerCase(),{...s,order:[]}]));
  for(const game of [...entries].sort(compareSeriesEntries)){
    const name=game.seriesName?.trim();
    if(!name)continue;
    const key=name.toLowerCase();
    if(!groups.has(key))groups.set(key,{name,order:[]});
    groups.get(key).order.push(game.id);
  }
  return [...groups.values()].filter(s=>s.order.length);
}
function profileDraft(id,file){
  const original=sharedCatalog;
  if(!original||file?.userId!==id||!Array.isArray(file.library)||!Array.isArray(file.customGames??[]))
    throw Error('Choose a profile JSON with a valid userId and library.');
  const customGames=file.customGames??[];
  const edits=file.editedGames??[];
  if(!Array.isArray(edits))throw Error('Expected a list of edited games.');
  const overrides=new Map();
  for(const edit of edits){
    if(retired.has(edit?.id))continue;
    const base=original.games.find(g=>g.id===edit?.id);
    if(!base||overrides.has(edit.id))throw Error('Unknown or repeated edited game.');
    const game={...base};
    for(const key of editableFields)if(Object.hasOwn(edit,key))game[key]=edit[key];
    overrides.set(game.id,game);
  }
  for(const g of [...customGames,...overrides.values()]){
    if(!g || typeof g.title!=='string'||!g.title.trim()||!Array.isArray(g.genres)||
       !g.genres.every(v=>typeof v==='string')||!Array.isArray(g.platforms)||
       [g.cover,g.background].some(v=>v!=null && v!=='' && !path(v))||
       [g.developer,g.description].some(v=>v!=null && typeof v!=='string')||
       (g.seriesName!==undefined&&(typeof g.seriesName!=='string'||g.seriesName.length>80))||
       (g.year!=null && !Number.isInteger(g.year)))throw Error('Check the game details and local image paths.');
  }
  const rows=file.library.map((row,index)=>{
    if(!row||typeof row.gameId!=='string'||(row.userId!==undefined&&row.userId!==id)||
       (row.finishedAt!=null && typeof row.finishedAt!=='string')||
       (row.rating!=null && !ratings.includes(row.rating)))throw Error('Check library row '+(index+1)+'.');
    return {...row,userId:id};
  });
  if(!Array.isArray(file.hiddenGames??[]))throw Error('Expected a list of deleted games.');
  const hiddenGames=(file.hiddenGames??[]).filter(id=>!retired.has(id));
  if(hiddenGames.some(key=>!original.games.some(g=>g.id===key))||
     customGames.some(g=>hiddenGames.includes(g.id)||retired.has(g.id)))throw Error('Check deleted game IDs.');
  const data={...original,customGames,hiddenGames,
    games:[...customGames,...original.games.filter(g=>!hiddenGames.includes(g.id)).map(g=>overrides.get(g.id)??g)],
    library:rows.filter(row=>!retired.has(row.gameId))};
  data.series=visibleSeries(data.games);
  validate(data);
  return data;
}
function readDraft(id){
  try{
    const key=draftKey(id);
    const raw=localStorage.getItem(key);
    if(!raw)return null;
    const saved=JSON.parse(raw);
    if(!Number.isFinite(saved.expires)||saved.expires<=Date.now()){
      localStorage.removeItem(key);
      return null;
    }
    const data=profileDraft(id,saved.file);
    // Keep edits and explicit removals when the published profile gains games.
    if(saved.base){
      const previous=JSON.parse(saved.base);
      const known=new Set([...previous.library,...data.library].map(row=>row.gameId));
      for(const row of profileData.get(id).library){
        if(!known.has(row.gameId)&&!data.hiddenGames.includes(row.gameId)&&!previous.hiddenGames?.includes(row.gameId)){
          data.library.push({...row});
        }
      }
    }
    return {raw,data,expires:saved.expires,base:saved.base};
  }catch{return {invalid:true}}
}
function updateDraftBadge(){
  const badge=$('.draft-badge');
  if(!badge)return;
  badge.hidden=!activeDraft?.data;
  badge.parentElement.setAttribute('aria-label','Profiles: '+user.name+(badge.hidden?'':', Draft'));
}
function setDraft(saved){
  activeDraft=saved;
  clearTimeout(expiryTimer);
  if(saved?.data)expiryTimer=setTimeout(refreshPreview,Math.max(0,Math.min(draftTTL,saved.expires-Date.now())));
  updateDraftBadge();
}
function applyProfile(saved){
  setDraft(saved);
  // Keep the original rows for the editor's per-row Undo and profile Reset.
  db=page==='admin'?profileData.get(user.id):saved?.data??profileData.get(user.id);
  games=validate(db);
  library=new Map(db.library.map(r=>[r.gameId,r]));
}
function refreshPreview(){
  if(!user)return;
  const saved=readDraft(user.id);
  if(saved?.raw===activeDraft?.raw && saved?.invalid===activeDraft?.invalid){
    setDraft(saved);
    return;
  }
  applyProfile(saved);
  if(page==='index'){
    banner();
    $('input[type=search]').dispatchEvent(new Event('input',{bubbles:true}));
  }else if(page==='game'){
    document.title='Games';
    details();
  }else if(page==='stats'){
    const yearly=$('.period button:last-child')?.getAttribute('aria-pressed')==='true';
    stats();
    if(yearly)$('.period button:last-child').click();
  }else if(page==='discover')discover();
  else renderEditor();
}
window.addEventListener('storage',e=>{
  if(user && (e.key===null||e.key===draftKey(user.id)))refreshPreview();
});
window.addEventListener('pageshow',e=>{if(e.persisted)refreshPreview()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshPreview()});
function render(id){
  slideTimer?.cancel();
  user=db.users.find(u=>u.id===id)||db.users.find(u=>u.id==='gust')||db.users[0];
  applyProfile(readDraft(user.id));
  save('user',user.id);
  if(page==='game'||page==='admin'||params.has('user')){
    params.set('user',user.id);history.replaceState(null,'','?'+params+location.hash);
  }
  try{theme=JSON.parse(read(user.id))}catch{theme=null}
  if(!Array.isArray(theme?.colors) || theme.colors.length!==2 || !theme.colors.every(c=>/^#[a-f0-9]{6}$/i.test(c)))theme={mode:'dark',colors:[...palettes[0]]};
  applyTheme();header();
  document.title=page==='stats'?'Stats · Games':'Games';
  if(page==='admin')renderEditor();
  else ({index:home,game:details,stats,discover:()=>discover()})[page]();
  if(!reduced.matches && initialHash!=='#collection')main.animate([{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'translateY(0)'}],{duration:400,easing:'ease-out'});
}
// Resolve in-page links after the JSON-backed sections exist.
const initialHash=location.hash;
if(initialHash==='#collection' && page==='index'){
  history.replaceState(history.state,'',location.pathname+location.search);
}
function scrollToSection(hash){
  const top=!hash || hash==='#top';
  const target=top?$('header .brand'):document.getElementById(hash.slice(1));
  if(!target)return false;
  const behavior=reduced.matches?'instant':'smooth';
  if(top)window.scrollTo({top:0,behavior});
  else target.scrollIntoView({block:'start',behavior});
  if(!target.matches('a,button,input,[tabindex]'))target.tabIndex=-1;
  target.focus({preventScroll:true});
  return true;
}
document.addEventListener('click',event=>{
  const anchor=event.target.closest('a[href]');
  if(!anchor || !anchor.getAttribute('href') || event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey ||
     event.shiftKey || event.altKey || anchor.target || anchor.hasAttribute('download'))return;
  const dest=new URL(anchor.href);
  const normalize=path=>path.replace(/index\.html$/,'');
  if(dest.origin!==location.origin || normalize(dest.pathname)!==normalize(location.pathname))return;
  if(dest.search!==location.search && !['index','stats'].includes(page))return;
  if(!scrollToSection(dest.hash))return;
  event.preventDefault();
  const hash=dest.hash==='#top'?'':dest.hash;
  if(location.hash!==hash)history.replaceState(history.state,'',location.pathname+location.search+hash);
});
window.addEventListener('scroll',()=>{
  if(!reduced.matches)main.style.setProperty('--shift',Math.min(42,scrollY*.12)+'px');
},{passive:true});
reduced.onchange=()=>{if(page==='index')banner();watch()};
async function readJSON(file){
  const response=await fetch(file,{cache:'no-cache'});
  if(!response.ok)throw Error('Could not load '+file);
  return response.json();
}
async function loadLibrary(){
  if(page==='discover')recommendations=await readJSON('db/recommendations.json');
  const catalog=await readJSON('db/games.json');
  validate({...catalog,library:[]});
  for(const game of catalog.games)game.seriesName=catalog.series.find(s=>s.order.includes(game.id))?.name??'';
  sharedCatalog=catalog;
  await Promise.all(catalog.users.map(async ({id})=>{
    const file='db/users/'+id+'.json';
    const profile=await readJSON(file);
    if(profile.userId!==id || !Array.isArray(profile.library))throw Error('Check '+file);
    profileData.set(id,profileDraft(id,profile));
  }));
  return catalog;
}
loadLibrary().then(data=>{
  db=data;
  const requested=params.get('user');
  render(data.users.some(u=>u.id===requested)?requested:read('user'));
  if(initialHash==='#collection' && page==='index'){
    history.replaceState(history.state,'',location.pathname+location.search+initialHash);
    requestAnimationFrame(()=>scrollToSection(initialHash));
  }
}).catch(err=>{
  main.innerHTML=`<h1>Library unavailable</h1><p>${location.protocol==='file:'?'Launch Games.cmd to start the local server.':esc(err.message)}</p><a href="">Retry</a>`;
});

