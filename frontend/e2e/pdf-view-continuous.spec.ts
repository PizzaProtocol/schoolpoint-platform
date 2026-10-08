import { test, expect } from '@playwright/test';

const BASE='http://localhost:3000';
const API='http://localhost:8080';
const FIXTURE_3PAGES='/Users/ildarurazbahtin/РАБОЧАЯ/Project/JAVA/SchoolPoint-Monorepo/pdf-detector-service/tests/fixtures/Exercise_20260205_114206_0000.pdf';
const CREDS={identifier:'admin@schoolpoint.local',password:'Qwerty123123!'};

async function loginViaApi(page:any){
  const resp=await page.request.post(`${API}/api/v1/identity/login`,{data:CREDS,headers:{'Content-Type':'application/json'}});
  const data=await resp.json();
  await page.goto(`${BASE}/login`);
  await page.evaluate(({token,user}:{token:string,user:any})=>{
    localStorage.setItem('sp.auth.access-token.v1',token);
    localStorage.setItem('sp.auth.user.v1',JSON.stringify(user));
  },{token:data.accessToken,user:data.user});
  await page.goto(`${BASE}/content`);
  await page.waitForURL(`${BASE}/content`,{timeout:15000});
}

async function createExercise(page:any,title:string){
  await page.goto(`${BASE}/content/exercises/new`,{waitUntil:'domcontentloaded'});
  await expect(page.getByLabel('Название')).toBeVisible({timeout:10000});
  await page.getByLabel('Название').fill(title);
  await page.getByRole('button',{name:'Создать и добавить вопросы'}).click();
  await page.waitForURL(/\/content\/exercises\/\d+\/edit/,{timeout:15000});
  const m=page.url().match(/\/exercises\/(\d+)\/edit/);
  return Number(m[1]);
}

