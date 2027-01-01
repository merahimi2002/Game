'use strict';

// The editor has no write endpoint. Only its private copy is editable.
let draft;
const memoryOnly=new Map();
const sizes=[1,5,10,20,50];
let pageSize=10;
function exportData(id,source=draft){
  const file={userId:id,library:source.library.map(({userId,...entry})=>entry)};
  const originals=new Map(sharedCatalog.games.map(g=>[g.id,g]));
  const edits=source.games.filter(g=>originals.has(g.id))
    .map(g=>gameChanges(g,originals.get(g.id))).filter(edit=>Object.keys(edit).length>1);
  if(edits.length)file.editedGames=edits;
  if(source.customGames.length)file.customGames=source.customGames;
  if(source.hiddenGames.length)file.hiddenGames=source.hiddenGames;
  return file;
}
function clearDraft(id){
  memoryOnly.delete(id);
  localStorage.removeItem(draftKey(id));
}
function storeDraft(){
  draft.series=visibleSeries(draft.games);
  const id=user.id;
  const file=exportData(id);
  const base=JSON.stringify(exportData(id,db));
  const saved={file,base,expires:Date.now()+draftTTL};
  try{
    if(JSON.stringify(file)===base)clearDraft(id);
    else localStorage.setItem(draftKey(id),JSON.stringify(saved));
    setDraft(readDraft(id));
    memoryOnly.delete(id);
    return '';
  }catch{
    memoryOnly.set(id,{expires:saved.expires,data:structuredClone(draft)});
    return 'Browser storage unavailable. Export before leaving.';
  }
}
function restoreDraft(){
  const fallback=memoryOnly.get(user.id);
  if(fallback?.expires>Date.now()){
    draft=structuredClone(fallback.data);
    return 'Browser storage unavailable. Export before leaving.';
  }
  memoryOnly.delete(user.id);
  draft=structuredClone(activeDraft?.data??db);
  if(activeDraft?.invalid)return 'Could not restore a local draft. Showing the original JSON.';
  if(activeDraft?.data && activeDraft.base!==JSON.stringify(exportData(user.id,db)))
    return 'The source JSON changed. Review this draft or reset to the current file.';
  return '';
}
window.addEventListener('beforeunload',event=>{
  if(memoryOnly.size){event.preventDefault();event.returnValue=true}
});

function rowPicker(id,name,values,current,disabled=false){
  const field=name.toLowerCase();
  const listId=`choices-${field}-${id}`;
  const symbol=v=>icon(name==='Rows'?'list-ol':optionIcon(name,v,values.indexOf(v)+1));
  return `<div class="editor-field"><span>${name}</span><div class="picker">
    <button type="button" data-field="${field}" value="${esc(current)}" aria-label="${name}: ${esc(current)}"
      aria-expanded="false" aria-haspopup="listbox" aria-controls="${listId}" ${disabled?'disabled':''}>
      ${symbol(current)}<span>${esc(current)}</span>${icon('chevron-down')}
    </button>
    <div role="listbox" id="${listId}" aria-label="${name}" hidden>
      ${values.map(v=>`<button role="option" tabindex="-1" aria-selected="${v===current}" value="${esc(v)}">
        ${symbol(v)}${esc(v)}${icon('check2')}</button>`).join('')}
    </div>
  </div></div>`;
}

