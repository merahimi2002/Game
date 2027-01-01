'use strict';

// The editor has no write endpoint. Only its private copy is editable.
let draft;
const downloads=new Map();
function exportData(id){
  const {library,...catalog}=draft;
  if(id===null)return catalog;
  return {userId:id,library:library.filter(row=>row.userId===id).map(({userId,...entry})=>entry)};
}
const snapshot=id=>JSON.stringify(exportData(id));
const files=()=>[null,...draft.users.map(u=>u.id)];
const pending=()=>files().filter(id=>snapshot(id)!==downloads.get(id));
window.addEventListener('beforeunload',event=>{
  if(draft && pending().length){
    event.preventDefault();
    event.returnValue=true;
  }
});

function renderEditor(){
  if(!draft){
    draft=structuredClone(db);
    for(const id of files())downloads.set(id,snapshot(id));
  }
  document.title='Library editor · Games';
  const records=new Map(draft.library.filter(row=>row.userId===user.id).map(row=>[row.gameId,row]));
  main.innerHTML=`<nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">${icon('house-door')} Home</a>${icon('chevron-right')}<span aria-current="page">Admin</span></nav>
    <div class="editor-title">
      <div><h1>Library editor</h1><p>Edits stay in this tab. Export a copy before closing. The live library stays unchanged.</p></div>
      <div class="editor-actions"><button id="add-game">${icon('plus-lg')} Add game</button>
        <button id="catalog-export">${icon('collection')} Export catalog</button>
        <button class="cta" id="export">${icon('download')} Export ${esc(user.name)}.json</button></div>
    </div>
    <div class="editor-toolbar">
      <div class="profiles" role="group" aria-label="Edit profile">${draft.users.map(u=>`<button data-profile="${u.id}" aria-pressed="${u.id===user.id}">${avatar(u)} ${esc(u.name)}</button>`).join('')}</div>
      <label class="search">${icon('search')}<input type="search" aria-label="Find a game" placeholder="Find a game…"></label>
      <select id="show-status" aria-label="Filter by status"><option value="">All statuses</option>${['Unassigned',...statuses].map(s=>`<option>${s}</option>`).join('')}</select>
      <span id="visible-count"></span>
    </div>
    <div class="editor-sheet glass">
      <div class="editor-row editor-labels" aria-hidden="true"><span>Game</span><span>Platform</span><span>Status</span><span>Rating</span><span>Finished</span><span></span></div>
      <div id="entries"></div>
      <p id="no-match" hidden>No matches. Try another title or status.</p>
    </div>
    <div class="export-bar"><span role="status" id="notice"></span><span>Profile file · db/users/${user.id}.json</span></div>
    ${newGameDialog()}`;
  const entries=$('#entries');
  const notice=$('#notice');
  function updateNotice(message=''){
    const changes=pending();
    const names=changes.map(id=>id===null?'catalog':id).join(', ');
    notice.textContent=message+(changes.length?'Pending exports: '+names:'No pending changes');
    $('#catalog-export').classList.toggle('pending',changes.includes(null));
    main.querySelectorAll('[data-profile]').forEach(b=>b.classList.toggle('pending',changes.includes(b.dataset.profile)));
  }
  function filter(){
    const query=$('input[type=search]').value.trim().toLowerCase();
    const status=$('#show-status').value;
    let count=0;
    for(const node of entries.children){
      const current=records.get(node.dataset.id)?.status||'Unassigned';
      node.hidden=!node.dataset.title.includes(query)||Boolean(status&&current!==status);
      if(!node.hidden)count++;
    }
    $('#visible-count').textContent=count+' / '+draft.games.length+' games';
    $('#no-match').hidden=!!count;
  }
  function rowMarkup(game){
    const row=records.get(game.id);
    const platform=row?.platform||game.platforms[0]||draft.platforms[0];
    const list=(items,value)=>items.map(v=>`<option ${v===value?'selected':''}>${esc(v)}</option>`).join('');
    const disabled=row?'':'disabled';
    return `<div class="editor-row" data-id="${game.id}" data-title="${esc(game.title.toLowerCase())}" role="group" aria-label="${esc(game.title)}">
      <div class="game-cell"><div class="art">${icon('controller')}${image(game.cover)}</div>
        <div><strong>${esc(game.title)}</strong><small>${esc(game.year)} · ${esc(game.id)}</small></div></div>
      <label><span>Platform</span><select aria-label="Platform" data-field="platform" ${disabled}>${list(draft.platforms,platform)}</select></label>
      <label><span>Status</span><select aria-label="Status" data-field="status">${list(['Unassigned',...statuses],row?.status||'Unassigned')}</select></label>
      <div class="editor-rating"><span>Rating</span><div>
        ${[...ratings].reverse().map(v=>`<button data-rating="${v}" aria-label="${v}" title="${v} · ${starCounts[v]} stars" aria-pressed="${v===row?.rating}" ${disabled}>${starCounts[v]}${icon('star-fill')}</button>`).join('')}
        <button data-rating="" title="Clear rating" aria-label="Clear rating" ${disabled}>${icon('x-lg')}</button></div></div>
      <label><span>Finished</span><input type="date" aria-label="Finished" data-field="finishedAt" value="${esc(row?.finishedAt)}" ${row?.status==='Completed'?'':'disabled'}></label>
      <button data-undo title="Restore original entry" aria-label="Restore original entry">${icon('arrow-counterclockwise')}</button>
    </div>`;
  }
  function change(node,next,field){
    const id=node.dataset.id;
    const previous=records.get(id);
    if(!next){
      if(previous)draft.library.splice(draft.library.indexOf(previous),1);
      records.delete(id);
    }else{
      if(previous)draft.library[draft.library.indexOf(previous)]=next;
      else draft.library.push(next);
      records.set(id,next);
    }
    if(field!=='finishedAt'){
      const game=draft.games.find(g=>g.id===id);
      node.innerHTML=makeRow(game).innerHTML;
      if(field)node.querySelector(field)?.focus({preventScroll:true});
    }
    filter();updateNotice();
  }
  function makeRow(game){
    const template=document.createElement('template');
    template.innerHTML=rowMarkup(game);
    return template.content.firstElementChild;
  }
  entries.innerHTML=draft.games.map(rowMarkup).join('');
  entries.onchange=e=>{
    const field=e.target.dataset.field;
    if(!field)return;
    const node=e.target.closest('[data-id]');
    const gameId=node.dataset.id;
    const next={userId:user.id,gameId,platform:node.querySelector('[data-field=platform]').value,
      rating:null,finishedAt:null,...records.get(gameId),[field]:e.target.value||null};
    if(field==='status' && next.status!=='Completed')next.finishedAt=null;
    if(field==='status' && next.status==='Not Started')next.rating=null;
    change(node,next.status==='Unassigned'?null:next,field==='finishedAt'?field:'[data-field='+field+']');
  };
  entries.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const node=button.closest('[data-id]');
    const id=node.dataset.id;
    if(button.hasAttribute('data-undo'))change(node,structuredClone(library.get(id)),'[data-undo]');
    else change(node,{...records.get(id),rating:button.dataset.rating||null},'[data-rating="'+button.dataset.rating+'"]');
  };
  $('input[type=search]').oninput=filter;
  $('#show-status').onchange=filter;
  main.querySelectorAll('[data-profile]').forEach(b=>b.onclick=()=>render(b.dataset.profile));
  function download(id){
    try{
      validate(draft);
      const blob=new Blob([JSON.stringify(exportData(id),null,2)+'\n'],{type:'application/json'});
      const anchor=document.createElement('a');
      anchor.href=URL.createObjectURL(blob);
      anchor.download=(id===null?'games':id)+'-export-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';
      anchor.click();
      setTimeout(()=>URL.revokeObjectURL(anchor.href),30000);
      downloads.set(id,snapshot(id));
      updateNotice('Download requested: '+anchor.download+' · ');
    }catch(error){notice.textContent=error.message}
  };
  $('#export').onclick=()=>download(user.id);
  $('#catalog-export').onclick=()=>download(null);
  bindNewGame(game=>{
    draft.games.unshift(game);
    entries.prepend(makeRow(game));
    $('#show-status').value='';
    $('input[type=search]').value='';
    filter();updateNotice();
    entries.firstElementChild.querySelector('[data-field=status]').focus();
  });
  filter();updateNotice();
}

