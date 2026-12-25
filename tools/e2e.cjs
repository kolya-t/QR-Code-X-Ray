// End-to-end check: grab the canvas pixels from the page and read them with ZXing.
const { chromium, devices } = require('playwright');
const { readBarcodes, prepareZXingModule } = require('zxing-wasm/reader');
const file = require('fs').readFileSync(require.resolve('zxing-wasm/reader/zxing_reader.wasm'));
prepareZXingModule({ overrides: { wasmBinary: file.buffer.slice(file.byteOffset, file.byteOffset + file.length) } });
const decode = async (data, width, height) => { const [r] = await readBarcodes({ data, width, height }, { formats: ['QRCode'], maxNumberOfSymbols: 1 }); return r && r.isValid ? Buffer.from(r.bytes).toString('utf8') : null; };
const read = async (p,q) => {const {w,h,b}=await pixels(p,q);return decode(new Uint8ClampedArray(Buffer.from(b,'base64')),w,h)};
const pixels = (p,q) => p.evaluate(q=>{const src=document.querySelector(q);const c=document.createElement('canvas');c.width=c.height=Math.min(src.width,640);const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(src,0,0,c.width,c.height);const d=x.getImageData(0,0,c.width,c.height);return {w:c.width,h:c.height,b:btoa(Array.from(new Uint8Array(d.data.buffer),x=>String.fromCharCode(x)).join(''))}},q);
/** Smooth scrolling is over: until then a measured position is already out of date. */
const settled = p => p.evaluate(()=>new Promise(r=>{let y=-1,n=0;const f=()=>{n=scrollY===y?n+1:0;y=scrollY;n>6?r():requestAnimationFrame(f)};requestAnimationFrame(f)}));
const STAND = '[data-stand=break]';
const status = p => p.locator(STAND+' [role=status]').innerText().then(t=>t.replace(/\n+/g,' | '));
(async()=>{
 const b = await chromium.launch(); let bad=0; const ok=(n,c,x='')=>{ if(!c)bad++; console.log(c?'ok  ':'FAIL',n,x); };
 await Promise.all([1,1.25,2].map(async dpr=>{
  const ctx=await b.newContext({viewport:{width:1366,height:768},deviceScaleFactor:dpr}); const p=await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto('http://localhost:4173/'); await p.waitForTimeout(500);
  ok(`dpr${dpr} opens in English`,(await p.evaluate(()=>document.documentElement.lang+document.title))==='enQR Code X-Ray');
  await p.getByRole('button',{name:'Русский'}).click(); await p.reload(); await p.waitForTimeout(500); ok(`dpr${dpr} language choice survives a reload`,(await p.evaluate(()=>document.documentElement.lang))==='ru');
  // the style switch sits in the top bar and survives a reload
  const look=()=>p.evaluate(()=>document.documentElement.dataset.style); await p.getByRole('button',{name:'Чек',exact:true}).click(); const kept1=await look(); const focus=await p.evaluate(()=>document.activeElement.textContent); await p.reload(); await p.waitForTimeout(400); const kept2=await look(); await p.getByRole('button',{name:'Чертёж',exact:true}).click(); ok(`dpr${dpr} the style switch`,[kept1,focus,kept2,await look()].join()==='receipt,Чек,receipt,drawing',kept1+kept2+focus); await p.reload(); await p.waitForTimeout(400);
  // the first screen: the intro ends with a code that scans together with its marks
  const shot=async(q)=>{const bx=await p.locator(q).boundingBox();const [r]=await readBarcodes(new Blob([await p.screenshot({clip:{x:Math.max(0,bx.x-10),y:Math.max(0,bx.y-10),width:bx.width+20,height:bx.height+20}})]),{formats:['QRCode'],maxNumberOfSymbols:1});return r&&r.isValid?r.text:null};
  const again=p.getByRole('button',{name:'Показать ещё раз'}); await again.waitFor({timeout:12000}); const top='canvas[aria-label*="четыре части"]';
  ok(`dpr${dpr} the first screen scans`,(await read(p,top))==='HELLO QR'); await again.click(); await p.waitForTimeout(900); const tilted=await p.locator(top).evaluate(e=>getComputedStyle(e.parentElement).transform); await again.waitFor({timeout:12000}); ok(`dpr${dpr} the intro plays again`,tilted.startsWith('matrix3d'),tilted.slice(0,20));
  const st5=p.locator(STAND), level=l=>st5.getByRole('radio',{name:new RegExp('^'+l)}); const got=[];
  for(const [t,l] of [['Hi','H'],['https://example.com/demo','H'],['Сотри меня','L'],['Съешь ещё этих мягких французских булок','M']]){ await p.fill('#message',t); await level(l).click(); await p.evaluate(()=>scrollTo({top:0,behavior:'instant'})); /* over a label the mouse would dim the other parts */ await p.mouse.move(2,300); await p.waitForTimeout(250); const x=await shot(top); if(x!==t) got.push(t+' '+l+' → '+x); }
  ok(`dpr${dpr} the first screen scans with any text and with its marks`,!got.length,got.join('; '));
  // a long text lowers the level by itself, a text that does not fit leaves the old code
  await level('L').click(); await p.fill('#message','HELLO QR'); await level('H').click(); await p.fill('#message','x'.repeat(100)); await p.waitForTimeout(150); const auto=[await level('M').getAttribute('aria-checked'),await level('H').isDisabled(),await level('Q').isDisabled()]; await p.fill('#message','x'.repeat(135)); const note=await p.locator('#message-note').innerText(); await p.waitForTimeout(150); const kept=await read(p,STAND+' canvas'); await p.fill('#message','HELLO QR'); await p.waitForTimeout(150);
  ok(`dpr${dpr} long text`,auto.join()==='true,true,true'&&note.startsWith('Не помещается')&&kept==='x'.repeat(100)&&(await level('H').getAttribute('aria-checked'))==='true',auto.join()+' '+note);
  // section 03: the X-ray and the build
  const sn=p.locator('#snake'), h3=()=>sn.locator('h3').first().innerText(); const cell=async(r,c,want)=>{const cv=sn.locator('canvas');await cv.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));const bx=await cv.boundingBox();const u=Math.floor(bx.width*dpr/30)/dpr,o=(bx.width-u*30)/2+u*2.5;await p.mouse.move(bx.x+o+(c+.5)*u,bx.y+o+(r+.5)*u);await sn.locator('h3').first().filter({hasText:want}).waitFor({timeout:3000}).catch(()=>{});return h3()};
  await settled(p); const xr=[await h3(),await cell(3,3,'Левый верхний'),await cell(8,2,'копия 1'),await cell(24,24,'Тип записи'),await cell(12,0,'Запасной байт')]; await p.mouse.move(5,300); await p.waitForTimeout(60); await sn.getByRole('button',{name:/запас/}).click(); xr.push(await h3()); await sn.locator('canvas').focus(); await p.keyboard.press('ArrowUp'); xr.push(await sn.getByText(/^\d+, \d+$/).first().innerText());
  ok(`dpr${dpr} X-ray`,xr[0].includes('«H»')&&xr[1].includes('Левый верхний')&&xr[2].includes('копия 1')&&xr[3]==='Тип записи'&&xr[4].startsWith('Запасной байт')&&xr[5].startsWith('Запасной байт 1 '),xr.join(' ; '));
  // breaking: section 05
  const drag=async(q,x0,y0,x1,y1)=>{const cv=p.locator(q);await cv.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));const bx=await cv.boundingBox();await p.mouse.move(bx.x+bx.width*x0,bx.y+bx.height*y0);await p.mouse.down();await p.mouse.move(bx.x+bx.width*x1,bx.y+bx.height*y1,{steps:12});await p.mouse.up();await p.waitForTimeout(100)};
  const press=async n=>{await st5.getByRole('button',{name:n}).click();await p.waitForTimeout(120)}; const cv5=STAND+' canvas';
  for(const t of ['HELLO QR','https://example.com/demo','Сотри меня']) for(const l of ['L','M','Q','H']){ await p.fill('#message',t); await level(l).click(); await p.waitForTimeout(120); const x=await read(p,cv5); const vis=(await status(p)).includes('ЧИТАЕТСЯ — «'+t+'»'); if(!(x===t&&vis)) ok(`dpr${dpr} ${t} ${l}`,false,JSON.stringify([x,vis])); }
  await p.fill('#message','HELLO QR'); await p.waitForTimeout(150);
  let s=await status(p); ok(`dpr${dpr} the stand opens intact and scans`,s.startsWith('ЧИТАЕТСЯ')&&s.includes(': 0 из 14'),s);
  await press('Стереть середину'); s=await status(p); ok(`dpr${dpr} erased middle at H`,s.startsWith('ЧИТАЕТСЯ')&&s.includes(': 8 из 14')&&(await read(p,cv5))==='HELLO QR',s);
  await level('L').click(); await p.waitForTimeout(100); s=await status(p); ok(`dpr${dpr} the same hole at L`,s.startsWith('НЕ ЧИТАЕТСЯ')&&await st5.getByRole('button',{name:'Починить запасом'}).isDisabled(),s);
  await level('H').click(); await press('Починить запасом'); const fix=await st5.getByText(/^Байт \d+: на картинке/).innerText(); await st5.getByRole('button',{name:'Стереть середину'}).waitFor({timeout:12000}); s=await status(p); ok(`dpr${dpr} the spare rebuilds the code byte by byte`,/картинке \d+, по уцелевшим выходит \d+/.test(fix)&&s.includes(' 0 из 14')&&(await read(p,cv5))==='HELLO QR',fix);
  await drag(cv5,.17,.17,.32,.32); s=await status(p); ok(`dpr${dpr} eye erased`,s.startsWith('НЕ ЧИТАЕТСЯ')&&s.includes('левый верхний'),s);
  await press('Отменить'); s=await status(p); ok(`dpr${dpr} undo`,s.startsWith('ЧИТАЕТСЯ')&&s.includes(' 0 из 14'));
  await st5.getByRole('radio',{name:/Инверсия/}).click(); for(const y of [.45,.52,.59]) await drag(cv5,.35,y,.86,y); s=await status(p); ok(`dpr${dpr} flipped bits beyond the limit`,s.startsWith('НЕ ЧИТАЕТСЯ')&&s.includes('запаса'),s);
  { const again=s; for(const y of [.45,.52,.59]) await drag(cv5,.35,y,.86,y); const twice=await status(p); await st5.getByRole('radio',{name:'Вернуть клетки'}).click(); for(const y of [.45,.52,.59]) await drag(cv5,.35,y,.86,y); const back=await status(p); ok(`dpr${dpr} a second inversion changes nothing, the restoring brush brings the cells back`,twice===again&&back.includes(' 0 из 14')&&await st5.getByRole('button',{name:'Стереть середину'}).count()===1,back); await st5.getByRole('radio',{name:/Инверсия/}).click(); await drag(cv5,.35,.45,.86,.45); }
  await press('Вернуть целый код'); s=await status(p); ok(`dpr${dpr} restore`,s.includes(' 0 из 14')&&s.startsWith('ЧИТАЕТСЯ'));
  // the whole code flipped by hand: a negative scans, and its damage is counted against the negative
  await st5.getByRole('radio',{name:/Инверсия/}).click(); await st5.locator('input[type=range]').fill('7'); for(const y of [.05,.2,.35,.5,.65,.8,.95]) await drag(cv5,.02,y,.98,y); s=await status(p);
  ok(`dpr${dpr} a negative scans`,s.startsWith('ЧИТАЕТСЯ')&&s.includes(' 0 из 14')&&s.includes('негатив')&&(await read(p,cv5))==='HELLO QR',s);
  await st5.getByRole('radio',{name:'Вернуть клетки'}).click(); await st5.locator('input[type=range]').fill('3'); await drag(cv5,.45,.5,.6,.5); s=await status(p); const hurt=+s.match(/байт: (\d+)/)[1];
  await press('Починить запасом'); await st5.getByText('Все байты на месте').waitFor({timeout:12000}); await p.waitForTimeout(800); const healed=await status(p); ok(`dpr${dpr} the spare rebuilds a negative as a negative`,hurt>0&&hurt<15&&s.startsWith('ЧИТАЕТСЯ')&&healed.includes(' 0 из 14')&&healed.includes('негатив'),hurt+' '+healed); await press('Вернуть целый код');
  // build to the end
  await sn.getByRole('radio',{name:/Собери/}).click(); await sn.locator('canvas').evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'})); await sn.getByRole('radio',{name:'2×',exact:true}).click(); await sn.locator('[role=status]',{hasText:'ЧИТАЕТСЯ — «HELLO QR»'}).waitFor({timeout:14000}); ok(`dpr${dpr} the build reaches the end`,(await read(p,'#snake canvas'))==='HELLO QR'); await sn.getByRole('radio',{name:/Рентген/}).click();
  // section 06
  const status06=async()=>(await p.locator('#sabotage [role=status]').innerText()).split('\n')[0];
  const verdict=async id=>{const btn=p.locator(`[data-attack="${id}"]`);await btn.click();await p.waitForTimeout(120);return (await btn.locator('xpath=following-sibling::span').innerText())+' / '+await status06()};
  const v=[]; for(const id of ['logo','eye','format1','format2','quiet']) v.push(await verdict(id));
  ok(`dpr${dpr} sabotage`,v.map(x=>x.startsWith('Выжил')&&x.includes('/ ЧИТАЕТСЯ')?1:x.startsWith('Сломан')&&x.includes('/ НЕ ЧИТАЕТСЯ')?0:'?').join('')==='10100',v.join(' ; '));
  const quiet=p.locator('[data-attack="quiet"]'); const undo=await quiet.innerText(); await quiet.click(); await p.waitForTimeout(120); ok(`dpr${dpr} the same button repairs the code`,undo==='Вернуть как было'&&(await status06()).startsWith('ЧИТАЕТСЯ')&&(await quiet.innerText()).includes('тихую зону'),undo+' / '+await status06());
  await drag('#sabotage canvas',.17,.17,.32,.32); const own06=await status06(); await p.locator('#sabotage').getByRole('button',{name:'Вернуть целый код'}).click(); await p.waitForTimeout(120); ok(`dpr${dpr} the eraser works in section 06 too`,own06.startsWith('НЕ ЧИТАЕТСЯ')&&(await status06()).startsWith('ЧИТАЕТСЯ'),own06);
  // barcode and letters
  await p.getByRole('button',{name:/Цифра 5:/}).click(); ok(`dpr${dpr} the check digit catches an error`,(await p.locator('#barcode [role=status]').innerText())==='Ошибка замечена');
  const sc=[]; for(const n of ['Без царапины','По горизонтали','По вертикали']){ await p.getByRole('radio',{name:n}).click(); await p.waitForTimeout(80); sc.push((await p.locator('#barcode').getByText(/^(Читается|Не читается)$/).allInnerTexts()).map(t=>t==='Читается'?1:0).join('')); }
  ok(`dpr${dpr} scratches`,sc.join()==='11,11,01',sc.join());
  await p.getByRole('button',{name:/Байт 1, число 1:/}).click(); ok(`dpr${dpr} H → I`,(await p.locator('#letters').innerText()).includes('64 + 8 + 1 = 73'));
  // spare: one loss is found, the second is not
  const sp=p.locator('#reed-solomon [role=status]').first(); const s1=await sp.innerText(); await p.getByRole('button',{name:/^Число 7/}).click(); ok(`dpr${dpr} sum`,s1.includes('= 3')&&(await sp.innerText()).includes('не узнать'));
  // engineering details are visible without a click and have no checkbox
  const eng=await p.evaluate(()=>[...document.querySelectorAll('main > section')].filter(s=>s.id&&![...s.querySelectorAll('aside')].some(a=>a.innerText.startsWith('Инженерные подробности')&&a.offsetHeight>0)).map(s=>s.id)); ok(`dpr${dpr} engineering details are visible in every section`,eng.filter(id=>id!=='sources').length===0&&(await p.getByRole('checkbox').count())===1,eng.join());
  // section 05: clicks on the canvas
  await p.getByRole('button',{name:'Вернуть все'}).click(); const rs=p.locator('#reed-solomon canvas').first(); await rs.scrollIntoViewIfNeeded(); const r=await rs.boundingBox(); const hit=[];
  for(const x of [1,3,4,6,7]){ await p.mouse.click(r.x+34+(x-.5)/7*(r.width-46), r.y+r.height/2); hit.push((await p.locator('#reed-solomon [role=status]').nth(1).innerText()).split('\n')[0]); }
  { const cells=p.locator('#reed-solomon button[aria-label^="Точка"]'); await p.getByRole('button',{name:'Вернуть все'}).click(); await cells.nth(1).click(); await cells.nth(4).click(); await p.waitForTimeout(100); const early=(await cells.nth(4).innerText()).split('\n')[0]; await p.waitForTimeout(2600); ok(`dpr${dpr} erased points are found one by one`,early==='?'&&(await cells.nth(4).innerText()).startsWith('8'),early); }
  ok(`dpr${dpr} parabola: survives 4 erased points, the 5th breaks it`,hit.slice(0,4).every(t=>t==='Парабола восстановлена')&&hit[4]==='Парабола потеряна',hit.join(','));
  // style: every look and its verdict, the curtain and the settings
  const st=p.locator('#style'), vs=async()=>{await p.waitForTimeout(160);return (await st.locator('[role=status]').innerText()).startsWith('ЧИТАЕТСЯ')?1:0};
  const looks=st.getByRole('group',{name:'Готовые образы'}).getByRole('button'); const got2=[]; for(let i=0;i<await looks.count();i++){await looks.nth(i).click();got2.push(await vs());}
  ok(`dpr${dpr} looks: poster, classic, confetti, lemon, rain, peas, night, big logo`,got2.join('')==='11101010',got2.join(''));
  const cur=st.getByRole('slider',{name:/Шторка/}); await cur.focus(); await p.keyboard.press('End'); const c1=await cur.getAttribute('aria-valuenow'); await cur.evaluate(e=>e.parentElement.scrollIntoView({block:'center',behavior:'instant'})); const cb=await cur.locator('xpath=..').boundingBox(); await p.mouse.move(cb.x+cb.width-3,cb.y+cb.height/2); await p.mouse.down(); await p.mouse.move(cb.x+cb.width*.3,cb.y+cb.height/2+20,{steps:4}); await p.mouse.up(); const c2=await cur.getAttribute('aria-valuenow'); ok(`dpr${dpr} the curtain moves with the keyboard and the mouse`,c1==='100'&&Math.abs(c2-30)<=1,c1+' '+c2);
  const set=[]; await looks.nth(1).click(); await st.getByRole('checkbox').check(); set.push(await vs()); await st.getByRole('checkbox').uncheck(); await st.getByRole('slider',{name:'Размер логотипа'}).fill('28'); set.push(await vs()); await st.getByRole('radio',{name:'L',exact:true}).click(); set.push(await vs()); const own=await st.locator('h3').first().innerText();
  const [file]=await Promise.all([p.waitForEvent('download'),st.getByRole('button',{name:'Скачать PNG'}).click()]);
  ok(`dpr${dpr} own look: square eyes from cells, logo at H, logo at L`,set.join('')==='110'&&own==='Твой вариант'&&file.suggestedFilename()==='qr-code.png',set.join('')+' '+own);
  // navigation
  const nav=p.getByRole('navigation'); const nv=[]; for(const id of ['barcode','letters','snake','masks','reed-solomon','sabotage','style','limits','sources']){ await nav.locator(`a[href="#${id}"]`).click(); await settled(p); const o=await p.evaluate(i=>({top:Math.round(document.getElementById(i).getBoundingClientRect().top),cur:document.querySelector('nav [aria-current]').getAttribute('href')}),id); if(!(o.top>=44&&o.top<120&&o.cur==='#'+id)) nv.push(id+JSON.stringify(o)); } ok(`dpr${dpr} navigation`,nv.length===0,nv.join());
  const src=await p.evaluate(()=>{const list=[...document.querySelectorAll('#sources ol a')].map(a=>a.href); const seen=new Set(); const bad=[]; for(const a of document.querySelectorAll('.cite')){ const n=+a.textContent; seen.add(n); if(a.href!==list[n-1]) bad.push(n); } return {n:list.length,bad,unused:list.map((_,i)=>i+1).filter(i=>!seen.has(i))}});
  ok(`dpr${dpr} sources match their numbers`,src.n>30&&!src.bad.length&&src.unused.length<=1,JSON.stringify(src));
  // English: not a single Cyrillic letter
  await p.getByRole('button',{name:'English'}).click(); await p.waitForTimeout(200);
  const cyr=()=>p.evaluate(()=>{const out=[];const re=/[а-яё]/i;const seen=(s,w)=>{if(s&&re.test(s))out.push(w+': '+s.trim().slice(0,60))};const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(w.nextNode())if(!['SCRIPT','STYLE'].includes(w.currentNode.parentElement.tagName))seen(w.currentNode.data,'text');for(const e of document.querySelectorAll('*'))for(const a of ['aria-label','title','placeholder','alt','aria-description'])if(e.getAttribute(a)!=='Русский')seen(e.getAttribute(a),a);seen(document.title,'title');return out});
  let left=[]; for(const m of [/Build it/,/X-ray/]){ await sn.getByRole('radio',{name:m}).click(); await p.waitForTimeout(150); left.push(...await cyr()); }
  ok(`dpr${dpr} English without Cyrillic`,left.length===0&&(await p.evaluate(()=>document.documentElement.lang))==='en',[...new Set(left)].slice(0,8).join(' | '));
  ok(`dpr${dpr} no JS errors`,errs.length===0,errs.join());
  await ctx.close();
 }));

 // smoothness: version 6, a continuous stroke and the build
 // every style: the scanner reads its first screen, and nothing sticks out sideways
 await Promise.all([320,1366].map(async width=>{ const p=await b.newPage({viewport:{width,height:768}}); await p.goto('http://localhost:4173/'); const list=p.getByRole('group',{name:'Page style'}).getByRole('button'); const names=await list.allInnerTexts(); const broken=[]; for(const name of names){ await list.filter({hasText:name}).click(); /* a canvas is drawn only while it is on screen */ await p.locator('canvas[aria-label*="HELLO QR"]').first().evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'})); let text=null; for(let i=0;i<40&&text!=='HELLO QR';i++){ await p.waitForTimeout(250); text=await read(p,'canvas[aria-label*="HELLO QR"]'); } const wide=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth); if(text!=='HELLO QR'||wide>0) broken.push(name+' '+text+' '+wide); await p.evaluate(()=>scrollTo({top:0,behavior:'instant'})); } ok(`${width} wide: ${names.join(', ')}`,names.length===2&&!broken.length,broken.join('; ')); await p.close(); }));
 // on a phone the switches scroll away and the sections stay
 { const p=await b.newPage({viewport:{width:320,height:640}}); await p.goto('http://localhost:4173/'); await p.waitForTimeout(400); const at=()=>p.evaluate(()=>[...document.querySelectorAll('.nav nav, .nav [role=group]')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.top),r.left>=0&&r.right<=innerWidth]}).join(' ')); const before=await at(); await p.getByRole('link',{name:/Letters/}).first().click(); await settled(p); const after=await at(); ok('phone the top bar',before==='40,true 0,true 0,true'&&after==='0,true -40,true -40,true',before+' / '+after); await p.close(); }
 { const p=await b.newPage({viewport:{width:1440,height:900}}); await p.goto('http://localhost:4173/'); await p.getByRole('button',{name:'Русский'}).click(); await p.fill('#message','Съешь ещё этих мягких французс'.slice(0,29)); await p.waitForTimeout(300);
  const fps=()=>p.evaluate(()=>new Promise(r=>{const d=[];let l=performance.now();const t0=l;const f=n=>{const now=performance.now();d.push(now-l);l=now;now-t0<2000?requestAnimationFrame(f):r({fps:Math.round(d.length/2),p95:+d.sort((a,b)=>a-b)[Math.floor(d.length*.95)].toFixed(1)})};requestAnimationFrame(f)}));
  const mid=q=>p.locator(q).evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'})); await p.getByRole('radio',{name:/Собери/}).click(); await mid('#snake canvas'); await p.waitForTimeout(2800); console.log('build V6',await fps());
  await mid(STAND+' canvas'); const bx=await p.locator(STAND+' canvas').boundingBox(); await p.mouse.move(bx.x+200,bx.y+200); await p.mouse.down();
  const m=fps(); for(let i=0;i<110;i++){await p.mouse.move(bx.x+200+i*2,bx.y+250+Math.sin(i/6)*60); await p.waitForTimeout(12);} console.log('stroke V6',await m); await p.mouse.up();
 }
 // a finger: a vertical drag scrolls the page and paints nothing, a horizontal one paints
 { const {defaultBrowserType,...phone}=devices['Pixel 7']; const ctx=await b.newContext(phone); const p=await ctx.newPage(); await p.goto('http://localhost:4173/'); await p.waitForTimeout(400); const cdp=await ctx.newCDPSession(p); const cv=p.locator(STAND+' canvas'); const fingers=[];
  for(const [dx,dy] of [[0,-160],[160,0]]){ await cv.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'})); await p.waitForTimeout(150); const bx=await cv.boundingBox(); const y0=await p.evaluate(()=>scrollY); const at=k=>[{x:bx.x+bx.width*.3+dx*k,y:bx.y+bx.height*.6+dy*k}]; await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:at(0)}); for(let k=1;k<=16;k++){ await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:at(k/16)}); await p.waitForTimeout(16); } await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await p.waitForTimeout(250); fingers.push([await p.evaluate(()=>scrollY)-y0>60, await p.locator(STAND).getByRole('button',{name:'Restore the code'}).count()===1].map(Number).join('')); }
  ok('a finger scrolls over the code and paints across it',fingers.join()==='10,01',fingers.join()); await ctx.close(); }
 if(bad)process.exitCode=1; console.log(bad?'FAILED '+bad:'ALL OK'); await b.close();
})();
