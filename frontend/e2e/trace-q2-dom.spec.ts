import { test, expect } from '@playwright/test';

const BASE='http://localhost:3000';
const API='http://localhost:8080';
const PDF_PATH='/Users/ildarurazbahtin/Downloads/Exercise _20251218_125654_0000.pdf';
const CREDS={identifier:'admin@schoolpoint.local',password:'Qwerty123123!'};

async function loginViaApi(page:any){
  const resp=await page.request.post(`${API}/api/v1/identity/login`,{data:CREDS,headers:{'Content-Type':'application/json'}});
  const data=await resp.json();
  console.log('login resp', JSON.stringify(data).slice(0,500));
  await page.goto(`${BASE}/login`);
  await page.evaluate(({token,user}:{token:string,user:any})=>{
    localStorage.setItem('sp.auth.access-token.v1',token);
    localStorage.setItem('sp.auth.user.v1',JSON.stringify(user));
  },{token:data.accessToken,user:data.user});
  await page.goto(`${BASE}/content`,{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(1500);
}

test('trace Q2 dom', async({page})=>{
  test.setTimeout(120000);
  await loginViaApi(page);

  // First try to inspect exercise 26 directly
  await page.goto(`${BASE}/content/exercises/26/edit`,{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(3000);
  console.log('url', page.url());
  const content = await page.content();
  console.log('content length', content.length);
  // take screenshot
  await page.screenshot({path:'e2e/trace-q2-26edit.png', fullPage:true});

  // Try to find fields
  const fields = page.locator('[data-field-id]');
  const count = await fields.count();
  console.log('fields count on 26/edit', count);

  // If no fields, try sandbox with direct PDF
  if(count===0){
    console.log('No fields on 26/edit, trying sandbox');
    await page.goto(`${BASE}/dev/pdf-form-sandbox`,{waitUntil:'domcontentloaded'});
    await page.locator('input[type="file"]').setInputFiles(PDF_PATH);
    await expect(page.getByText('PDF Form Editor')).toBeVisible({timeout:10000});
    const detectBtn = page.getByRole('button',{name:'Detect Fields'});
    await expect(detectBtn).toBeVisible({timeout:10000});
    let runtimeFields:any=null;
    page.on('response', async(res)=>{
      if(res.url().includes('/api/pdf/detect-fields') && res.ok()){
        runtimeFields = await res.json();
        console.log('detect-fields response', JSON.stringify(runtimeFields).slice(0,2000));
      }
    });
    await detectBtn.click();
    await page.waitForTimeout(5000);
    await page.waitForTimeout(5000);
    const fields2 = page.locator('[data-field-id]');
    const c2 = await fields2.count();
    console.log('sandbox fields count', c2, 'runtimeFields', runtimeFields? runtimeFields.fields.length : 'null');
    // Inspect Q2 specifically - need to identify field with x~216
    const allFields = await page.evaluate(()=>{
      const els = Array.from(document.querySelectorAll('[data-field-id]'));
      return els.map(el=>{
        const rect = el.getBoundingClientRect();
        const cs = getComputedStyle(el as HTMLElement);
        return {
          id: el.getAttribute('data-field-id'),
          left: cs.left,
          top: cs.top,
          width: cs.width,
          height: cs.height,
          boundingWidth: rect.width,
          boundingHeight: rect.height,
          boundingLeft: rect.left,
          boundingTop: rect.top,
          minHeight: cs.minHeight,
          minWidth: cs.minWidth,
          padding: cs.padding,
          border: cs.border,
          boxSizing: cs.boxSizing,
          display: cs.display,
          position: cs.position,
          inlineLeft: (el as HTMLElement).style.left,
          inlineTop: (el as HTMLElement).style.top,
          inlineWidth: (el as HTMLElement).style.width,
          inlineHeight: (el as HTMLElement).style.height,
        };
      });
    });
    console.log('sandbox allFields DOM', JSON.stringify(allFields, null, 2));

    // Also get viewport scale info from PdfPage
    const viewportInfo = await page.evaluate(()=>{
      // find first canvas and its parent viewport info
      // Try to get viewport from window?
      const canvas = document.querySelector('canvas');
      if(!canvas) return null;
      return {
        canvasWidth: canvas.width,
        canvasStyleWidth: canvas.style.width,
        canvasBounding: canvas.getBoundingClientRect(),
        canvasComputedWidth: getComputedStyle(canvas).width,
        canvasComputedHeight: getComputedStyle(canvas).height,
      };
    });
    console.log('viewportInfo', viewportInfo);

    // Filter fields that look like Q2 on page 2 (y~725, x~216)
    // Need to get React state rects via evaluate of __REACT__ ?
    // Instead, look at runtimeFields for page 2
    if(runtimeFields){
      console.log('runtimeFields page2', runtimeFields.fields.filter((f:any)=>f.page===2).map((f:any)=>JSON.stringify(f)));
    }

    // Now specifically get Q1 Q2 Q3 bounding rects sorted by top
    const qInfo = await page.evaluate(()=>{
      const els = Array.from(document.querySelectorAll('[data-field-id]')) as HTMLElement[];
      const data = els.map(el=>{
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {
          id: el.getAttribute('data-field-id'),
          top: r.top, left: r.left, width: r.width, height: r.height,
          csWidth: cs.width, csHeight: cs.height, csMinHeight: cs.minHeight,
        };
      });
      // sort by top
      data.sort((a,b)=>a.top-b.top);
      return data;
    });
    console.log('qInfo sorted by top', JSON.stringify(qInfo, null,2));

    // Get hitting elements too
    const hitInfo = await page.evaluate(()=>{
      const els = Array.from(document.querySelectorAll('[data-field-hit-id]')) as HTMLElement[];
      return els.map(el=>{
        const r=el.getBoundingClientRect();
        const cs=getComputedStyle(el);
        return {id:el.getAttribute('data-field-hit-id'), top:r.top, left:r.left, width:r.width, height:r.height, csWidth:cs.width, csHeight:cs.height};
      }).sort((a,b)=>a.top-b.top);
    });
    console.log('hitInfo', JSON.stringify(hitInfo,null,2));

    // Try to get actual fields count on sandbox
    await page.screenshot({path:'e2e/trace-q2-sandbox.png', fullPage:true});
    return;
  }

  // If we found fields on 26/edit, inspect them
  const allFields = await page.evaluate(()=>{
    const els = Array.from(document.querySelectorAll('[data-field-id]'));
    return els.map(el=>{
      const rect = el.getBoundingClientRect();
      const cs = getComputedStyle(el as HTMLElement);
      return {
        id: el.getAttribute('data-field-id'),
        left: cs.left,
        top: cs.top,
        width: cs.width,
        height: cs.height,
        boundingWidth: rect.width,
        boundingHeight: rect.height,
        boundingLeft: rect.left,
        boundingTop: rect.top,
        minHeight: cs.minHeight,
        minWidth: cs.minWidth,
        padding: cs.padding,
        border: cs.border,
        boxSizing: cs.boxSizing,
        display: cs.display,
        position: cs.position,
        inlineLeft: (el as HTMLElement).style.left,
        inlineTop: (el as HTMLElement).style.top,
        inlineWidth: (el as HTMLElement).style.width,
        inlineHeight: (el as HTMLElement).style.height,
      };
    });
  });
  console.log('26/edit allFields DOM', JSON.stringify(allFields, null, 2));

  const hitInfo = await page.evaluate(()=>{
    const els = Array.from(document.querySelectorAll('[data-field-hit-id]')) as HTMLElement[];
    return els.map(el=>{
      const r=el.getBoundingClientRect();
      const cs=getComputedStyle(el);
      return {id:el.getAttribute('data-field-hit-id'), top:r.top, left:r.left, width:r.width, height:r.height, csWidth:cs.width, csHeight:cs.height};
    });
  });
  console.log('26/edit hitInfo', JSON.stringify(hitInfo,null,2));
});