function newGameDialog(){
  return `<dialog id="new-game" aria-labelledby="add-title"><form>
    <div class="dialog-title"><h2 id="add-title">Add game</h2><button type="button" aria-label="Close">${icon('x-lg')}</button></div>
    <p>Export the catalog after adding a title. Export your profile separately to keep your progress.</p>
    <div class="game-form">
      <label>Title<input name="title" required maxlength="160" autofocus></label>
      <label>Unique ID<input name="id" pattern="[a-zA-Z0-9_\\-]+" placeholder="game-id" required></label>
      <label>Developer<input name="developer"></label>
      <label>Release year<input type="number" min="1900" max="2200" name="year"></label>
      <label class="wide">Genres, separated by commas<input name="genres" placeholder="Action, Adventure" required></label>
      <fieldset class="wide"><legend>Platforms</legend>${draft.platforms.map((v,i)=>`<label><input type="checkbox" name="platform" value="${esc(v)}" ${i===0?'checked':''}> ${esc(v)}</label>`).join('')}</fieldset>
      <label class="wide">Description<textarea rows="2" name="description"></textarea></label>
      <div class="paths"><label>Cover path<input name="cover" placeholder="Image/covers/game.webp"></label>
        <label>Banner path<input name="background" placeholder="Image/backgrounds/game.webp"></label></div>
      <div class="art" id="preview">${icon('controller')}</div>
    </div>
    <p id="form-message" role="alert">Images are optional. Use paths to files in the project.</p>
    <button class="cta" type="submit">${icon('plus-lg')} Add to draft</button>
  </form></dialog>`;
}
function bindNewGame(onAdd){
  const dialog=$('#new-game'),form=dialog.querySelector('form');
  $('#add-game').onclick=()=>dialog.showModal();
  $('.dialog-title button').onclick=()=>dialog.close();
  const el=name=>form.elements.namedItem(name);
  el('title').oninput=()=>{
    if(!el('id').dataset.manual)el('id').value=el('title').value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  };
  el('id').oninput=()=>el('id').dataset.manual=el('id').value?'yes':'';
  el('cover').onchange=()=>$('#preview').innerHTML=icon('controller')+image(el('cover').value.trim(),'poster',false);
  form.onsubmit=e=>{
    e.preventDefault();
    const data=new FormData(form);
    const game=Object.fromEntries([...data].filter(([k])=>k!=='platform').map(([k,v])=>[k,v.trim()]));
    game.year=game.year?Number(game.year):null;
    game.genres=game.genres.split(',').map(v=>v.trim()).filter(Boolean);
    game.platforms=data.getAll('platform');
    const fail=msg=>$('#form-message').textContent=msg;
    if(!game.title||!game.genres.length||!game.platforms.length)return fail('Enter a title, a genre and at least one platform.');
    if(!/^[a-zA-Z0-9_-]+$/.test(game.id))return fail('Use letters, numbers, hyphens and underscores in the ID.');
    if(draft.games.some(g=>g.id===game.id))return fail('This ID already exists. Choose a different ID.');
    for(const key of ['cover','background']){
      if(game[key]&&!path(game[key]))return fail('Use an Image/ path with letters, numbers, dots, hyphens or underscores.');
      game[key]=game[key]||null;
    }
    dialog.close();form.reset();
    delete el('id').dataset.manual;
    $('#preview').innerHTML=icon('controller');
    $('#form-message').textContent='Images are optional. Use paths to files in the project.';
    onAdd(game);
  };
}
