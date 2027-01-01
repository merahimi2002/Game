'use strict';

let recommendations=[];
const archiveTags={
  gow:'Mythology,Story,Combos',ragnarok:'Mythology,Story,Combos',sparta:'Mythology,Exploration',
  elden:'Fantasy,Bosses,Challenging,Open World',rdr:'Historical,Open World,Story',
  spider:'Superhero,Open World,Story',miles:'Superhero,Open World,Story',spider2:'Superhero,Open World,Story',
  re4:'Survival,Story',re4classic:'Survival,Story',re2:'Zombies,Puzzles',re3:'Zombies,Survival',
  re5:'Co-op,Survival',re6:'Co-op,Survival',re7:'Survival,Puzzles',
  arkham:'Superhero,Open World,Combos',asylum:'Superhero,Exploration,Combos',knight:'Superhero,Open World,Combos',
  gta:'Crime,Vehicles,Open World',blackops:'Military,Story',crash:'Cars,Local Co-op',
  last:'Post-apocalyptic,Stealth,Story',last2:'Post-apocalyptic,Stealth,Story',uncharted:'Exploration,Puzzles,Story',
  dmc3:'Demons,Combos,Swordplay',dmc4:'Demons,Combos,Swordplay',dmc5:'Demons,Combos,Swordplay',
  takes2:'Teamwork,Split Screen,Story,Puzzles',astro:'Exploration,Gadgets,Precision',
  mk:'Combos,Competitive',mk1:'Combos,Competitive',injustice:'Superhero,Combos',injustice2:'Superhero,Combos',
  witcher3:'Open World,Fantasy,Choices',demons:'Challenging,Bosses',bloodborne:'Challenging,Bosses',
  ds1:'Challenging,Bosses',ds2:'Challenging,Bosses',ds3:'Challenging,Bosses',
  sekiro:'Challenging,Swordplay,Bosses',ac6:'Mecha,Challenging,Sci-Fi',
  origins:'Historical,Open World,Archery',odyssey:'Historical,Open World,Choices',
  valhalla:'Historical,Open World,Mythology',mirage:'Historical,Parkour',shadows:'Historical,Swordplay,Open World'
};
const normalizedTitle=t=>t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
function traits(game){
  const tags=Array.isArray(game.tags)?game.tags.filter(v=>typeof v==='string'):(archiveTags[game.id]?.split(',')||[]);
  return [...new Set([...game.genres,...tags])];
}
function preferenceHistory(){
  const weights={Excellent:5,Good:3,Average:1,Fair:-2,Poor:-4};
  return [...library.values()].map(row=>{
    const game=games.get(row.gameId);
    return {game,features:traits(game),weight:(Object.hasOwn(weights,row.rating)?weights[row.rating]:0)-(row.status==='Dropped'?2:0)};
  }).filter(entry=>entry.weight);
}
function recommend(game,history){
  const features=traits(game);
  let positive=0,negative=0,best=0,reason='';
  for(const item of history){
    const common=features.filter(v=>item.features.includes(v));
    const sameSeries=game.seriesName&&game.seriesName===item.game.seriesName;
    const sameStudio=game.developer&&game.developer===item.game.developer;
    const overlap=common.length/Math.sqrt(Math.max(1,features.length*item.features.length));
    // Favor several shared traits over isolated, broadly used tags.
    const signal=item.weight*(overlap**2+(sameSeries ? .65 : 0)+(sameStudio ? .2 : 0));
    if(signal>0)positive+=signal;
    else negative-=signal;
    if(signal>best){
      best=signal;
      const why=sameSeries?'Same series':sameStudio?'Same studio':common.slice(0,2).join(' + ');
      reason=why+' · '+item.game.title;
    }
  }
  // Bounded affinity, not a probability. No numeric claims without evidence.
  const score=Math.round(100*(positive+2)/(positive+negative+4));
  return {game,score,match:positive+negative>0?score:null,reason:reason||(negative?'Less like your favorites':'Explore a new style')};
}
function tasteRadar(){
  const history=preferenceHistory();
  const axes={
    Action:['Action','Hack and Slash','Fighting','Combos'],
    Adventure:['Adventure','Exploration','Open World'],
    Story:['Story','Choices','Mystery'],
    Strategy:['Strategy','Puzzle','Puzzles','Stealth','Turn Based'],
    Challenge:['Challenging','Bosses','Survival','Horror'],
    'Co-op':['Co-op','Teamwork','Local Co-op','Split Screen']
  };
  const values=Object.values(axes).map(tags=>{
    const signals=history.filter(h=>h.features.some(t=>tags.includes(t)));
    return signals.length?Math.max(0,Math.round(100*signals.reduce((sum,h)=>sum+h.weight,0)/(5*signals.length))):null;
  });
  const xy=(i,r)=>[180+r*Math.sin(i*Math.PI/3),150-r*Math.cos(i*Math.PI/3)];
  const polygon=nums=>nums.map((v,i)=>xy(i,v).join(',')).join(' ');
  const labels=Object.keys(axes);
  return `<article class="panel reveal taste"><div class="chart-head"><h2>Gaming taste</h2><small>0 – 100</small></div>
    <svg viewBox="0 0 360 308" role="img" aria-label="${labels.map((key,i)=>key+' '+(values[i]??'unknown')).join(', ')}">
      <defs><linearGradient id="taste-fill" x2="1" y2="1"><stop stop-color="var(--first)"/><stop offset="1" stop-color="var(--second)"/></linearGradient></defs>
      ${[25,50,75,100].map(n=>`<polygon points="${polygon(values.map(()=>n))}" stroke="var(--line)" fill="none"/>`).join('')}
      ${labels.map((key,i)=>{
        const [x,y]=xy(i,100),[tx,ty]=xy(i,133);
        return `<path d="M180 150 L${x} ${y}" stroke="var(--line)"/><text x="${tx}" y="${ty}" text-anchor="middle">${key}<tspan x="${tx}" dy="15">${values[i]??'—'}</tspan></text>`;
      }).join('')}
      <polygon points="${polygon(values)}" fill="url(#taste-fill)" fill-opacity=".27" stroke="var(--second)" stroke-width="2"/>
      ${values.map((n,i)=>n==null?'':`<circle cx="${xy(i,n)[0]}" cy="${xy(i,n)[1]}" r="4" fill="var(--first)"/>`).join('')}
    </svg><small>${history.length?'Based on ratings and dropped games. A dash means no history.':'Rate games to build your taste profile.'}</small></article>`;
}