function renderEditor(){
  const storageMessage=restoreDraft();
  document.title='Library editor · Games';
  const records=new Map(draft.library.filter(row=>row.userId===user.id).map(row=>[row.gameId,row]));
  main.innerHTML=`<nav class="crumbs" aria-label="Breadcrumb"><a href="index.html">${icon('house-door')} Home</a>${icon('chevron-right')}<span aria-current="page">Admin</span></nav>
    <div class="editor-title">
      <div><h1>Library editor</h1><p>Drafts stay in this browser for 24 hours after your last edit. Export to keep a copy.</p></div>
      <div class="editor-actions"><button id="reset-draft">${icon('arrow-counterclockwise')} Reset</button><button id="add-game">${icon('plus-lg')} Add game</button>
        <button id="import">${icon('upload')} Import</button>
        <input id="import-file" type="file" accept=".json,application/json" hidden>
        <button class="cta" id="export">${icon('download')} Export</button></div>
    </div>
    <div class="bar editor-toolbar">
      <div class="editor-count">${icon('collection')}<strong id="visible-count"></strong> games</div>
      ${libraryFilters([...statuses,'Unassigned'])}
    </div>
    <div class="editor-sheet glass">
      <div class="editor-row editor-labels" aria-hidden="true"><span>Game</span><span>Platforms</span><span>Status</span><span>Rating</span><span>Finished</span><span>Actions</span></div>
      <div id="entries"></div>
      <p id="no-match" hidden>No matches. <button type="button">Clear search & filters</button></p>
    </div>
    <div class="page-tools">
      <div class="editor-pages" role="navigation" aria-label="Game pages"></div>
      <div class="size-picker"><span>Rows per page</span>${rowPicker('size','Rows',sizes,pageSize)}</div>
    </div>
    <dialog id="import-dialog" aria-labelledby="import-title">
      <div class="dialog-title"><h2 id="import-title">Import profile</h2>
        <button id="cancel-import" aria-label="Cancel import" autofocus>${icon('x-lg')}</button></div>
      <p id="import-name"></p>
      <div id="import-summary"></div>
      <p id="import-message" role="alert"></p>
      <div class="editor-actions"><button id="choose-file">Choose another file</button>
        <button id="confirm-import" class="cta" disabled>${icon('eye')} Preview draft</button></div>
    </dialog>
    <dialog id="reset-confirm" aria-labelledby="reset-title">
      <h2 id="reset-title">Reset ${esc(user.name)}’s draft?</h2>
      <p>Discard edits and new games for this profile and restore the original JSON. Other profiles will stay unchanged.</p>
      <div><button id="cancel-reset" autofocus>Cancel</button><button id="confirm-reset">Reset</button></div>
    </dialog>
    <dialog id="calendar" aria-labelledby="calendar-title"></dialog>
    <p role="status" id="notice"></p>
    ${newGameDialog()}`;
  const entries=$('#entries');
  const notice=$('#notice');
  notice.textContent=storageMessage;
  bindImport();
  const resetDialog=$('#reset-confirm');
  $('#reset-draft').onclick=()=>resetDialog.showModal();
  $('#cancel-reset').onclick=()=>resetDialog.close();
  $('#confirm-reset').onclick=()=>{
    resetDialog.close();
    let warning='';
    try{clearDraft(user.id)}catch{warning='Could not clear browser storage.'}
    setDraft(readDraft(user.id));
    renderEditor();
    if(warning)$('#notice').textContent=warning;
    $('#reset-draft').focus({preventScroll:true});
  };
  let currentPage=1;
  const pager=$('.editor-pages');
  function filter(){
    currentPage=1;
    drawPage();
  }
  function drawPage(){
    const query=$('input[type=search]').value.trim().toLowerCase();
    const status=$('#Status').value,platform=$('#Platform').value,rating=$('#Rating').value;
    syncSeriesPicker('Series',draft.series,$('#Series').value,filter);
    const selectedSeries=$('#Series').value;
    const matches=draft.games.filter(game=>{
      const row=records.get(game.id);
      return matchesSeries(game,selectedSeries)&&game.title.toLowerCase().includes(query) && (!status||(row?.status||'Unassigned')===status)
        && (!platform||selectedPlatforms(game).includes(platform)) && (!rating||row?.rating===rating);
    });
    const count=matches.length;
    const pages=Math.max(1,Math.ceil(count/pageSize));
    currentPage=Math.min(currentPage,pages);
    const start=(currentPage-1)*pageSize;
    entries.innerHTML=matches.slice(start,start+pageSize).map(rowMarkup).join('');
    entries.querySelectorAll('.picker').forEach(el=>bindPicker(el,()=>editField(el.firstElementChild)));
    $('#visible-count').textContent=count+' / '+draft.games.length;
    $('#no-match').hidden=!!count;
    pager.hidden=pages===1;
    const numbers=[currentPage-1,currentPage,currentPage+1].filter(n=>n>=1&&n<=pages);
    const arrow=(label,symbol,target,disabled)=>`<button type="button" aria-label="${label} page" title="${label} page" data-jump="${target}" ${disabled?'disabled':''}>${icon(symbol)}</button>`;
    pager.innerHTML=`
      ${arrow('First','chevron-double-left',1,currentPage===1)}
      ${arrow('Previous','chevron-left',currentPage-1,currentPage===1)}
      ${currentPage>2?'<span aria-hidden="true">…</span>':''}
      ${numbers.map(n=>`<button data-page-number="${n}" aria-label="Page ${n}" ${n===currentPage?'aria-current="page"':''}>${n}</button>`).join('')}
      ${currentPage<pages-1?'<span aria-hidden="true">…</span>':''}
      ${arrow('Next','chevron-right',currentPage+1,currentPage===pages)}
      ${arrow('Last','chevron-double-right',pages,currentPage===pages)}`;
  }
  function goToPage(n){
    currentPage=n;
    drawPage();
    $('.editor-toolbar').scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'start'});
    entries.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  }
  bindPicker($('.size-picker .picker'),()=>{
    pageSize=Number($('.size-picker [data-field=rows]').value);
    goToPage(1);
  });
  pager.onclick=e=>{
    const button=e.target.closest('button');
    if(!button||button.disabled)return;
    goToPage(Number(button.dataset.pageNumber||button.dataset.jump));
  };
  function selectedPlatforms(game){
    const row=records.get(game.id);
    return row?platformsFor(row):game.platforms;
  }
  function setPlatforms(row,values){
    row.platform=values[0];
    if(values.length>1)row.platforms=values;
    else delete row.platforms;
  }
  function canUndo(game,row){
    const original=games.get(game.id);
    if(!original)return false;
    if(Object.keys(gameChanges(game,original)).length>1)return true;
    const saved=library.get(game.id);
    if(!row||!saved)return row!==saved;
    const platforms=platformsFor(saved);
    return ['status','rating','finishedAt'].some(key=>(row[key]??null)!==(saved[key]??null))||
      platforms.length!==platformsFor(row).length||platforms.some(p=>!platformsFor(row).includes(p));
  }
  function replaceGame(game){
    const index=draft.games.findIndex(g=>g.id===game.id);
    draft.games[index]=game;
    const custom=draft.customGames.findIndex(g=>g.id===game.id);
    if(custom>=0)draft.customGames[custom]=game;
  }
  function rowMarkup(game){
    const row=records.get(game.id);
    const selected=selectedPlatforms(game);
    const disabled=row?'':'disabled';
    return `<div class="editor-row" data-id="${game.id}" data-title="${esc(game.title.toLowerCase())}" role="group" aria-label="${esc(game.title)}">
      <div class="game-cell"><div class="art">${icon('controller')}${image(game.cover)}</div>
        <div><strong>${esc(game.title)}</strong><small>${esc(game.year)} · ${esc(game.id)}</small></div></div>
      <div class="editor-field"><span>Platforms</span><div class="platforms">
        ${draft.platforms.map(v=>`<button data-platform-choice="${esc(v)}" aria-pressed="${selected.includes(v)}" ${disabled}>${esc(v)}</button>`).join('')}
      </div></div>
      ${rowPicker(game.id,'Status',[...statuses,'Unassigned'],row?.status||'Unassigned')}
      <div class="editor-rating"><span>Rating</span><div>
        ${[...ratings].reverse().map(v=>`<button data-rating="${v}" aria-label="${starCounts[v]} stars · ${v}" title="${v} · ${starCounts[v]} stars" aria-pressed="${v===row?.rating}" ${disabled}>${icon(starCounts[v]<=starCounts[row?.rating]?'star-fill':'star')}</button>`).join('')}
        <button data-rating="" title="Clear rating" aria-label="Clear rating" ${disabled}>${icon('x-lg')}</button></div></div>
      <div class="date-cell editor-field"><span>Finished</span>
        <button type="button" class="date-control" data-field="finishedAt" aria-label="Finished: ${esc(row?.finishedAt||'Select date')}" aria-haspopup="dialog" ${row?.status==='Completed'?'':'disabled'}>
          ${icon('calendar3')}${esc(row?.finishedAt||'Select date')}
        </button></div>
      <div class="row-actions"><button data-undo ${canUndo(game,row)?'':'disabled'} title="Restore original entry" aria-label="Restore original entry">${icon('arrow-counterclockwise')}</button>
        <button data-edit aria-label="Edit ${esc(game.title)}" title="Edit game">${icon('pencil-square')}</button>
        <button data-delete aria-label="Delete ${esc(game.title)}" title="Delete game">${icon('trash3')}</button></div>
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
      else if(library.has(id)){
        // Reinsert an unassigned entry in its original profile order.
        const order=new Map(db.library.map((entry,i)=>[entry.gameId,i]));
        const index=draft.library.findIndex(entry=>(order.get(entry.gameId)??Infinity)>order.get(id));
        draft.library.splice(index<0?draft.library.length:index,0,next);
      }else draft.library.push(next);
      records.set(id,next);
    }
    notice.textContent=storeDraft();drawPage();
    entries.querySelector('[data-id="'+id+'"] '+field)?.focus({preventScroll:true});
  }
  function editField(button){
    const field=button.dataset.field;
    const node=button.closest('[data-id]');
    const gameId=node.dataset.id;
    const selected=draft.games.find(g=>g.id===gameId).platforms;
    const next={userId:user.id,gameId,platform:selected[0]||draft.platforms[0],
      rating:null,finishedAt:null,...records.get(gameId),[field]:button.value||null};
    if(!records.has(gameId)&&selected.length>1)next.platforms=selected;
    if(field==='status' && next.status!=='Completed')next.finishedAt=null;
    if(field==='status' && next.status==='Not Started')next.rating=null;
    change(node,next.status==='Unassigned'?null:next,'[data-field='+field+']');
  };
  entries.onclick=e=>{
    const button=e.target.closest('button');
    if(!button||button.closest('.picker'))return;
    const node=button.closest('[data-id]');
    const id=node.dataset.id;
    if(button.hasAttribute('data-edit'))return openGameForm(draft.games.find(g=>g.id===id));
    if(button.hasAttribute('data-delete')){
      const dialog=$('#delete-game');
      dialog.querySelector('p').textContent=`Remove “${draft.games.find(g=>g.id===id).title}” from ${user.name}’s draft and export? Other profiles will keep their copies.`;
      dialog.onclose=()=>{
        if(dialog.returnValue!=='delete')return;
        draft.games=draft.games.filter(g=>g.id!==id);
        if(draft.customGames.some(g=>g.id===id))draft.customGames=draft.customGames.filter(g=>g.id!==id);
        else draft.hiddenGames.push(id);
        change(node,null,'[data-delete]');
        $('#reset-draft').focus({preventScroll:true});
      };
      dialog.returnValue='';
      dialog.showModal();
    }else if(button.dataset.platformChoice){
      const row=records.get(id),value=button.dataset.platformChoice;
      const selected=new Set(platformsFor(row));
      if(selected.has(value))selected.delete(value);
      else selected.add(value);
      if(!selected.size){notice.textContent='Keep at least one platform selected.';return}
      const next={...row};
      setPlatforms(next,[...selected]);
      change(node,next,'[data-platform-choice="'+value+'"]');
    }else if(button.dataset.field==='finishedAt'){
      openCalendar(records.get(id).finishedAt,value=>change(node,{...records.get(id),finishedAt:value},'[data-field=finishedAt]'));
    }else if(button.hasAttribute('data-undo')){
      replaceGame(structuredClone(games.get(id)));
      change(node,structuredClone(library.get(id)),'[data-edit]');
    }else change(node,{...records.get(id),rating:button.dataset.rating||null},'[data-rating="'+button.dataset.rating+'"]');
  };
  $('input[type=search]').oninput=filter;
  main.querySelectorAll('.filters .picker:not(.series-picker)').forEach(el=>bindPicker(el,filter));
  $('#no-match button').onclick=()=>{resetFilters();filter()};
  function download(id){
    try{
      validate(draft);
      const blob=new Blob([JSON.stringify(exportData(id),null,2)+'\n'],{type:'application/json'});
      const anchor=document.createElement('a');
      anchor.href=URL.createObjectURL(blob);
      anchor.download=id+'-export-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';
      anchor.click();
      setTimeout(()=>URL.revokeObjectURL(anchor.href),30000);
      notice.textContent='Download requested: '+anchor.download;
    }catch(error){notice.textContent=error.message}
  };
  $('#export').onclick=()=>download(user.id);
  const openGameForm=bindGameForm(selectedPlatforms,(game,editing)=>{
    const row=records.get(game.id);
    if(editing&&row){
      // Assigned games use the profile selection, keeping catalog availability intact.
      const previous=platformsFor(row);
      if(previous.length!==game.platforms.length||previous.some(v=>!game.platforms.includes(v))){
        setPlatforms(row,game.platforms);
      }
      game.platforms=editing.platforms;
    }
    if(editing){
      replaceGame(game);
      notice.textContent=storeDraft();
      drawPage();
      entries.querySelector(`[data-id="${game.id}"] [data-edit]`)?.focus({preventScroll:true});
      return;
    }
    draft.games.unshift(game);
    draft.customGames.unshift(game);
    resetFilters();
    notice.textContent=storeDraft();filter();
    entries.firstElementChild.querySelector('[data-field=status]').focus();
  });
  filter();
}

function bindImport(){
  const input=$('#import-file'),dialog=$('#import-dialog'),confirm=$('#confirm-import');
  const message=$('#import-message'),summary=$('#import-summary');
  let selection=null;
  $('#import').onclick=$('#choose-file').onclick=()=>input.click();
  $('#cancel-import').onclick=()=>dialog.close();
  dialog.onclose=()=>{selection=null};
  input.onchange=async()=>{
    const file=input.files[0];
    if(!file)return;
    input.value='';
    const task=selection={};
    confirm.disabled=true;
    summary.textContent='';
    $('#import-name').textContent=file.name;
    message.textContent='Checking file…';
    if(!dialog.open)dialog.showModal();
    try{
      const parsed=JSON.parse(await file.text());
      if(selection!==task||!dialog.isConnected)return;
      const id=parsed?.userId;
      if(!profileData.has(id))throw Error('Unknown profile. Choose a JSON exported from this library.');
      const data=profileDraft(id,parsed);
      const target=db.users.find(u=>u.id===id);
      const previous=readDraft(id);
      const before=localStorage.getItem(draftKey(id));
      summary.innerHTML=`${avatar(target)} <strong>${esc(target.name)}</strong><span>${data.library.length} entries · ${data.customGames.length} custom games</span>`;
      message.textContent=(previous||memoryOnly.has(id)?'This replaces the existing draft for '+target.name+'. ':'')+
        (user.id!==id?'The editor will switch to '+target.name+'. ':'')+
        'Preview for 24 hours in this browser. The original JSON stays unchanged.';
      Object.assign(task,{id,before,data});
      confirm.disabled=false;
    }catch(error){
      if(selection!==task)return;
      message.textContent=error instanceof SyntaxError?'Invalid JSON. Check the file format.':error.message;
    }
  };
  confirm.onclick=()=>{
    if(!selection?.data)return;
    const {id,before,data}=selection;
    try{
      const key=draftKey(id);
      if(localStorage.getItem(key)!==before){
        confirm.disabled=true;
        message.textContent='This draft changed in another tab. Choose the file again to review it.';
        return;
      }
      const saved={file:exportData(id,data),base:JSON.stringify(exportData(id,profileData.get(id))),expires:Date.now()+draftTTL};
      localStorage.setItem(key,JSON.stringify(saved));
    }catch{
      message.textContent='Cannot save this draft. Check browser storage and available space.';
      return;
    }
    memoryOnly.delete(id);
    dialog.close();
    render(id);
    $('#import').focus({preventScroll:true});
  };
}

function newGameDialog(){
  return `<dialog id="delete-game" aria-labelledby="delete-title"><form method="dialog">
    <h2 id="delete-title">Delete game?</h2><p></p>
    <div class="dialog-nav"><button value="cancel" autofocus>Cancel</button><button value="delete">Delete</button></div>
  </form></dialog>
  <dialog id="release-years" aria-label="Release year">
    <div class="dialog-nav"><button aria-label="Previous years">${icon('chevron-left')}</button><strong></strong><button aria-label="Next years">${icon('chevron-right')}</button></div>
    <div class="year-grid"></div><button class="close-years">Cancel</button>
  </dialog>
  <dialog id="new-game" aria-labelledby="add-title"><form novalidate>
    <div class="dialog-title"><h2 id="add-title">Add game</h2><button type="button" aria-label="Close">${icon('x-lg')}</button></div>
    <p>This title will be included in the current profile’s JSON export.</p>
    <div class="game-form">
      <label>Title<input name="title" required maxlength="160" autofocus></label>
      <label>Unique ID<input name="id" pattern="[a-zA-Z0-9_\\-]+" placeholder="game-id" required></label>
      <label>Developer<input name="developer"></label>
      <label>Release year<input name="year" placeholder="Select year" readonly aria-haspopup="dialog"></label>
      <div class="wide form-series"><label for="FormSeries">Series</label>
        <input type="hidden" name="seriesChoice">${seriesPicker('FormSeries')}
      </div>
      <label class="wide" id="create-series" hidden>New series name<input name="newSeries" maxlength="80" placeholder="Enter a series name"></label>
      <label class="wide">Genres, separated by commas<input name="genres" placeholder="Action, Adventure" required></label>
      <fieldset class="wide platforms"><legend>Platforms</legend>${draft.platforms.map((v,i)=>`<label><input type="checkbox" name="platform" value="${esc(v)}" ${i===0?'checked':''}><span>${esc(v)}</span></label>`).join('')}</fieldset>
      <label class="wide">Description<textarea rows="2" name="description"></textarea></label>
    </div>
    <p id="form-message" role="alert"></p>
    <button class="cta" type="submit">${icon('plus-lg')} Add to draft</button>
  </form></dialog>`;
}
function bindGameForm(selectedPlatforms,onSave){
  const dialog=$('#new-game'),form=dialog.querySelector('form');
  let editing=null,names=[];
  function open(game=null){
    editing=game;
    form.reset();
    form.oninput();
    $('#add-title').textContent=game?'Edit game':'Add game';
    form.querySelector('[type=submit]').innerHTML=game?icon('check2')+' Save to draft':icon('plus-lg')+' Add to draft';
    const groups=[...sharedCatalog.series,...db.series,...draft.series];
    names=groups.map(s=>s.name);
    const select=el('seriesChoice');
    select.value=names.find(name=>name.toLowerCase()===game?.seriesName?.trim().toLowerCase())??'';
    syncSeriesPicker('FormSeries',groups,select.value,term=>{
      select.value=$('#FormSeries').value;
      if(select.value==='__create__'&&term&&!names.some(name=>name.toLowerCase().includes(term.toLowerCase()))){
        el('newSeries').value=term.slice(0,80);
      }
      form.oninput();
      select.onchange();
    });
    $('#create-series').hidden=true;
    el('id').readOnly=!!game;
    delete el('id').dataset.manual;
    if(game){
      for(const key of ['title','id','developer','year','description'])el(key).value=game[key]??'';
      el('genres').value=game.genres.join(', ');
      const selected=selectedPlatforms(game);
      form.querySelectorAll('[name=platform]').forEach(input=>input.checked=selected.includes(input.value));
    }
    dialog.showModal();
  }
  $('#add-game').onclick=()=>open();
  dialog.querySelector('.dialog-title button').onclick=()=>dialog.close();
  const el=name=>form.elements.namedItem(name);
  el('seriesChoice').onchange=()=>{
    const create=el('seriesChoice').value==='__create__';
    $('#create-series').hidden=!create;
    if(create)el('newSeries').focus();
  };
  el('title').oninput=()=>{
    if(!editing&&!el('id').dataset.manual)el('id').value=el('title').value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  };
  el('id').oninput=()=>el('id').dataset.manual=el('id').value?'yes':'';
  const years=$('#release-years'),year=el('year'),grid=years.querySelector('.year-grid');
  const [prev,next]=years.querySelectorAll('.dialog-nav button');
  let first;
  function paintYears(){
    const last=Math.min(first+11,2200);
    prev.disabled=first<=1900;
    next.disabled=last===2200;
    years.querySelector('strong').textContent=first+' – '+last;
    grid.innerHTML=Array.from({length:last-first+1},(_,i)=>`<button aria-pressed="${first+i===Number(year.value||new Date().getFullYear())}">${first+i}</button>`).join('');
  }
  prev.onclick=()=>{first-=12;paintYears()};
  next.onclick=()=>{first+=12;paintYears()};
  year.onclick=()=>{
    first=1900+12*Math.floor((Number(year.value||new Date().getFullYear())-1900)/12);
    paintYears();years.showModal();
    grid.querySelector('[aria-pressed=true]').focus();
  };
  year.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();year.click()}};
  years.querySelector('.close-years').onclick=()=>years.close();
  grid.onclick=e=>{
    if(!e.target.matches('button'))return;
    year.value=e.target.textContent;years.close();
    year.dispatchEvent(new Event('input',{bubbles:true}));
  };
  form.oninput=()=>{
    form.querySelectorAll('[aria-invalid]').forEach(node=>node.removeAttribute('aria-invalid'));
    $('#form-message').textContent='';
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const data=new FormData(form);
    const game=Object.fromEntries([...data].filter(([k])=>k!=='platform').map(([k,v])=>[k,v.trim()]));
    game.year=game.year?Number(game.year):null;
    game.genres=game.genres.split(',').map(v=>v.trim()).filter(Boolean);
    game.platforms=data.getAll('platform');
    const fail=msg=>$('#form-message').textContent=msg;
    const {seriesChoice,newSeries}=game;
    delete game.seriesChoice;
    delete game.newSeries;
    if(seriesChoice==='__create__'){
      const input=el('newSeries');
      if(!newSeries||newSeries==='__create__'||names.some(name=>name.toLowerCase()===newSeries.toLowerCase())){
        input.setAttribute('aria-invalid','true');
        input.focus();
        return fail(newSeries?'Choose the existing series or enter a different name.':'Enter a series name.');
      }
      game.seriesName=newSeries;
    }else if(seriesChoice||editing?.seriesName)game.seriesName=seriesChoice;
    const missing=['title','id','developer','year','genres','platforms','description'].filter(k=>!game[k]||!String(game[k]).length);
    if(missing.length){
      const controls=missing.map(k=>k==='platforms'?form.querySelector('fieldset'):el(k));
      controls.forEach(node=>node.setAttribute('aria-invalid','true'));
      controls[0].focus();
      return fail('Required fields: '+missing.join(', ')+'.');
    }
    if(!/^[a-zA-Z0-9_-]+$/.test(game.id))return fail('Use letters, numbers, hyphens and underscores in the ID.');
    if(editing)game.id=editing.id;
    else{
      if(retired.has(game.id)||draft.hiddenGames.includes(game.id)||draft.games.some(g=>g.id===game.id))return fail('This ID is reserved. Choose a different ID.');
      game.cover='Image/default-game.svg';
      game.background=null;
    }
    dialog.close();
    onSave({...editing,...game},editing);
  };
  return open;
}

// Calendar days are local Gregorian dates, independent of UTC offsets.
function openCalendar(value,commit){
  const dialog=$('#calendar');
  const pad=n=>String(n).padStart(2,'0');
  const iso=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
  const today=new Date();
  const start=value?.length===4?value+'-01-01':value;
  let cursor=start?new Date(start+'T12:00:00'):today;
  const monthName=d=>d.toLocaleDateString('en-US',{month:'long'});
  const min=1000,max=9999;
  dialog.innerHTML=`<div class="dialog-title"><h2 id="calendar-title">Finish date</h2>
    <button data-action="close" aria-label="Close calendar">${icon('x-lg')}</button></div>
    <div class="month-nav">
      <button data-action="prev" aria-label="Previous month">${icon('chevron-left')}</button>
      <strong id="month-name" aria-live="polite"></strong>
      <input type="number" id="year-field" aria-label="Year" min="${min}" max="${max}">
      <button data-action="next" aria-label="Next month">${icon('chevron-right')}</button>
    </div>
    <div class="weekdays">${['Su','Mo','Tu','We','Th','Fr','Sa'].map(day=>`<span>${day}</span>`).join('')}</div>
    <div class="days"></div>
    <div class="calendar-actions">
      <button data-action="clear">${icon('x-lg')} Clear</button>
      <button data-action="today">${icon('calendar-check')} Today</button>
    </div>`;
  const days=dialog.querySelector('.days'),yearField=$('#year-field');
  function paint(){
    const y=cursor.getFullYear(),m=cursor.getMonth();
    $('#month-name').textContent=monthName(cursor);
    yearField.value=y;
    dialog.querySelector('[data-action=prev]').disabled=y===min&&m===0;
    dialog.querySelector('[data-action=next]').disabled=y===max&&m===11;
    const skip=new Date(y,m,1).getDay();
    days.innerHTML=Array.from({length:new Date(y,m+1,0).getDate()},(_,i)=>{
      const date=iso(new Date(y,m,i+1));
      return `<button type="button" data-date="${date}" aria-label="${date}" aria-pressed="${date===value}"
        ${date===iso(today)?'aria-current="date"':''} tabindex="${date===iso(cursor)?0:-1}"
        ${i===0?'style="grid-column:'+(skip+1)+'"':''}>${i+1}</button>`;
    }).join('');
  }
  function jump(next){
    if(next.getFullYear()<min||next.getFullYear()>max)return;
    cursor=next;paint();
    days.querySelector('[tabindex="0"]').focus();
  }
  function moveMonth(delta){
    const y=cursor.getFullYear(),m=cursor.getMonth()+delta;
    return new Date(y,m,Math.min(cursor.getDate(),new Date(y,m+1,0).getDate()));
  }
  yearField.onchange=()=>{
    const y=yearField.valueAsNumber;
    if(!Number.isInteger(y)||y<min||y>max){yearField.value=cursor.getFullYear();return}
    cursor=moveMonth(12*(y-cursor.getFullYear()));paint();
  };
  dialog.onkeydown=e=>{
    if(e.target===yearField&&e.key==='Enter'){e.preventDefault();yearField.blur();jump(cursor);return}
    if(!e.target.dataset.date)return;
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
    if(delta||e.key==='PageUp'||e.key==='PageDown'){
      e.preventDefault();
      jump(delta?new Date(cursor.getFullYear(),cursor.getMonth(),cursor.getDate()+delta):moveMonth(e.key==='PageUp'?-1:1));
    }
  };
  dialog.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const {action,date}=button.dataset;
    if(action==='close'){dialog.close();return}
    if(action==='prev'||action==='next'){
      cursor=moveMonth(action==='prev'?-1:1);paint();return;
    }
    dialog.close();
    commit(date||(action==='today'?iso(today):null));
  };
  paint();
  dialog.showModal();
  days.querySelector('[tabindex="0"]').focus();
}
