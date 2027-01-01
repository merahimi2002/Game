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
 const catalog=JSON.parse(fs.readFileSync('db/recommendations.json'));
 assert.equal(catalog.length,100);
 assert.equal(new Set(catalog.map(g=>g.id)).size,100);
 assert(catalog.every(g=>g.year>=2010&&fs.existsSync(g.cover)));
 const base=fs.readFileSync('db/users/ebi.json','utf8');
 const visit=async(path,id='ebi')=>{
   await p.goto(url+path+'.html?user='+id);
   await p.waitForSelector('h1');
   assert(!await p.evaluate(()=>document.body.scrollWidth>innerWidth));
 };
 await visit('discover');
 await p.waitForSelector('#pool .pick');
 assert.equal(await p.textContent('#pool h2 small'),'100');
 await p.click('#Genre');
 await p.click('#Genre-list [value="Co-op"]');
 assert.equal(Number(await p.textContent('#pool h2 small')),catalog.filter(g=>g.genres.includes('Co-op')).length);
 await p.click('#Platform');
 await p.click('#Platform-list [value=PS5]');
 assert.equal(Number(await p.textContent('#pool h2 small')),catalog.filter(g=>g.genres.includes('Co-op')&&g.platforms.includes('PS5')).length);
 await p.click('#Genre');await p.click('#Genre-list [value=""]');
 await p.click('#Platform');await p.click('#Platform-list [value=""]');
 const picked=await p.getAttribute('.spotlight [data-add]','data-add');
 assert(await p.locator('.spotlight .eyebrow').textContent().then(v=>v.includes('match')));
 assert.equal(await p.locator('#queue .pick').count(),5);
 await p.click('.spotlight [data-hide]');
 assert.equal(await p.textContent('#pool h2 small'),'99');
 assert.notEqual(await p.getAttribute('.spotlight [data-add]','data-add'),picked);
 await p.click('#restore-picks');
 await p.fill('.discover-tools input','Split Fiction');
 await p.click('#pool [data-add]');
 await p.click('.add-pick [value=PS5]+span');
 await p.click('.add-pick [type=submit]');
 assert(await p.textContent('.add-pick [role=alert]'));
 await p.click('.add-pick [value=PC]+span');
 assert.equal(await p.$eval('#Status',el=>el.value),'Not Started');
 await p.click('#Status');
 await p.keyboard.press('Escape');
 assert(await p.isVisible('.add-pick'));
 await p.click('#Status');await p.keyboard.press('End');await p.keyboard.press('Enter');
 assert.equal(await p.$eval('#Status',el=>el.value),'Download');
 await p.click('.add-pick [type=submit]');
 await p.waitForSelector('.draft-badge:visible');
 await p.reload();await p.waitForSelector('#pool h2');
 assert.equal(await p.textContent('#pool h2 small'),'99');
 await p.fill('.discover-tools input','Split Fiction');
 assert.equal(await p.locator('#queue .pick').count(),1);
 assert.equal(await p.locator('#pool .pick').count(),0);
 await p.click('#queue a');
 await p.waitForSelector('.record');
 assert.equal(await p.textContent('.record .badge-status'),'Download');
 await visit('discover','dobby');
 assert.equal(await p.textContent('#pool h2 small'),'100');
 assert(!await p.isVisible('.draft-badge'));
 await visit('stats');
 await p.waitForSelector('.taste svg');
 assert.equal(await p.locator('.taste tspan').count(),6);
 await p.setViewportSize({width:375,height:820});
 await visit('stats');
 await visit('discover');
 await p.click('.spotlight [data-add]');
 assert(await p.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth));
 await p.keyboard.press('Escape');
 await visit('admin');
 await p.waitForSelector('[data-id=rec-2001120]');
 const pending=p.waitForEvent('download');
 await p.click('#export');
 const file=JSON.parse(fs.readFileSync(await (await pending).path()));
 assert.equal(file.customGames[0].id,'rec-2001120');
 assert.equal(file.library.at(-1).platform,'PC');
 await p.click('#reset-draft');await p.click('#confirm-reset');
 await visit('discover');
 assert.equal(await p.textContent('#pool h2 small'),'100');
 await p.route('**/db/users/ebi.json',r=>r.fulfill({json:{userId:'ebi',library:[]}}));
 await visit('discover');
 assert((await p.textContent('#rec-notice')).includes('Starter'));
 await visit('stats');
 assert.equal(await p.locator('.taste tspan').allTextContents().then(v=>v.join('')),'——————');
 for(const width of [320,375,768,1380]){
   await p.setViewportSize({width,height:880});
   await visit('discover','dobby');
   for(const name of ['Genre','Platform']){
     await p.click('#'+name);
     assert(await p.locator('#'+name+'-list').evaluate(el=>el.getBoundingClientRect().left>=0&&el.getBoundingClientRect().right<=innerWidth));
     await p.keyboard.press('Escape');
   }
   await p.waitForTimeout(550);
   if(process.env.PREVIEW)await p.screenshot({path:'discover-'+width+'.jpg'});
 }
 assert.equal(fs.readFileSync('db/users/ebi.json','utf8'),base);
 assert.deepEqual(errors,[]);console.log('PASS Discover');
 }finally{await b.close()}
}
server.listen(0,'127.0.0.1',()=>test().finally(()=>server.close()));
