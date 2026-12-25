// Сквозная проверка: снимаем пиксели холста со страницы и читаем их сканером ZXing.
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
  ok(`dpr${dpr} открывается на английском`,(await p.evaluate(()=>document.documentElement.lang+document.title))==='enQR Code X-Ray');
  await p.getByRole('button',{name:'Русский'}).click(); await p.reload(); await p.waitForTimeout(500); ok(`dpr${dpr} выбор языка пережил перезагрузку`,(await p.evaluate(()=>document.documentElement.lang))==='ru');
  { const s0=await status(p); ok(`dpr${dpr} открывается целым и читается`,s0.startsWith('ЧИТАЕТСЯ')&&s0.includes(': 0 из 14')&&(await read(p))==='HELLO QR',s0);
   await p.getByRole('button',{name:'Стереть середину'}).click(); await p.waitForTimeout(120); const s1=await status(p); ok(`dpr${dpr} стёртая середина читается`,s1.startsWith('ЧИТАЕТСЯ')&&s1.includes(': 8 из 14')&&(await p.getByRole('button',{name:'Стереть середину'}).count())===0,s1);
   await p.locator('#stand').getByRole('button',{name:'Вернуть целый код'}).click(); await p.waitForTimeout(120); ok(`dpr${dpr} код снова целый`,(await status(p)).includes(': 0 из 14')); }
  await p.getByRole('radio',{name:/Рентген/}).click(); await p.waitForTimeout(120); ok(`dpr${dpr} в рентгене код целый`,(await status(p)).includes(': 0 из 14'));
  for(const t of ['HELLO QR','https://example.com/demo','Сотри меня']){
   await p.getByRole('button',{name:t,exact:true}).click();
   for(const l of ['L','M','Q','H']){
    await p.getByRole('radio',{name:new RegExp('^'+l)}).first().click(); await p.waitForTimeout(120);
    const x=await read(p); const vis=(await status(p)).includes('ЧИТАЕТСЯ — «'+t+'»');
    await p.getByRole('button',{name:/Режим для камеры/}).click(); await p.waitForTimeout(80); const c=await read(p);
    await p.getByRole('button',{name:/Режим для камеры/}).click();
    if(!(x===t&&c===t&&vis)) ok(`dpr${dpr} ${t} ${l}`,false,JSON.stringify([x,c,vis]));
   }
  }
  ok(`dpr${dpr}: 12 кодов читаются с холста в рентгене и в Ч/Б`,true);
  // ломка
  await p.getByRole('button',{name:'HELLO QR',exact:true}).click();
  await p.getByRole('radio',{name:/Сломай/}).click(); const drag=async(x0,y0,x1,y1)=>{const cv=p.locator('canvas').first();await cv.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));const bx=await cv.boundingBox();await p.mouse.move(bx.x+bx.width*x0,bx.y+bx.height*y0);await p.mouse.down();await p.mouse.move(bx.x+bx.width*x1,bx.y+bx.height*y1,{steps:12});await p.mouse.up();await p.waitForTimeout(100)};
  await p.getByRole('button',{name:/Стереть середину/}).click(); await p.waitForTimeout(100);
  let s=await status(p); ok(`dpr${dpr} логотип H`,s.startsWith('ЧИТАЕТСЯ')&&(await read(p))==='HELLO QR',s);
  await p.getByRole('radio',{name:/^L/}).first().click(); await p.waitForTimeout(100); s=await status(p); ok(`dpr${dpr} тот же логотип на L`,s.startsWith('НЕ ЧИТАЕТСЯ'),s);
  await p.getByRole('radio',{name:/^H/}).first().click();
  await p.locator('#stand').getByRole('button',{name:'Вернуть целый код'}).click(); await p.waitForTimeout(100); s=await status(p); ok(`dpr${dpr} очистка`,s.includes(' 0 из 14')&&s.startsWith('ЧИТАЕТСЯ'));
  await drag(.17,.17,.32,.32); s=await status(p); ok(`dpr${dpr} глаз стёрт`,s.startsWith('НЕ ЧИТАЕТСЯ')&&s.includes('левый верхний'),s);
  await p.getByRole('button',{name:/Отменить/}).click(); await p.waitForTimeout(100); s=await status(p); ok(`dpr${dpr} отмена`,s.startsWith('ЧИТАЕТСЯ'));
  await p.getByRole('radio',{name:/Инверсия/}).click(); for(const y of [.45,.52,.59]) await drag(.35,y,.86,y); s=await status(p); ok(`dpr${dpr} инверсия сверх запаса`,s.startsWith('НЕ ЧИТАЕТСЯ')&&s.includes('запаса'),s);
  // сборка до конца
  await p.getByRole('radio',{name:/Собери/}).click(); await p.getByRole('radio',{name:'2×',exact:true}).click(); await p.waitForTimeout(8500); s=await status(p); ok(`dpr${dpr} сборка дошла до конца`,s.startsWith('ЧИТАЕТСЯ')&&(await read(p))==='HELLO QR',s);
  // раздел 04
  const verdict=async n=>{const btn=p.getByRole('button',{name:n});await btn.click();await p.waitForTimeout(120);return (await btn.locator('xpath=following-sibling::span').innerText())+' / '+(await p.locator('#sabotage [role=status]').innerText()).split('\n')[0]};
  const v=[]; for(const n of [/Вырезать 25%/,/Закрасить один/,/1 полосу/,/обе полосы/,/тихую зону/]) v.push(await verdict(n));
  ok(`dpr${dpr} саботаж`,v.map(x=>x.startsWith('Выжил')&&x.includes('/ ЧИТАЕТСЯ')?1:x.startsWith('Сломан')&&x.includes('/ НЕ ЧИТАЕТСЯ')?0:'?').join('')==='10100',v.join(' ; '));
  // штрихкод и буквы
  await p.getByRole('button',{name:/Цифра 5:/}).click(); ok(`dpr${dpr} контрольная цифра ловит ошибку`,(await p.locator('#barcode [role=status]').innerText())==='Ошибка замечена');
  const sc=[]; for(const n of ['Без царапины','Горизонтальная','Вертикальная']){ await p.getByRole('radio',{name:n}).click(); await p.waitForTimeout(80); sc.push((await p.locator('#barcode').getByText(/^(Читается|Не читается)$/).allInnerTexts()).map(t=>t==='Читается'?1:0).join('')); }
  ok(`dpr${dpr} царапины`,sc.join()==='11,11,01',sc.join());
  await p.getByRole('button',{name:/Байт 1, число 1:/}).click(); ok(`dpr${dpr} H → I`,(await p.locator('#letters').innerText()).includes('64 + 8 + 1 = 73'));
  // запас: одна потеря находится, вторая нет
  const sp=p.locator('#reed-solomon [role=status]').first(); const s1=await sp.innerText(); await p.getByRole('button',{name:/^Число 7/}).click(); ok(`dpr${dpr} сумма`,s1.includes('= 3')&&(await sp.innerText()).includes('не узнать'));
  // инженерный режим
  const dt=id=>p.locator('#'+id).getByLabel('Инженерные подробности'); await dt('stand').check(); ok(`dpr${dpr} подробности только на стенде`,(await status(p)).includes('кодовых слов')&&!(await dt('masks').isChecked())); await dt('stand').uncheck();
  // раздел 05: клики по холсту
  await p.getByRole('button',{name:'Вернуть все'}).click(); const rs=p.locator('#reed-solomon canvas'); await rs.scrollIntoViewIfNeeded(); const r=await rs.boundingBox(); const got=[];
  for(const x of [1,3,4,6,7]){ await p.mouse.click(r.x+34+(x-.5)/7*(r.width-46), r.y+r.height/2); got.push((await p.locator('#reed-solomon [role=status]').last().innerText()).split('\n')[0]); }
  ok(`dpr${dpr} парабола: 4 стёртых держит, 5-я ломает`,got.slice(0,4).every(t=>t==='Парабола восстановлена')&&got[4]==='Парабола потеряна',got.join(','));
  // стиль: каждый вид и вердикт
  const st=p.locator('#style'), vs=async()=>{await p.waitForTimeout(160);return (await st.locator('[role=status]').innerText()).startsWith('ЧИТАЕТСЯ')?1:0}, pick=n=>st.getByRole('radio',{name:n,exact:true}).click(), col=n=>st.getByRole('button',{name:n,exact:true}).click(), size=v=>st.getByRole('slider').fill(String(v));
  const got2=[]; got2.push(await vs()); await pick('Из отдельных точек'); got2.push(await vs()); await pick('Цельные'); await pick('Мелкие точки'); got2.push(await vs()); await pick('Круги'); for(const n of ['Чёрный на белом','Красный на розовом','Жёлтый на белом','Белый на чёрном']){await col(n);got2.push(await vs());} await col('Чёрный на белом'); await size(48); got2.push(await vs()); await size(0); await pick('L'); got2.push(await vs()); await size(28); got2.push(await vs());
  console.log('стиль: круги, рассыпанные глаза, точки, чёрный, красный, жёлтый, инверсия, лого 48%, без лого L, лого 28% L →',got2.join(' '));
  // навигация
  const nav=p.getByRole('navigation'); const nv=[]; for(const id of ['stand','barcode','letters','snake','masks','reed-solomon','sabotage','style','limits']){ await nav.locator(`a[href="#${id}"]`).click(); await p.evaluate(()=>new Promise(r=>{let y=-1,n=0;const f=()=>{n=scrollY===y?n+1:0;y=scrollY;n>6?r():requestAnimationFrame(f)};requestAnimationFrame(f)})); const o=await p.evaluate(i=>({top:Math.round(document.getElementById(i).getBoundingClientRect().top),cur:document.querySelector('nav [aria-current]').getAttribute('href')}),id); if(!(o.top>=44&&o.top<120&&o.cur==='#'+id)) nv.push(id+JSON.stringify(o)); } ok(`dpr${dpr} навигация`,nv.length===0,nv.join());
  // английский: ни одной русской буквы, выбор переживает перезагрузку
  await p.getByRole('button',{name:'English'}).click(); await p.waitForTimeout(200);
  const cyr=()=>p.evaluate(()=>{const out=[];const re=/[а-яё]/i;const seen=(s,w)=>{if(s&&re.test(s))out.push(w+': '+s.trim().slice(0,60))};const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(w.nextNode())if(!['SCRIPT','STYLE'].includes(w.currentNode.parentElement.tagName))seen(w.currentNode.data,'text');for(const e of document.querySelectorAll('*'))for(const a of ['aria-label','title','placeholder','alt','aria-description'])if(e.getAttribute(a)!=='Русский')seen(e.getAttribute(a),a);seen(document.title,'title');return out});
  let left=[]; for(const on of [false,true]){ for(const c of await p.getByLabel('Engineering details').all()) await c.setChecked(on); for(const m of [/Break it/,/X-ray/,/Build it/]){ await p.locator('#stand').getByRole('radio',{name:m}).click(); await p.waitForTimeout(150); left.push(...await cyr()); } }
  ok(`dpr${dpr} английский без русских букв`,left.length===0&&(await p.evaluate(()=>document.documentElement.lang))==='en',[...new Set(left)].slice(0,8).join(' | '));
  ok(`dpr${dpr} без ошибок JS`,errs.length===0,errs.join());
  await ctx.close();
 }));

 // плавность: версия 6, непрерывный мазок и сборка
 { const p=await b.newPage({viewport:{width:1440,height:900}}); await p.goto('http://localhost:4173/'); await p.getByRole('button',{name:'Русский'}).click(); await p.fill('#message','Съешь ещё этих мягких французс'.slice(0,29)); await p.waitForTimeout(300);
  const fps=()=>p.evaluate(()=>new Promise(r=>{const d=[];let l=performance.now();const t0=l;const f=n=>{const now=performance.now();d.push(now-l);l=now;now-t0<2000?requestAnimationFrame(f):r({fps:Math.round(d.length/2),p95:+d.sort((a,b)=>a-b)[Math.floor(d.length*.95)].toFixed(1)})};requestAnimationFrame(f)}));
  await p.getByRole('radio',{name:/Собери/}).click(); await p.waitForTimeout(2800); console.log('сборка V6',await fps());
  await p.getByRole('radio',{name:/Сломай/}).click(); await p.locator('canvas').first().evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'})); const bx=await p.locator('canvas').first().boundingBox(); await p.mouse.move(bx.x+200,bx.y+200); await p.mouse.down();
  const m=fps(); for(let i=0;i<110;i++){await p.mouse.move(bx.x+200+i*2,bx.y+250+Math.sin(i/6)*60); await p.waitForTimeout(12);} console.log('мазок V6',await m); await p.mouse.up();
 }
 console.log(bad?'ПРОВАЛОВ '+bad:'ВСЁ ОК'); await b.close();
})();