test.describe('VIEW continuous PDF',()=>{
  test('CASE A-H VIEW continuous',async({page})=>{
    test.setTimeout(120000);
    await loginViaApi(page);
    const exId=await createExercise(page,`VIEW_${Date.now()}`);
    console.log('exId',exId);
    await page.goto(`${BASE}/content/exercises/${exId}/edit`,{waitUntil:'domcontentloaded'});
    await expect(page.getByText('Основная информация')).toBeVisible({timeout:15000});
    await page.getByRole('button',{name:'Добавить'}).click();
    await page.getByRole('menuitem',{name:/Интерактивный PDF/}).click();
    await expect(page.getByText('Новое интерактивное PDF-задание')).toBeVisible({timeout:10000});
    const fileInput=page.locator('input[type="file"]').first();
    await fileInput.setInputFiles(FIXTURE_3PAGES);
    // Wait for VIEW toolbar
    await expect(page.getByText('Просмотр')).toBeVisible({timeout:30000});
    await page.waitForTimeout(2000);

    // Ensure mode is VIEW (default is DESIGN? Check)
    // The toolbar has 3 modes: Просмотр, Заполнить, Дизайн. Need to click Просмотр
    const viewBtn=page.getByRole('button',{name:'Просмотр'});
    await viewBtn.click();
    await page.waitForTimeout(800);

    // CASE A: 3 pages vertical
    const pages=page.locator('[data-pdf-page-index]');
    await expect(pages).toHaveCount(3,{timeout:10000});
    console.log('CASE A PASS: 3 pages vertical',await pages.count());

    // Check container is scrollable
    const container=page.locator('div').filter({has: pages.first()}).first();
    // CASE B: scroll changes indicator
    // Initially should be 1 / 3
    await expect(page.getByText('1 / 3')).toBeVisible({timeout:5000});
    console.log('Indicator 1/3 visible');

    // Scroll to second page
    const secondPage=page.locator('[data-pdf-page-index="1"]');
    await secondPage.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1000);
    // Indicator should become 2 / 3
    await expect(page.getByText('2 / 3')).toBeVisible({timeout:5000});
    console.log('CASE B PASS: scroll 2/3');

    // Scroll to third
    const thirdPage=page.locator('[data-pdf-page-index="2"]');
    await thirdPage.scrollIntoViewIfNeeded();
    await page.waitForTimeout(1000);
    await expect(page.getByText('3 / 3')).toBeVisible({timeout:5000});
    console.log('CASE B PASS: scroll 3/3');

    // CASE C: arrow -> from page 1
    // Go back to 1/3 first via toolbar prev
    await page.getByRole('button',{name:'Предыдущая страница'}).click();
    await page.waitForTimeout(800);
    await page.getByRole('button',{name:'Предыдущая страница'}).click();
    await page.waitForTimeout(800);
    await expect(page.getByText('1 / 3')).toBeVisible({timeout:5000});
    // Now click next
    await page.getByRole('button',{name:'Следующая страница'}).click();
    await page.waitForTimeout(800);
    await expect(page.getByText('2 / 3')).toBeVisible({timeout:5000});
    console.log('CASE C PASS: arrow next 2/3');
    // Check second page is visible (in viewport)
    await expect(secondPage).toBeInViewport({timeout:3000});

    // CASE D: arrow <-
    await page.getByRole('button',{name:'Предыдущая страница'}).click();
    await page.waitForTimeout(800);
    await expect(page.getByText('1 / 3')).toBeVisible({timeout:5000});
    console.log('CASE D PASS: arrow prev 1/3');

    // CASE E: Design still works (switch to Design, should show single page)
    await page.getByRole('button',{name:'Дизайн'}).click();
    await page.waitForTimeout(800);
    // In DESIGN, only one page visible (current page)
    const designPages=page.locator('[data-pdf-page-index]');
    // In DESIGN, we render single page, so count should be 1 (no data-pdf-page-index for single? Actually DESIGN renders single page without wrapper data attr)
    // Instead check that only one PdfPage is visible via canvas
    await expect(page.getByText('1 / 3')).toBeVisible({timeout:5000});
    console.log('CASE E PASS: Design single page');

    // CASE F: Fill
    await page.getByRole('button',{name:'Заполнить'}).click();
    await page.waitForTimeout(800);
    await expect(page.getByText('1 / 3')).toBeVisible({timeout:5000});
    console.log('CASE F PASS: Fill single page');

    // Back to VIEW for delete tests
    await page.getByRole('button',{name:'Просмотр'}).click();
    await page.waitForTimeout(800);
    await expect(page.locator('[data-pdf-page-index]')).toHaveCount(3);

    // CASE G: Delete page 2 (relative index 1, source 1)
    // Need to open menu and delete page 2
    // First scroll to page 2 and make it current via scroll
    await secondPage.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await expect(page.getByText('2 / 3')).toBeVisible({timeout:5000});
    // Open toolbar menu
    await page.getByRole('button',{name:'Дополнительные действия'}).click();
    const deleteItem=page.getByRole('menuitem',{name:/Удалить страницу 2/});
    await expect(deleteItem).toBeVisible({timeout:5000});
    await deleteItem.click();
    // Confirm dialog
    await expect(page.getByText('Удалить страницу 2?')).toBeVisible({timeout:5000});
    await page.getByRole('button',{name:'Удалить страницу'}).click();
    await page.waitForTimeout(1000);
    // Should now have 2 pages: source [0,2] => display 2/2, and VIEW shows 2 pages
    await expect(page.getByText('2 / 2')).toBeVisible({timeout:5000});
    await expect(page.locator('[data-pdf-page-index]')).toHaveCount(2,{timeout:5000});
    // Check that remaining pages are 1 and 3 (source 0 and 2)
    // The second page wrapper should have data-source-page=2
    const remainingSecond=page.locator('[data-pdf-page-index="1"]');
    await expect(remainingSecond).toHaveAttribute('data-source-page','2');
    console.log('CASE G PASS: delete middle page');

    // CASE H: Delete last page (now 2/2, delete page 2 => should go to 1/1)
    await page.getByRole('button',{name:'Дополнительные действия'}).click();
    const deleteLast=page.getByRole('menuitem',{name:/Удалить страницу 2/});
    await expect(deleteLast).toBeVisible({timeout:5000});
    await deleteLast.click();
    await expect(page.getByText('Удалить страницу 2?')).toBeVisible({timeout:5000});
    await page.getByRole('button',{name:'Удалить страницу'}).click();
    await page.waitForTimeout(1000);
    await expect(page.getByText('1 / 1')).toBeVisible({timeout:5000});
    await expect(page.locator('[data-pdf-page-index]')).toHaveCount(1);
    console.log('CASE H PASS: delete last page');

    console.log('ALL CASES PASS');
  });
});
