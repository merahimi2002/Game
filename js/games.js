'use strict';
const $ = s => document.querySelector(s);
const main = $('main'), page = document.body.dataset.page;
const params = new URLSearchParams(location.search);
const statuses = ['Playing','Completed','Not Started','Dropped'];
const ratings = ['Excellent','Good','Average','Poor'];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const esc = v => String(v ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icon = name => `<i class="bi bi-${name}" aria-hidden="true"></i>`;
const palettes = [['#adf474','#55daca'],['#be9dff','#ff84bc'],['#64cbff','#797cff'],['#ffbe72','#ff7364']];
let db, user, library, games, theme, slideTimer, observer;
const path = p => typeof p==='string' && /^Image\/[\w./-]+$/.test(p) && !p.includes('..') ? p : '';
const image = (p,cls='poster',lazy=true) => path(p) ? `<img alt="" class="${cls}" src="${p}" ${lazy?'loading="lazy"':''}>` : '';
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
  games=new Map(data.games.map(g=>[g.id,g]));
  for(const g of data.games) check(typeof g.title==='string' && Array.isArray(g.genres) && Array.isArray(g.platforms) && g.platforms.every(p=>data.platforms.includes(p)),'Check game '+g.id);
  for(const s of data.series)check(s.order.length && s.order.every(id=>games.has(id)) && new Set(s.order).size===s.order.length,'Check series '+s.name);
  const seen=new Set();
  for(const r of data.library){
    const key=r.userId+':'+r.gameId;
    check(!seen.has(key) && games.has(r.gameId) && data.users.some(u=>u.id===r.userId) &&
      statuses.includes(r.status) && (!r.rating || ratings.includes(r.rating)) &&
      data.platforms.includes(r.platform) && (!r.finishedAt || /^\d{4}-\d\d-\d\d$/.test(r.finishedAt) && !isNaN(Date.parse(r.finishedAt)) && new Date(r.finishedAt).toISOString().startsWith(r.finishedAt)), 'Check library entry '+key);
    seen.add(key);
  }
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
    <a href="stats.html" class="${page==='stats'?'active':''}">${icon('bar-chart-line-fill')} Stats</a>
    <div class="tools">
    <button id="mode" aria-label="Switch theme">${icon(theme.mode==='dark'?'sun':'moon-stars')}</button>
    <details><summary aria-label="Color settings">${icon('palette')}</summary>
    <section class="menu"><strong>Theme colors</strong><div class="swatches">${palettes.map(([a,b],i)=>`<button data-palette="${i}" aria-label="Palette ${i+1}" style="background:linear-gradient(120deg,${a},${b})"></button>`).join('')}</div>
    ${theme.colors.map((c,i)=>`<label>${i?'Secondary':'Primary'} <input type="color" value="${c}"></label>`).join('')}
    <button class="reset" data-palette="0">${icon('arrow-counterclockwise')} Reset colors</button></section></details>
    <details><summary>${avatar(user)} <span>${esc(user.name)}</span> ${icon('chevron-down')}</summary>
    <section class="menu"><strong>Profiles</strong>${db.users.map(u=>`<button data-user="${u.id}">${avatar(u)} ${esc(u.name)} ${user===u?icon('check2'):''}</button>`).join('')}</section></details></div></nav>`;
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
function series(g){
  const s=db.series.find(s=>s.order.includes(g.id));
  if(!s)return '';
  const n=s.order.filter(id=>library.get(id)?.status==='Completed').length;
  if(page==='index')return `<section class="series" id="series-${g.id}" inert>
    <div class="series-head">${esc(s.name)} <span>${n}/${s.order.length}</span></div>
    <progress aria-label="Series completed" value="${n}" max="${s.order.length}"></progress>
    ${s.order.map(id=>`<a href="${link(games.get(id))}">${esc(games.get(id).title)} ${badge(library.get(id))}</a>`).join('')}
    </section>`;
  return `<details class="series" ${page==='game'?'open':''}>
    <summary>Show Series ${icon('chevron-down')}<span>${n} / ${s.order.length}</span></summary>
    <strong>${esc(s.name)}</strong>
    ${s.order.map(id=>`<a href="${link(games.get(id))}">${esc(games.get(id).title)} ${badge(library.get(id))}</a>`).join('')}
    </details><progress aria-label="Series completed" value="${n}" max="${s.order.length}"></progress>`;
}
const starCounts={Excellent:5,Good:4,Average:3,Poor:1};
function cardStars(rating){
  if(!rating)return '';
  const filled=starCounts[rating];
  const label=`${rating} · ${filled} out of 5`;
  return `<span class="card-stars" role="img" aria-label="${label}" title="${label}">${icon('star-fill').repeat(filled)}${icon('star').repeat(5-filled)}</span>`;
}
function card(g){
  const r=library.get(g.id), panel=series(g);
  return `<article class="tile reveal">
    <a class="art" href="${link(g)}" aria-label="${esc(g.title)}"><span>${esc(g.title)}</span>${image(g.cover)}
    <div class="labels"><small data-platform="${esc(r?.platform||g.platforms[0])}">${esc(r?.platform||g.platforms[0])}</small>${badge(r)}</div></a>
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
  document.getElementById(button.getAttribute('aria-controls')).inert=!open;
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
function watch(){
  observer?.disconnect();
  if(reduced.matches)return;
  observer=new IntersectionObserver(entries=>entries.forEach(e=>{
    if(e.isIntersecting){e.target.classList.remove('waiting');observer.unobserve(e.target)}
  }),{rootMargin:'60px'});
  document.querySelectorAll('.reveal').forEach(el=>{
    if(el.getBoundingClientRect().top>innerHeight){el.classList.add('waiting');observer.observe(el)}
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
  Status:['collection','play-circle','check2-circle','hourglass-split','stop-circle'],
  Rating:['stars','trophy','hand-thumbs-up','dash-circle','hand-thumbs-down']
};
function optionIcon(name,value,index){
  if(name==='Platform'){
    const platforms=new Map([['','grid'],['PS4','playstation'],['PS5','joystick'],['PC','pc-display']]);
    return platforms.get(value)||'controller';
  }
  return filterIcons[name][index];
}
function select(name,values){
  const symbol={Status:'activity',Platform:'controller',Rating:'star'}[name];
  return `<div class="picker">
    <button type="button" data-icon="${symbol}" id="${name}" aria-label="${name}" aria-expanded="false" aria-haspopup="listbox" aria-controls="${name}-list">
      ${icon(symbol)}<span>${name}</span>${icon('chevron-down')}
    </button>
    <div role="listbox" id="${name}-list" aria-label="${name}" hidden>
      ${['',...values].map((v,i)=>`<button role="option" tabindex="-1" aria-selected="${i===0}" value="${esc(v)}">
        ${icon(optionIcon(name,v,i))}${esc(v||'All '+({Status:'statuses',Platform:'platforms',Rating:'ratings'})[name])}${icon('check2')}
      </button>`).join('')}
    </div></div>`;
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
  const options=[...list.children];
  function choose(option){
    trigger.value=option.value;
    trigger.firstElementChild.className=option.value?option.firstElementChild.className:'bi bi-'+trigger.dataset.icon;
    trigger.querySelector('span').textContent=option.value||trigger.id;
    trigger.setAttribute('aria-label',trigger.id+(option.value?': '+option.value:''));
    options.forEach(el=>el.setAttribute('aria-selected',String(el===option)));
    closePicker(picker,true);
    filter();
  }
  function open(){
    list.hidden=false;
    trigger.setAttribute('aria-expanded','true');
    list.querySelector('[aria-selected=true]').focus({preventScroll:true});
  }
  trigger.onclick=()=>list.hidden?open():closePicker(picker);
  options.forEach(el=>el.onclick=()=>choose(el));
  picker.onfocusout=e=>{if(!picker.contains(e.relatedTarget))closePicker(picker)};
  picker.onkeydown=e=>{
    if(e.key==='Escape'){closePicker(picker,true);return}
    const i=options.indexOf(e.target);
    const next={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:options.length-1}[e.key];
    if(next===undefined)return;
    e.preventDefault();
    if(list.hidden)open();
    else options[(next+options.length)%options.length].focus();
  };
}
function home(){
  main.innerHTML=`<section class="hero" aria-label="Featured games"></section>
    <section id="collection"><div class="bar"><h2>All games <small id="count"></small></h2><div class="filters">
    <label class="search">${icon('search')}<input type="search" aria-label="Search games" placeholder="Search games…"></label>
    ${select('Status',statuses)}${select('Platform',db.platforms)}${select('Rating',ratings)}</div></div>
    <div id="results"></div></section>`;
  banner();
  function filter(){
    const query=$('input[type=search]').value.trim().toLowerCase();
    const list=db.games.filter(g=>{
      const r=library.get(g.id);
      return [g.title,g.developer,...g.genres].join(' ').toLowerCase().includes(query)
        && (!$('#Status').value||r?.status===$('#Status').value)
        && (!$('#Platform').value||(r?[r.platform]:g.platforms).includes($('#Platform').value))
        && (!$('#Rating').value||r?.rating===$('#Rating').value);
    });
    $('#count').textContent=list.length;
    if(!list.length){
      $('#results').innerHTML=`<div class="no-results"><span>${icon('search')}</span>
        <h3 role="status">No games found</h3>
        <p>${query?'No matches for “'+esc($('input[type=search]').value.trim())+'”. ':''}Try another title or clear your filters.</p>
        <button class="cta">${icon('arrow-counterclockwise')} Clear search & filters</button></div>`;
      $('.no-results button').onclick=()=>{
        document.querySelectorAll('.picker').forEach(el=>{
          const trigger=el.firstElementChild;
          trigger.value='';
          trigger.firstElementChild.className='bi bi-'+trigger.dataset.icon;
          trigger.setAttribute('aria-label',trigger.id);
          trigger.querySelector('span').textContent=trigger.id;
          el.querySelectorAll('[role=option]').forEach(opt=>opt.setAttribute('aria-selected',String(!opt.value)));
        });
        const input=$('input[type=search]');
        input.value='';input.focus();filter();
      };
      return;
    }
    if(query){
      $('#results').innerHTML=`<div class="tiles">${list.map(card).join('')}</div>`;
      watch();
      return;
    }
    $('#results').innerHTML=[...statuses,undefined].map(status=>{
      const group=list.filter(g=>library.get(g.id)?.status===status);
      return group.length?`${library.size?`<h3 class="section-name"><i class="dot s${statuses.indexOf(status)}"></i>${status||'Unassigned'} <small>${group.length}</small></h3>`:''}<div class="tiles">${group.map(card).join('')}</div>`:'';
    }).join('');
    watch();
  }
  document.querySelectorAll('.picker').forEach(el=>bindPicker(el,filter));
  $('.bar').oninput=filter;
  filter();
}
function details(){
  const g=games.get(params.get('id'));
  if(!g){main.innerHTML='<h1>Game not found</h1><a href="index.html">Back to Home</a>';return}
  document.title=g.title+' · Games';
  const r=library.get(g.id);
  main.innerHTML=`<a class="back" href="index.html#collection">${icon('arrow-left')} All games</a>
    <article class="hero detail">${image(g.background,'scene',false)}
    <div class="copy"><div class="eyebrow">${esc(g.developer)} · ${esc(g.year)}</div>
    <h1>${esc(g.title)}</h1><p>${esc(g.genres.join(' · '))}</p></div></article>
    <section class="about"><div class="art">${esc(g.title)}${image(g.cover,'poster',false)}</div>
    <div><h2>Overview</h2><p>${esc(g.description)}</p>
    <dl>${Object.entries({Platforms:g.platforms.join(' / '),Profile:user.name,Status:r?.status||'Unassigned','Played on':r?.platform,Rating:r?.rating,Finished:r?.finishedAt}).filter(([,v])=>v).map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${series(g)}</div></section>`;
}
function stats(){
  const rows=[...library.values()];
  const counts=values=>values.reduce((m,v)=>m.set(v,(m.get(v)||0)+1),new Map());
  const getStatus=s=>rows.filter(r=>r.status===s).length;
  const groups=statuses.map(getStatus);
  function chart(title,map,keys=[...map.keys()]){
    const max=Math.max(1,...map.values());
    return `<article class="panel reveal"><h3>${title}</h3>${keys.map(k=>{
      const n=map.get(k)||0;
      return `<div class="line"><span>${esc(k)}</span><meter min="0" max="${max}" value="${n}"></meter><b>${n}</b></div>`;
    }).join('')||'<p>No data yet</p>'}</article>`;
  }
  const years=counts(rows.filter(r=>r.status==='Completed'&&r.finishedAt).map(r=>r.finishedAt.slice(0,4)));
  const genres=counts(rows.flatMap(r=>games.get(r.gameId).genres));
  const percent=Math.round(100*groups[1]/(rows.length||1));
  main.innerHTML=`<div class="eyebrow">${esc(user.name)} / Dashboard</div><h1>Gaming stats</h1>
  <section class="numbers">${['Total games',...statuses].map((s,i)=>`<article class="panel">${icon(['collection','play-circle','check-circle','clock','pause-circle'][i])} ${s}<strong>${i?groups[i-1]:rows.length}</strong></article>`).join('')}</section>
  ${rows.length?'':'<p class="empty">No games assigned to this profile yet. Stats appear when you add entries to the library in db/games.json.</p>'}
  <section class="charts"><article class="panel"><h3>Completion rate</h3><div class="ring" style="--pct:${percent}%"><strong>${percent}%</strong></div></article>
  ${chart('Platforms',counts(rows.map(r=>r.platform)),db.platforms)}
  ${chart('Genres',genres,[...genres.keys()].sort((a,b)=>genres.get(b)-genres.get(a)))}
  ${chart('Ratings',counts(rows.map(r=>r.rating).filter(Boolean)),ratings)}
  ${chart('Completed by year',years,[...years.keys()].sort())}</section>`;
  watch();
}
function render(id){
  slideTimer?.cancel();
  user=db.users.find(u=>u.id===id)||db.users[0];
  save('user',user.id);
  if(page==='game'){
    params.set('user',user.id);history.replaceState(null,'','?'+params);
  }
  library=new Map(db.library.filter(r=>r.userId===user.id).map(r=>[r.gameId,r]));
  try{theme=JSON.parse(read(user.id))}catch{theme=null}
  if(!Array.isArray(theme?.colors) || theme.colors.length!==2 || !theme.colors.every(c=>/^#[a-f0-9]{6}$/i.test(c)))theme={mode:'dark',colors:[...palettes[0]]};
  applyTheme();header();
  document.title=page==='stats'?'Stats · Games':'Games';
  ({index:home,game:details,stats})[page]();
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
fetch('db/games.json',{cache:'no-cache'}).then(res=>{
  if(!res.ok)throw Error('Could not load db/games.json');
  return res.json();
}).then(data=>{
  validate(data);db=data;render(params.get('user')||read('user'));
  if(initialHash==='#collection' && page==='index'){
    history.replaceState(history.state,'',location.pathname+location.search+initialHash);
    requestAnimationFrame(()=>scrollToSection(initialHash));
  }
}).catch(err=>{
  main.innerHTML=`<h1>Library unavailable</h1><p>${location.protocol==='file:'?'Launch Games.cmd to start the local server.':esc(err.message)}</p><a href="">Retry</a>`;
});