function addRecommendation(game,status,platforms){
  const id=user.id,current=readDraft(id);
  if(current?.invalid)throw Error('Your saved draft needs attention. Check it in Admin first.');
  const original=profileData.get(id);
  const source=current?.data??original;
  if(source.games.some(g=>g.id===game.id||normalizedTitle(g.title)===normalizedTitle(game.title)))
    throw Error('This game is already in your library.');
  if(!statuses.includes(status)||!platforms.length||platforms.some(v=>!game.platforms.includes(v)))
    throw Error('Choose a status and at least one platform.');
  const file=structuredClone(exportData(id,source));
  const entry={gameId:game.id,platform:platforms[0],rating:null,finishedAt:null,status};
  if(platforms.length>1)entry.platforms=platforms;
  file.library.push(entry);
  file.customGames=[game,...(file.customGames||[])];
  profileDraft(id,file);
  const saved={base:JSON.stringify(exportData(id,original)),file,expires:Date.now()+draftTTL};
  try{localStorage.setItem(draftKey(id),JSON.stringify(saved))}
  catch{throw Error('Browser storage is full or unavailable. Your draft was not changed.')}
  applyProfile(readDraft(id));
}
function discover(){
  document.title='Discover · Games';
  const hiddenKey='dismissed:'+editorPath+':'+user.id;
  const hidden=new Set();
  try{JSON.parse(read(hiddenKey)||'[]').forEach(id=>hidden.add(id))}catch{}
  const history=preferenceHistory();
  const titles=new Set(db.games.map(g=>normalizedTitle(g.title)));
  const next=db.games.filter(g=>['Download','Not Started'].includes(library.get(g.id)?.status));
  const fresh=recommendations.filter(g=>!games.has(g.id)&&!titles.has(normalizedTitle(g.title)));
  const ranked=items=>items.map(g=>recommend(g,history)).sort((a,b)=>b.score-a.score);
  const queue=ranked(next),pool=ranked(fresh);
  const genres=[...new Set([...next,...fresh].flatMap(g=>g.genres))].sort();
  const options=items=>items.map(v=>`<option>${esc(v)}</option>`).join('');
  main.innerHTML=`<nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">${icon('house-door')} Home</a>${icon('chevron-right')}<span aria-current="page">Discover</span></nav>
    <div class="stats-title"><h1>Discover</h1><span>${avatar(user)} ${esc(user.name)}</span></div>
    <div class="discover-tools">
      <label class="search">${icon('search')}<input type="search" placeholder="Find a game…" aria-label="Find a game"></label>
      <select id="rec-genre" aria-label="Genre"><option value="">All genres</option>${options(genres)}</select>
      <select id="rec-platform" aria-label="Platform"><option value="">All platforms</option>${options(db.platforms)}</select>
      <button id="shuffle">${icon('shuffle')} Refresh</button>
      <button id="restore-picks">${icon('arrow-counterclockwise')} Restore hidden</button>
    </div>
    <p id="rec-notice" role="status">${history.length?'Match scores reflect ratings and dropped games.':'Starter picks · Rate games to personalize your matches.'}</p>
    <div id="picks"></div>
    <dialog class="add-pick" aria-labelledby="pick-title"></dialog>`;
  const pickBox=$('#picks'),modal=$('.add-pick'),search=$('.discover-tools input');
  const limits={queue:5,pool:10};
  let shifts=new Map();
  const scoreLabel=p=>p.match==null?'Explore':p.match+'% match';
  function actions(game,owned){
    return owned?`<a class="pick-action" href="${link(game)}">Details ${icon('arrow-up-right')}</a>`:
      `<button class="pick-action" data-add="${game.id}">${icon('plus-lg')} Add to library</button>`;
  }
  function tile(p,owned){
    const g=p.game;
    return `<article class="pick glass reveal" data-pick="${g.id}">
      <div class="pick-cover">${image(g.cover)}<b>${scoreLabel(p)}</b>
        <button data-hide="${g.id}" title="Not interested" aria-label="Hide ${esc(g.title)}">${icon('x-lg')}</button>
      </div>
      <div class="pick-copy"><small>${g.year||'—'} · ${esc(g.genres[0])}</small>
        <h3>${esc(g.title)}</h3><p>${esc(p.reason)}</p>
        ${actions(g,owned)}</div></article>`;
  }
  function draw(){
    const term=normalizedTitle(search.value);
    const platform=$('#rec-platform').value,genre=$('#rec-genre').value;
    const visible=items=>items.filter(({game:g})=>!hidden.has(g.id)&&
      (!platform||g.platforms.includes(platform))&&(!genre||g.genres.includes(genre))&&
      (!term||normalizedTitle(g.title).includes(term)))
      .sort((a,b)=>b.score-a.score+(shifts.get(b.game.id)||0)-(shifts.get(a.game.id)||0));
    const backlog=visible(queue),discoveries=visible(pool);
    const lead=discoveries[0];
    function shelf(key,label,items,empty){
      const count=limits[key];
      return `<section id="${key}"><h2 class="section-name">${label} <small>${items.length}</small></h2>
        ${items.length?`<div class="pick-grid">${items.slice(0,count).map(item=>tile(item,key==='queue')).join('')}</div>`:`<p class="glass rec-empty">${empty}</p>`}
        ${items.length>count?`<div class="group-actions"><button data-shelf="${key}">Show more (${items.length-count}) ${icon('chevron-down')}</button></div>`:''}
      </section>`;
    }
    $('#restore-picks').hidden=!hidden.size;
    let feature='';
    if(lead){
      const g=lead.game;
      feature=`<section class="spotlight glass">
        ${image(g.cover,'pick-back',false)}
        <div class="spot-copy"><div class="eyebrow">${icon('stars')} Pick for ${esc(user.name)} · ${scoreLabel(lead)}</div>
        <h2>${esc(g.title)}</h2>
        <p>${esc(g.developer)} · ${g.year} · ${g.platforms.join(' / ')}</p>
        <div class="genre-tags">${g.tags.map(t=>`<span>${esc(t)}</span>`).join('')}</div>
        <p>${esc(lead.reason)}</p><div>${actions(g,false)} <button data-hide="${g.id}">Not interested</button></div></div>
        <img class="spot-poster" src="${g.cover}" alt="">
      </section>`;
    }
    pickBox.innerHTML=feature+shelf('queue','Play Next',backlog,'No matches in Download or Not Started.')+
      shelf('pool','Discover new games',discoveries,'No new matches. Try a different filter or restore hidden picks.');
    watch();
  }
  function reset(){limits.queue=5;limits.pool=10;draw()}
  search.oninput=reset;
  $('#rec-genre').onchange=$('#rec-platform').onchange=reset;
  $('#shuffle').onclick=()=>{
    shifts=new Map([...queue,...pool].map(p=>[p.game.id,Math.random()*12]));
    reset();
  };
  $('#restore-picks').onclick=()=>{hidden.clear();save(hiddenKey,'[]');reset()};
  function openPick(game){
    modal.innerHTML=`<form><div class="pick-head"><h2 id="pick-title">Add to library</h2>
      <button type="button" aria-label="Close">${icon('x-lg')}</button></div>
      <h3>${esc(game.title)}</h3>
      <p>${esc(game.developer)} · ${game.year} · ${game.tags.join(' · ')}</p><p>${esc(game.description)}</p>
      <label>Status<select name="status">${options(['Not Started',...statuses.filter(s=>s!=='Not Started')])}</select></label>
      <fieldset><legend>Platforms</legend>${game.platforms.map((v,i)=>`<label><input type="checkbox" name="platform" value="${v}" ${i===0?'checked':''}><span>${v}</span></label>`).join('')}</fieldset>
      <p>Only ${esc(user.name)}’s draft changes. Export from Admin within 24 hours to keep it.</p>
      <div role="alert"></div><button class="cta" type="submit">${icon('plus-lg')} Add to draft</button></form>`;
    modal.querySelector('[aria-label=Close]').onclick=()=>modal.close();
    modal.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      const form=new FormData(e.target);
      try{addRecommendation(game,form.get('status'),form.getAll('platform'))}
      catch(err){modal.querySelector('[role=alert]').textContent=err.message;return}
      modal.close();
      discover();
      $('#rec-notice').innerHTML=`${esc(game.title)} added to ${esc(user.name)}’s draft. <a href="${link(game)}">View game ↗</a>`;
      $('#rec-notice').scrollIntoView({block:'center'});
    };
    modal.showModal();
  }
  pickBox.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const {add,hide,shelf}=button.dataset;
    if(add)openPick(fresh.find(g=>g.id===add));
    if(hide){hidden.add(hide);save(hiddenKey,JSON.stringify([...hidden]));draw()}
    if(shelf){limits[shelf]+=10;draw()}
  };
  draw();
}
