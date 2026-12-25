// End-to-end check: grab the canvas pixels from the page and read them with ZXing.
const { chromium } = require('playwright');
const { readBarcodes, prepareZXingModule } = require('zxing-wasm/reader');
const file = require('fs').readFileSync(require.resolve('zxing-wasm/reader/zxing_reader.wasm'));
prepareZXingModule({ overrides: { wasmBinary: file.buffer.slice(file.byteOffset, file.byteOffset + file.length) } });
const decode = async (data, width, height) => { const [r] = await readBarcodes({ data, width, height }, { formats: ['QRCode'], maxNumberOfSymbols: 1 }); return r && r.isValid ? Buffer.from(r.bytes).toString('utf8') : null; };
const grab = p => p.evaluate(()=>{const src=document.querySelector('canvas');const c=document.createElement('canvas');c.width=c.height=Math.min(src.width,640);const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(src,0,0,c.width,c.height);const d=c.getContext('2d').getImageData(0,0,c.width,c.height);return {w:c.width,h:c.height,b:btoa(Array.from(new Uint8Array(d.data.buffer),x=>String.fromCharCode(x)).join(''))}});
const read = async p => {const {w,h,b}=await grab(p);return decode(new Uint8ClampedArray(Buffer.from(b,'base64')),w,h)};
const status = p => p.locator('[role=status]').first().innerText().then(t=>t.replace(/\n+/g,' | '));
(async()=>{
 const b = await chromium.launch(); let bad=0; const ok=(n,c,x='')=>{ if(!c)bad++; console.log(c?'ok  ':'FAIL',n,x); };
 await Promise.all([1,1.25,2].map(async dpr=>{
  const ctx=await b.newContext({viewport:{width:1366,height:768},deviceScaleFactor:dpr}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto('http://localhost:4173/'); await p.waitForTimeout(500);
  ok(`dpr${dpr} opens in English`,(await p.evaluate(()=>document.documentElement.lang+document.title))==='enQR Code X-Ray');
  await p.getByRole('button',{name:'Русский'}).click(); await p.reload(); await p.waitForTimeout(500); ok(`dpr${dpr} language choice survives a reload`,(await p.evaluate(()=>document.documentElement.lang))==='ru');
  { const s0=await status(p); ok(`dpr${dpr} opens intact and scans`,s0.startsWith('ЧИТАЕТСЯ')&&s0.includes(': 0 из 14')&&(await read(p))==='HELLO QR',s0);
   await p.getByRole('button',{name:'Стереть середину'}).click(); await p.waitForTimeout(120); const s1=await status(p); ok(`dpr${dpr} erased middle scans`,s1.startsWith('ЧИТАЕТСЯ')&&s1.includes(': 8 из 14')&&(await p.getByRole('button',{name:'Стереть середину'}).count())===0,s1);
   await p.locator('#stand').getByRole('button',{name:'Вернуть целый код'}).click(); await p.waitForTimeout(120); ok(`dpr${dpr} the code is intact again`,(await status(p)).includes(': 0 из 14')); }
  await p.getByRole('radio',{name:/Рентген/}).click(); await p.waitForTimeout(120); ok(`dpr${dpr} the code is intact in the X-ray`,(await status(p)).includes(': 0 из 14'));
  for(const t of ['HELLO QR','https://example.com/demo','Сотри меня']){
   await p.getByRole('button',{name:t,exact:true}).click();
   for(const l of ['L','M','Q','H']){
    await p.getByRole('radio',{name:new RegExp('^'+l)}).first().click(); await p.waitForTimeout(120);
    const x=await read(p); const vis=(await status(p)).includes('ЧИТАЕТСЯ — «'+t+'»');
    if(!(x===t&&vis)) ok(`dpr${dpr} ${t} ${l}`,false,JSON.stringify([x,vis]));
   }
  }
  ok(`dpr${dpr}: 12 codes scan from the canvas in the X-ray`,true);
  // breaking
  await p.getByRole('button',{name:'HELLO QR',exact:true}).click();
  await p.getByRole('radio',{name:/Сломай/}).click(); const drag=async(x0,y0,x1,y1)=>{const cv=p.locator('canvas').first();await cv.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));const bx=await cv.boundingBox();await p.mouse.move(bx.x+bx.width*x0,bx.y+bx.height*y0);await p.mouse.down();await p.mouse.move(bx.x+bx.width*x1,bx.y+bx.height*y1,{steps:12});await p.mouse.up();await p.waitForTimeout(100)};
  await p.getByRole('button',{name:/Стереть середину/}).click(); await p.waitForTimeout(100);
  let s=await status(p); ok(`dpr${dpr} logo at H`,s.startsWith('ЧИТАЕТСЯ')&&(await read(p))==='HELLO QR',s);
  await p.getByRole('radio',{name:/^L/}).first().click(); await p.waitForTimeout(100); s=await status(p); ok(`dpr${dpr} the same logo at L`,s.startsWith('НЕ ЧИТАЕТСЯ'),s);
  await p.getByRole('radio',{name:/^H/}).first().click();
  await p.locator('#stand').getByRole('button',{name:'Вернуть целый код'}).click(); await p.waitForTimeout(100); s=await status(p); ok(`dpr${dpr} restore`,s.includes(' 0 из 14')&&s.startsWith('ЧИТАЕТСЯ'));
  await drag(.17,.17,.32,.32); s=await status(p); ok(`dpr${dpr} eye erased`,s.startsWith('НЕ ЧИТАЕТСЯ')&&s.includes('левый верхний'),s);
  await p.getByRole('button',{name:/Отменить/}).click(); await p.waitForTimeout(100); s=await status(p); ok(`dpr${dpr} undo`,s.startsWith('ЧИТАЕТСЯ'));
  await p.getByRole('radio',{name:/Инверсия/}).click(); for(const y of [.45,.52,.59]) await drag(.35,y,.86,y); s=await status(p); ok(`dpr${dpr} flipped bits beyond the limit`,s.startsWith('НЕ ЧИТАЕТСЯ')&&s.includes('запаса'),s);
  // build to the end
  await p.getByRole('radio',{name:/Собери/}).click(); await p.getByRole('radio',{name:'2×',exact:true}).click(); await p.waitForTimeout(8500); s=await status(p); ok(`dpr${dpr} the build reaches the end`,s.startsWith('ЧИТАЕТСЯ')&&(await read(p))==='HELLO QR',s);
  // section 06
  const status06=async()=>(await p.locator('#sabotage [role=status]').innerText()).split('\n')[0];
  const verdict=async id=>{const btn=p.locator(`[data-attack="${id}"]`);await btn.click();await p.waitForTimeout(120);return (await btn.locator('xpath=following-sibling::span').innerText())+' / '+await status06()};
  const v=[]; for(const id of ['logo','eye','format1','format2','quiet']) v.push(await verdict(id));
  ok(`dpr${dpr} sabotage`,v.map(x=>x.startsWith('Выжил')&&x.includes('/ ЧИТАЕТСЯ')?1:x.startsWith('Сломан')&&x.includes('/ НЕ ЧИТАЕТСЯ')?0:'?').join('')==='10100',v.join(' ; '));
  const quiet=p.locator('[data-attack="quiet"]'); const undo=await quiet.innerText(); await quiet.click(); await p.waitForTimeout(120); ok(`dpr${dpr} the same button repairs the code`,undo==='Вернуть как было'&&(await status06()).startsWith('ЧИТАЕТСЯ')&&(await quiet.innerText()).includes('тихую зону'),undo+' / '+await status06());
  // barcode and letters
  await p.getByRole('button',{name:/Цифра 5:/}).click(); ok(`dpr${dpr} the check digit catches an error`,(await p.locator('#barcode [role=status]').innerText())==='Ошибка замечена');
  const sc=[]; for(const n of ['Без царапины','По горизонтали','По вертикали']){ await p.getByRole('radio',{name:n}).click(); await p.waitForTimeout(80); sc.push((await p.locator('#barcode').getByText(/^(Читается|Не читается)$/).allInnerTexts()).map(t=>t==='Читается'?1:0).join('')); }
  ok(`dpr${dpr} scratches`,sc.join()==='11,11,01',sc.join());
  await p.getByRole('button',{name:/Байт 1, число 1:/}).click(); ok(`dpr${dpr} H → I`,(await p.locator('#letters').innerText()).includes('64 + 8 + 1 = 73'));
  // spare: one loss is found, the second is not
  const sp=p.locator('#reed-solomon [role=status]').first(); const s1=await sp.innerText(); await p.getByRole('button',{name:/^Число 7/}).click(); ok(`dpr${dpr} sum`,s1.includes('= 3')&&(await sp.innerText()).includes('не узнать'));
  // engineering details are visible without a click and have no checkbox
  const eng=await p.evaluate(()=>[...document.querySelectorAll('main > section')].filter(s=>s.id&&![...s.querySelectorAll('aside')].some(a=>a.innerText.startsWith('Инженерные подробности')&&a.offsetHeight>0)).map(s=>s.id)); ok(`dpr${dpr} engineering details are visible in every section`,eng.filter(id=>id!=='sources').length===0&&(await p.getByRole('checkbox').count())===2,eng.join());
  // section 05: clicks on the canvas
  await p.getByRole('button',{name:'Вернуть все'}).click(); const rs=p.locator('#reed-solomon canvas'); await rs.scrollIntoViewIfNeeded(); const r=await rs.boundingBox(); const got=[];
  for(const x of [1,3,4,6,7]){ await p.mouse.click(r.x+34+(x-.5)/7*(r.width-46), r.y+r.height/2); got.push((await p.locator('#reed-solomon [role=status]').last().innerText()).split('\n')[0]); }
  ok(`dpr${dpr} parabola: survives 4 erased points, the 5th breaks it`,got.slice(0,4).every(t=>t==='Парабола восстановлена')&&got[4]==='Парабола потеряна',got.join(','));
  // style: every look and its verdict, the curtain and the settings
  const st=p.locator('#style'), vs=async()=>{await p.waitForTimeout(160);return (await st.locator('[role=status]').innerText()).startsWith('ЧИТАЕТСЯ')?1:0};
  const looks=st.getByRole('group',{name:'Готовые образы'}).getByRole('button'); const got2=[]; for(let i=0;i<await looks.count();i++){await looks.nth(i).click();got2.push(await vs());}
  ok(`dpr${dpr} looks: poster, classic, confetti, lemon, rain, peas, night, big logo`,got2.join('')==='11101010',got2.join(''));
  const cur=st.getByRole('slider',{name:/Шторка/}); await cur.focus(); await p.keyboard.press('End'); const c1=await cur.getAttribute('aria-valuenow'); await cur.evaluate(e=>e.parentElement.scrollIntoView({block:'center',behavior:'instant'})); const cb=await cur.locator('xpath=..').boundingBox(); await p.mouse.move(cb.x+cb.width-3,cb.y+cb.height/2); await p.mouse.down(); await p.mouse.move(cb.x+cb.width*.3,cb.y+cb.height/2+20,{steps:4}); await p.mouse.up(); const c2=await cur.getAttribute('aria-valuenow'); ok(`dpr${dpr} the curtain moves with the keyboard and the mouse`,c1==='100'&&Math.abs(c2-30)<=1,c1+' '+c2);
  const set=[]; await looks.nth(1).click(); await st.getByRole('checkbox').check(); set.push(await vs()); await st.getByRole('checkbox').uncheck(); await st.getByRole('slider',{name:'Размер логотипа'}).fill('28'); set.push(await vs()); await st.getByRole('radio',{name:'L',exact:true}).click(); set.push(await vs()); const own=await st.locator('h3').first().innerText();
  const [file]=await Promise.all([p.waitForEvent('download'),st.getByRole('button',{name:'Скачать PNG'}).click()]);
  ok(`dpr${dpr} own look: square eyes from cells, logo at H, logo at L`,set.join('')==='110'&&own==='Твой вариант'&&file.suggestedFilename()==='qr-code.png',set.join('')+' '+own);
  // navigation
  const nav=p.getByRole('navigation'); const nv=[]; for(const id of ['stand','barcode','letters','snake','masks','reed-solomon','sabotage','style','limits','sources']){ await nav.locator(`a[href="#${id}"]`).click(); await p.evaluate(()=>new Promise(r=>{let y=-1,n=0;const f=()=>{n=scrollY===y?n+1:0;y=scrollY;n>6?r():requestAnimationFrame(f)};requestAnimationFrame(f)})); const o=await p.evaluate(i=>({top:Math.round(document.getElementById(i).getBoundingClientRect().top),cur:document.querySelector('nav [aria-current]').getAttribute('href')}),id); if(!(o.top>=44&&o.top<120&&o.cur==='#'+id)) nv.push(id+JSON.stringify(o)); } ok(`dpr${dpr} navigation`,nv.length===0,nv.join());
  const src=await p.evaluate(()=>{const list=[...document.querySelectorAll('#sources ol a')].map(a=>a.href); const seen=new Set(); const bad=[]; for(const a of document.querySelectorAll('.cite')){ const n=+a.textContent; seen.add(n); if(a.href!==list[n-1]) bad.push(n); } return {n:list.length,bad,unused:list.map((_,i)=>i+1).filter(i=>!seen.has(i))}});
  ok(`dpr${dpr} sources match their numbers`,src.n>30&&!src.bad.length&&src.unused.length<=1,JSON.stringify(src));
  // English: not a single Cyrillic letter
  await p.getByRole('button',{name:'English'}).click(); await p.waitForTimeout(200);
  const cyr=()=>p.evaluate(()=>{const out=[];const re=/[а-яё]/i;const seen=(s,w)=>{if(s&&re.test(s))out.push(w+': '+s.trim().slice(0,60))};const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(w.nextNode())if(!['SCRIPT','STYLE'].includes(w.currentNode.parentElement.tagName))seen(w.currentNode.data,'text');for(const e of document.querySelectorAll('*'))for(const a of ['aria-label','title','placeholder','alt','aria-description'])if(e.getAttribute(a)!=='Русский')seen(e.getAttribute(a),a);seen(document.title,'title');return out});
  let left=[]; for(const m of [/Break it/,/X-ray/,/Build it/]){ await p.locator('#stand').getByRole('radio',{name:m}).click(); await p.waitForTimeout(150); left.push(...await cyr()); }
  ok(`dpr${dpr} English without Cyrillic`,left.length===0&&(await p.evaluate(()=>document.documentElement.lang))==='en',[...new Set(left)].slice(0,8).join(' | '));
  ok(`dpr${dpr} no JS errors`,errs.length===0,errs.join());
  await ctx.close();
 }));

 // smoothness: version 6, a continuous stroke and the build
 { const p=await b.newPage({viewport:{width:1440,height:900}}); await p.goto('http://localhost:4173/'); await p.getByRole('button',{name:'Русский'}).click(); await p.fill('#message','Съешь ещё этих мягких французс'.slice(0,29)); await p.waitForTimeout(300);
  const fps=()=>p.evaluate(()=>new Promise(r=>{const d=[];let l=performance.now();const t0=l;const f=n=>{const now=performance.now();d.push(now-l);l=now;now-t0<2000?requestAnimationFrame(f):r({fps:Math.round(d.length/2),p95:+d.sort((a,b)=>a-b)[Math.floor(d.length*.95)].toFixed(1)})};requestAnimationFrame(f)}));
  await p.getByRole('radio',{name:/Собери/}).click(); await p.waitForTimeout(2800); console.log('build V6',await fps());
  await p.getByRole('radio',{name:/Сломай/}).click(); await p.locator('canvas').first().evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'})); const bx=await p.locator('canvas').first().boundingBox(); await p.mouse.move(bx.x+200,bx.y+200); await p.mouse.down();
  const m=fps(); for(let i=0;i<110;i++){await p.mouse.move(bx.x+200+i*2,bx.y+250+Math.sin(i/6)*60); await p.waitForTimeout(12);} console.log('stroke V6',await m); await p.mouse.up();
 }
 if(bad)process.exitCode=1; console.log(bad?'FAILED '+bad:'ALL OK'); await b.close();
})();
