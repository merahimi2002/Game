// Run with Playwright and Chrome installed. Test data only exists in the browser.
const {chromium}=require('playwright'), assert=require('node:assert'),fs=require('node:fs');
const server=require('node:http').createServer((req,res)=>{
 const name=new URL(req.url,'http://localhost').pathname.slice(6)||'index.html';
 if(!/^[a-z0-9_./-]+$/i.test(name)||name.includes('..')||!fs.existsSync(name)){res.writeHead(404);res.end();return}
 const types={html:'text/html',css:'text/css',js:'text/javascript',json:'application/json',webp:'image/webp',svg:'image/svg+xml'};
 res.setHeader('Content-Type',types[name.split('.').pop()]||'application/octet-stream');
 fs.createReadStream(name).pipe(res);
});
async function test(){
 const b=await chromium.launch({channel:'chrome'});
 try{
 const context=await b.newContext({viewport:{width:1380,height:920}});
 const p=await context.newPage();
 p.setDefaultTimeout(4000);
 const url='http://127.0.0.1:'+server.address().port+'/Game/';
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.status()>399)errors.push(r.url())});
 const profile=id=>JSON.parse(fs.readFileSync('db/users/'+id+'.json'));
 const data=JSON.parse(fs.readFileSync('db/games.json'));
 data.library=data.users.flatMap(({id})=>profile(id).library.map(row=>({...row,userId:id})));
 for(const g of data.games)for(const f of [g.cover,g.background].filter(Boolean))assert(fs.existsSync(f));
 await p.goto(url);await p.waitForSelector('.tile');
 assert.equal(await p.evaluate(()=>localStorage.getItem('games:user')),'gust');
 assert.equal(await p.locator('header nav > a[href="admin.html"]').count(),0);
 await p.click('header details:last-child summary');
 await p.click('[data-user=ebi]');
 await p.reload();await p.waitForSelector('.tile');
 assert.equal(await p.evaluate(()=>localStorage.getItem('games:user')),'ebi');
 assert(await p.locator('[data-user=ebi] .bi-check2').count());
 await p.waitForTimeout(650);
 if(process.env.PREVIEW)await p.screenshot({path:process.env.PREVIEW});
 const grouped=data.series.flatMap(s=>s.order);
 assert.equal(await p.locator('.series-toggle').count(),grouped.length);
 assert.equal(await p.locator('.labels .s4').count(),20);
 for(const game of data.games.filter(g=>grouped.includes(g.id))){
   const panel=p.locator('#series-'+game.id);
   assert.equal(await panel.locator('[aria-current] span').textContent(),game.title);
   const years=(await panel.locator('time').allTextContents()).map(Number);
   assert(years.length>1&&years.every((v,i)=>!i||years[i-1]<=v));
 }
 assert.equal(await p.locator('.tile').count(),data.games.length);
 for(const [rating,count] of Object.entries({Excellent:5,Good:4,Average:3,Poor:1})){
   const stars=p.locator('.card-stars[aria-label^="'+rating+'"]').first();
   assert.equal(await stars.locator('.bi-star-fill').count(),count);
   assert.equal(await stars.locator('.bi-star').count(),5-count);
 }
 assert.equal(await p.locator('.tile:has(.labels .s2) .card-stars').count(),0);
 const accents=()=>p.evaluate(()=>['.labels small','.badge-status','.section-name small','.bi-star-fill'].map(selector=>{
   const style=getComputedStyle(document.querySelector(selector));
   return style.backgroundImage+style.color;
 }));
 const initial=await accents();
 await p.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:'instant'}));
 const bottom=await p.evaluate(()=>scrollY);
 const libraryLink='footer a[href="index.html#collection"]';
 await p.click(libraryLink);
 await p.waitForFunction(start=>scrollY>700 && scrollY<start,bottom);
 await p.waitForFunction(()=>Math.abs(document.querySelector('#collection').getBoundingClientRect().top-92)<3);
 assert.equal(await p.evaluate(()=>location.hash),'#collection');
 await p.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:'instant'}));
 await p.click('.to-top');
 await p.waitForFunction(start=>scrollY>0 && scrollY<start,bottom);
 await p.waitForFunction(()=>scrollY===0);
 await p.click('summary[aria-label="Color settings"]');
 await p.click('[data-palette="1"]');
 await p.waitForTimeout(450);
 assert.equal(await p.inputValue('input[type=color]'),'#be9dff');
 assert((await accents()).every((v,i)=>v!==initial[i]));
 await p.click('.reset');
 assert.equal(await p.inputValue('input[type=color]'),'#adf474');
 await p.keyboard.press('Escape');
 for(const name of ['Status','Rating','Platform']){
   const icons=await p.locator('#'+name+'-list [role=option] i:first-child').evaluateAll(nodes=>nodes.map(n=>n.className));
   assert.equal(new Set(icons).size,icons.length);
 }
 await p.click('#Status');
 await p.click('#Status-list [value=Download]');
 assert.equal(await p.locator('.tile').count(),20);
 await p.click('#Status');
 await p.click('#Status-list [value=""]');
 await p.click('#Status');
 await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');
 assert.equal(await p.$eval('#Status',el=>el.value),'Playing');
 assert.equal(await p.locator('#Status .bi-play-circle').count(),1);
 await p.click('#Platform');
 await p.click('#Platform-list [value="PS4"]');
 await p.fill('[type=search]','no such title 987');
 await p.waitForSelector('.no-results');
 await p.click('.no-results button');
 assert.equal(await p.locator('.tile').count(),data.games.length);
 await p.click('#Rating');
 await p.keyboard.press('Escape');
 assert.equal(await p.getAttribute('#Rating','aria-expanded'),'false');
 await p.setViewportSize({width:375,height:810});
 await p.locator('#collection').evaluate(el=>el.scrollIntoView({behavior:'instant'}));
 await p.click('#Platform');
 await p.waitForTimeout(450);
 if(process.env.PREVIEW)await p.screenshot({path:'mobile-check.png'});
 assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
 await p.keyboard.press('Escape');
 await p.setViewportSize({width:1380,height:920});
 await p.fill('[type=search]','resident evil');assert.equal(await p.locator('.tile').count(),8);
 const tile=p.locator('.tile').first(), before=await tile.boundingBox();
 await p.locator('.series-toggle').first().click();
 await p.waitForTimeout(450);
 assert.equal((await tile.boundingBox()).height,before.height);
 await p.locator('.series a').first().click();await p.waitForSelector('.about');
 assert.equal(await p.locator('.game-crumbs [aria-current]').textContent(),await p.textContent('h1'));
 assert.equal(await p.locator('.related-card').count(),7);
 const firstId=new URL(p.url()).searchParams.get('id');
 const other=firstId==='re4classic'?'re5':'re4classic';
 assert.equal(await p.locator('.related-card img').first().getAttribute('src'),data.games.find(g=>g.id===other).cover);
 await p.locator('.related-card').first().click();
 await p.waitForSelector('.record');
 assert.equal(new URL(p.url()).searchParams.get('id'),other);
 assert.equal(new URL(p.url()).searchParams.get('user'),'ebi');
 if(process.env.DETAIL_PREVIEW){
   await p.waitForTimeout(600);
   await p.screenshot({path:'details-desktop.png',fullPage:true});
 }
 await p.goto(url+'game.html?id=gow');
 await p.waitForSelector('.about');
 assert.equal(await p.locator('.release-list [aria-current] span').textContent(),'God of War');
 assert((await p.textContent('.release-list')).includes('God of War Ragnarök'));
 assert.equal(await p.locator('.related-card').count(),2);
 await p.click('#mode');await p.click('a[href="stats.html"]');await p.waitForSelector('.numbers');
 assert.equal(await p.getAttribute('html','data-theme'),'light');
 assert.equal(await p.locator('.crumbs a').textContent(),' Home');
 assert.equal(await p.locator('.numbers article:has-text("Download") strong').textContent(),'20');
 const finished=data.library.filter(r=>r.userId==='ebi'&&r.status==='Completed'&&r.finishedAt);
 const points=()=>p.locator('.plot .point').allTextContents();
 assert.equal(Number((await points()).at(-1)),finished.length);
 await p.click('.period button:last-child');
 assert.equal((await points()).reduce((n,v)=>n+Number(v),0),finished.length);
 await p.click('.period button:first-child');
 await p.waitForTimeout(550);
 if(process.env.STATS_PREVIEW)await p.screenshot({path:'stats-check.png',fullPage:true});
 await p.click(libraryLink);
 await p.waitForSelector('#collection');
 await p.waitForFunction(()=>scrollY>0 && scrollY<290);
 await p.waitForFunction(()=>Math.abs(document.querySelector('#collection').getBoundingClientRect().top-92)<3);
 await p.goto(url+'stats.html');
 data.library=['Playing','Playing','Completed','Not Started','Dropped'].map((status,i)=>({userId:'ebi',gameId:data.games[i].id,status,platform:'PS4',rating:i===2?'Good':null,finishedAt:i===2?'2023-01-01':null}));
 data.library.push({userId:'dobby',gameId:'crash',status:'Playing',platform:'PS4'});
 await p.route('**/db/users/*.json',r=>{
   const userId=r.request().url().split('/').pop().split('.')[0];
   return r.fulfill({json:{userId,library:data.library.filter(row=>row.userId===userId)}});
 });
 await p.reload();await p.waitForSelector('.numbers');assert.equal(await p.locator('.numbers strong').first().textContent(),'5');
 await p.goto(url);await p.click('[aria-label="Next slide"]');assert.equal(await p.textContent('h1'),data.games[1].title);
 await p.click('#pause');
 await p.mouse.move(2,2);
 const timer=()=>p.evaluate(()=>document.querySelector('#pause circle').getAnimations()[0].currentTime);
 await p.waitForTimeout(100);
 const stopped=await timer();
 await p.waitForTimeout(250);
 assert.equal(await timer(),stopped);
 await p.click('#pause');await p.mouse.move(2,2);await p.waitForTimeout(250);
 assert((await timer())>stopped);
 await p.evaluate(()=>{document.querySelector('#pause circle').getAnimations()[0].currentTime=6400});
 await p.waitForFunction(()=>document.querySelector('h1').textContent==='God of War');
 await p.click('header details:last-child summary');await p.click('[data-user=dobby]');
 assert((await p.textContent('h1')).includes('Crash'));
 await p.setViewportSize({width:375,height:810});
 for(const path of ['index.html','stats.html','game.html?id=spider','game.html?id=missing']){
  await p.goto(url+path);await p.waitForSelector('h1');
  assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),path);
  if(path.includes('spider')){
    await p.locator('.related-card').scrollIntoViewIfNeeded();
    await p.waitForTimeout(500);
    assert(await p.locator('.related-card img').evaluate(img=>img.naturalWidth>0));
    await p.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await p.waitForTimeout(150);
    if(process.env.DETAIL_PREVIEW)await p.screenshot({path:'details-mobile.png',fullPage:true});
  }
 }
 await p.unroute('**/db/users/*.json');
 const original=JSON.parse(fs.readFileSync('db/games.json'));
 const requests=[];
 p.on('request',r=>requests.push([r.method(),r.url()]));
 await p.click('header details:last-child summary');
 await p.click('header .menu a[href="admin.html"]');
 const switchUser=async id=>{
   await p.click('header details:last-child summary');
   await p.click('[data-user="'+id+'"]');
 };
 assert.equal(await p.locator('#catalog-export,[data-profile]').count(),0);
 await switchUser('ebi');
 const row=p.locator('[data-id="gow"]');
 await row.waitFor();
 assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
 await p.setViewportSize({width:1380,height:900});
 if(process.env.EDITOR_PREVIEW){
   await p.waitForTimeout(600);
   await p.screenshot({path:'editor-preview.png'});
 }
 const download=async(id='ebi')=>{
   const pending=p.waitForEvent('download');
   await p.click('#export');
   const file=await pending;
   assert(file.suggestedFilename().startsWith(id+'-export-'));
   return JSON.parse(fs.readFileSync(await file.path()));
 };
 assert.deepEqual(await download(),profile('ebi'));
 await switchUser('gust');
 assert.deepEqual(await download('gust'),profile('gust'));
 await switchUser('ebi');
 const choose=async (entry,field,value)=>{
   await entry.locator('[data-field='+field+']').click();
   await entry.locator('[role=option][value="'+value+'"]:visible').click();
 };
 assert.equal(await p.locator('#entries .editor-row').count(),10);
 const setSize=n=>choose(p.locator('.size-picker'),'rows',String(n));
 for(const n of [5,20,50,1]){
   await setSize(n);
   assert.equal(await p.locator('#entries .editor-row').count(),Math.min(n,data.games.length));
 }
 await p.click('[aria-label="Last page"]');
 assert.equal(await p.textContent('.editor-pages [aria-current]'),String(data.games.length));
 await p.click('[aria-label="Previous page"]');
 await p.click('[aria-label="Previous page"]');
 assert.deepEqual(await p.locator('[data-page-number]').allTextContents(),[3,2,1].map(i=>String(data.games.length-i)));
 assert.equal(await p.locator('.editor-pages span').count(),2);
 await p.setViewportSize({width:375,height:810});
 assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
 await p.click('[aria-label="First page"]');
 await p.setViewportSize({width:1380,height:900});
 await setSize(10);
 assert(await row.locator('[data-undo]').isDisabled());
 await row.locator('[data-platform-choice=PC]').click();
 assert.equal(await row.locator('[data-platform-choice][aria-pressed=true]').count(),2);
 await p.click('[data-page-number="2"]');
 assert.equal(await p.locator('#entries .editor-row').count(),10);
 await p.click('[data-page-number="1"]');
 assert.equal(await row.locator('[data-platform-choice][aria-pressed=true]').count(),2);
 await row.locator('[data-undo]').click();
 // Same browser origin, separate tabs: verify previews without any file export.
 const openTab=async path=>{
   const tab=await p.context().newPage();
   tab.setDefaultTimeout(5000);
   tab.on('pageerror',e=>errors.push(e.message));
   await tab.goto(url+path);
   await tab.waitForSelector('h1');
   return tab;
 };
 const [home,detail,stats,otherTab]=await Promise.all([
   openTab('index.html?user=ebi'),openTab('game.html?user=ebi&id=gow'),
   openTab('stats.html?user=ebi'),openTab('game.html?user=dobby&id=gow')
 ]);
 await home.setViewportSize({width:375,height:810});
 const completed=Number(await stats.locator('.numbers strong').nth(2).textContent());
 const otherInfo=await otherTab.textContent('.record');
 await p.bringToFront();
 await choose(row,'status','Completed');
 for(const tab of [p,home,detail,stats])await tab.waitForSelector('.draft-badge:visible');
 assert.equal(await otherTab.locator('.draft-badge:visible').count(),0);
 assert.equal(await otherTab.textContent('.record'),otherInfo);
 assert.equal(await detail.textContent('.record .badge-status'),'Completed');
 assert.equal(Number(await stats.locator('.numbers strong').nth(2).textContent()),completed+1);
 assert.equal(await home.locator('.tile:has(a[href*="id=gow"]) .labels .badge-status').first().textContent(),'Completed');
 assert.notEqual(await home.textContent('h1'),'God of War');
 assert(await home.evaluate(()=>document.body.scrollWidth<=innerWidth));
 await p.click('#reset-draft');await p.click('#confirm-reset');
 for(const tab of [p,home,detail,stats])await tab.waitForSelector('.draft-badge',{state:'hidden'});
 assert.equal(await detail.textContent('.record .badge-status'),'Playing');
 assert.equal(Number(await stats.locator('.numbers strong').nth(2).textContent()),completed);
 await choose(row,'status','Completed');

 await row.locator('[data-field=finishedAt]').click();
 await p.fill('#year-field','2024');
 await p.keyboard.press('Enter');
 const goToMonth=async target=>{
   for(let i=0;i<12&&await p.textContent('#month-name')!==target;i++)await p.click('[data-action=prev]');
 };
 await goToMonth('February');
 await p.fill('#year-field','2024');await p.keyboard.press('Enter');
 await p.click('[data-date="2024-02-29"]');
 assert((await row.locator('.date-control').textContent()).includes('2024-02-29'));
 await row.locator('.date-control').click();
 await p.click('[data-action=clear]');
 await row.locator('.date-control').click();
 await goToMonth('March');
 await p.fill('#year-field','2025');await p.keyboard.press('Enter');
 if(process.env.EDITOR_PREVIEW){
   await p.waitForTimeout(420);
   await p.screenshot({path:'calendar-preview.png'});
 }
 await p.click('[data-date="2025-03-21"]');
 await row.locator('[data-rating=Fair]').click();
 assert.equal(await row.locator('.bi-star-fill').count(),2);
 await p.click('#Rating');
 await p.click('#Rating-list [value=Fair]');
 assert.equal(await p.locator('#entries .editor-row:visible').count(),1);
 await p.click('#Rating');
 await p.click('#Rating-list [value=""]');
 await switchUser('dobby');
 assert.deepEqual(await download('dobby'),profile('dobby'));
 assert(!(await p.textContent('#notice')).includes('Pending exports'));
 await row.locator('[data-platform-choice=PS4]').click();
 await p.reload();await row.waitFor();
 assert.equal(await row.locator('[data-platform-choice][aria-pressed=true]').count(),2);
 await p.click('#reset-draft');await p.click('#cancel-reset');
 assert.equal(await row.locator('[data-platform-choice][aria-pressed=true]').count(),2);
 await p.click('#reset-draft');await p.click('#confirm-reset');
 await p.reload();await row.waitFor();
 assert.deepEqual(await download('dobby'),profile('dobby'));
 await switchUser('ebi');
 const expected=profile('ebi');
 Object.assign(expected.library.find(r=>r.gameId==='gow'),{status:'Completed',rating:'Fair',finishedAt:'2025-03-21'});
 assert.deepEqual(await download(),expected);
 const fair=home.locator('.card-stars[aria-label^="Fair"]').first();
 assert.equal(await fair.locator('.bi-star-fill').count(),2);
 assert.equal(await fair.locator('.bi-star').count(),3);
 await detail.reload();
 await detail.waitForSelector('.draft-badge:visible');
 assert.equal(await detail.locator('.record .bi-star-fill').count(),2);
 await row.locator('[data-undo]').click();
 assert.deepEqual(await download(),profile('ebi'));
 await row.locator('[data-edit]').click();
 assert.equal(await p.inputValue('#new-game [name=title]'),'God of War');
 assert.deepEqual(await p.locator('#new-game [name=platform]:checked').evaluateAll(nodes=>nodes.map(n=>n.value)),['PS4']);
 await p.check('#new-game [value=PS5]');
 await p.fill('#new-game [name=title]','Edited title');
 await p.click('#new-game [type=submit]');
 await p.reload();await row.waitFor();
 assert.equal(await row.locator('strong').textContent(),'Edited title');
 assert.deepEqual(await row.locator('[data-platform-choice][aria-pressed=true]').allTextContents(),['PS4','PS5']);
 await row.locator('[data-platform-choice=PS4]').click();
 await row.locator('[data-edit]').click();
 assert.deepEqual(await p.locator('#new-game [name=platform]:checked').evaluateAll(nodes=>nodes.map(n=>n.value)),['PS5']);
 await p.keyboard.press('Escape');
 assert(await row.locator('.row-actions button').evaluateAll(nodes=>nodes.length===3&&nodes.every(n=>n.offsetWidth===n.offsetHeight)));
 assert.deepEqual((await download()).editedGames,[{id:'gow',title:'Edited title'}]);
 await detail.reload();await detail.waitForSelector('h1');
 assert.equal(await detail.textContent('h1'),'Edited title');
 assert.equal(await otherTab.textContent('h1'),'God of War');
 const undo=row.locator('[data-undo]');
 assert(await undo.isEnabled());
 await undo.click();
 assert(await undo.isDisabled());
 assert.deepEqual(await download(),profile('ebi'));
 await row.locator('[data-edit]').click();
 assert.equal(await p.inputValue('#new-game [name=title]'),'God of War');
 await p.fill('#new-game [name=description]','Only the description changed');
 await p.click('#new-game [type=submit]');
 assert(await undo.isEnabled());
 await undo.click();
 await choose(row,'status','Unassigned');
 await undo.click();
 assert.deepEqual(await download(),profile('ebi'));
 await p.reload();await row.waitFor();
 assert(await undo.isDisabled());
 assert.equal(await row.locator('strong').textContent(),'God of War');
 await p.click('#add-game');
 await p.click('#new-game [type=submit]');
 assert(await p.locator('#new-game [aria-invalid=true]').count());
 await p.fill('[name=developer]','Studio');
 await p.fill('[name=description]','Example');
 await p.click('[name=year]');
 await p.click('.year-grid [aria-pressed=true]');
 await p.fill('input[name=title]','Sample title');
 await p.fill('input[name=genres]','Action, Adventure');
 await p.click('dialog [type=submit]');
 await choose(p.locator('[data-id=sample-title]'),'status','Playing');
 await p.reload();
 await p.waitForSelector('[data-id=sample-title]');
 await home.waitForSelector('.tile a[href*="id=sample-title"]');
 await p.click('[data-id=sample-title] [data-edit]');
 await p.fill('#new-game [name=title]','Updated sample');
 await p.click('#new-game [type=submit]');
 const added=await download();
 assert.equal(added.customGames[0].title,'Updated sample');
 await p.evaluate(()=>{
   const key='games:editor:'+location.pathname+':ebi';
   const saved=JSON.parse(localStorage.getItem(key));
   saved.expires=Date.now()+850;
   localStorage.setItem(key,JSON.stringify(saved));
 });
 for(const tab of [p,home,detail,stats])await tab.waitForSelector('.draft-badge',{state:'hidden'});
 assert.equal(await p.locator('[data-id=sample-title]').count(),0);
 assert.equal(await home.locator('.tile a[href*="id=sample-title"]').count(),0);
 // Import uses the file's profile, never the filename or currently open user.
 const importFile=async value=>{
   const chooser=p.waitForEvent('filechooser');
   await p.click('#import');
   await (await chooser).setFiles({name:'example.json',mimeType:'application/json',
     buffer:Buffer.from(typeof value==='string'?value:JSON.stringify(value))});
   await p.waitForSelector('#import-dialog[open]');
   await p.waitForFunction(()=>!document.querySelector('#import-message').textContent.startsWith('Checking file'));
 };
 await switchUser('dobby');
 await importFile(added);
 assert.equal(await p.textContent('#import-summary strong'),'ebi');
 await p.click('#cancel-import');
 assert.equal(await p.locator('.draft-badge:visible').count(),0);
 await importFile(added);
 await p.click('#confirm-import');
 await home.waitForSelector('.tile a[href*="id=sample-title"]');
 assert.equal(await otherTab.locator('.draft-badge:visible').count(),0);
 await p.reload();await p.waitForSelector('.draft-badge:visible');
 assert.deepEqual(await download(),added);
 for(const invalid of ['{oops', {...added,userId:'missing'}, {...added,library:[...added.library,added.library[0]]}]){
   await importFile(invalid);
   assert(await p.isDisabled('#confirm-import'));
   await p.click('#cancel-import');
 }
 await importFile(profile('ebi'));
 assert((await p.textContent('#import-message')).includes('replaces'));
 await p.click('#cancel-import');
 assert.deepEqual(await download(),added);
 await p.click('#reset-draft');await p.click('#confirm-reset');
 await home.waitForSelector('.draft-badge',{state:'hidden'});
 assert.deepEqual(await download(),profile('ebi'));
 for(const tab of [home,detail,stats,otherTab])await tab.close();
 assert.equal(added.userId,'ebi');
 assert(!added.games);
 assert.equal(added.customGames[0].id,'sample-title');
 assert.equal(added.customGames[0].cover,'Image/default-game.svg');
 await row.locator('[data-delete]').click();
 await p.click('#delete-game [value=delete]');
 await p.reload();await p.waitForSelector('#entries .editor-row');
 assert.deepEqual((await download()).hiddenGames,['gow']);
 await p.click('#reset-draft');await p.click('#confirm-reset');
 await row.waitFor();
 await p.route('**/db/users/ebi.json',r=>r.fulfill({json:added}));
 await p.goto(url+'index.html?user=ebi');
 await p.waitForSelector('.tile');
 assert.equal(await p.locator('.tile').count(),original.games.length+1);
 await switchUser('dobby');
 assert.equal(await p.locator('.tile').count(),original.games.length);
 assert.equal(added.library.at(-1).gameId,'sample-title');
 assert.deepEqual(JSON.parse(fs.readFileSync('db/games.json')),original);
 assert(requests.every(([method,path])=>method==='GET'&&(path.startsWith(url)||path.startsWith('blob:'))));
 assert.deepEqual(errors,[]);console.log('PASS');
 }finally{await b.close()}
}
server.listen(0,'127.0.0.1',()=>test().finally(()=>server.close()));
