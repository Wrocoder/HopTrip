import {test,expect} from '@playwright/test';

test('Explore flag and published HTML',async({browser,page,request})=>{
 if(process.env.EXPLORE_ENABLED!=='true'){
  expect((await request.get('/explore')).status()).toBe(404);
  await page.goto('/');await expect(page.locator('.site-nav a[href="/explore"]')).toHaveCount(0);
  return;
 }
 await page.addInitScript(()=>localStorage.setItem('hoptrip.consent.v1',JSON.stringify({version:1,analytics:false,marketing:true,at:Date.now()})));
 await page.goto('/en/explore');
 const mobileMenu=page.locator('.site-nav-mobile > summary');
 if(await mobileMenu.isVisible())await mobileMenu.click();
 await expect(page.locator('.site-nav a[href="/en/explore"]:visible')).toBeVisible();
 await expect(page.locator('script[src*="emrld.ltd"]')).toHaveCount(0);
 const ctx=await browser.newContext({javaScriptEnabled:false,baseURL:'http://127.0.0.1:3100',viewport:{width:320,height:800}});
 try{
  const p=await ctx.newPage();await p.goto('/en/explore');
  await p.getByLabel('City',{exact:true}).fill('Lodz');await p.getByRole('button',{name:'Discover a city',exact:true}).press('Enter');
  await p.getByRole('link',{name:/Example · Test/}).click();
  await expect(p.locator('main ol > li')).toHaveCount(5);
  const photo=p.locator('main figure').first();
  await expect(photo.locator('img')).toHaveAttribute('src','/media/explore/rome-colosseum.jpg');
  await expect(photo.getByRole('link',{name:'CC BY-SA 4.0'})).toHaveAttribute('href','https://creativecommons.org/licenses/by-sa/4.0/');
  await expect(photo).toContainText('Lemaneb');
  expect((await request.get('/media/explore/rome-colosseum.jpg')).ok()).toBe(true);
  await expect(p.locator('main figure')).toHaveCount(1);
  await expect(p.locator('html')).toHaveAttribute('lang','en');
  const robots=process.env.EXPLORE_INDEXING_ENABLED==='true'?'index, follow':'noindex, nofollow';
  await expect(p.locator('meta[name=robots]').first()).toHaveAttribute('content',robots);
  expect(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await p.goto('/explore/it/example');await expect(p.locator('h1')).toContainText('Przykład');
  for(const path of ['/en/explore/it/missing','/ru/explore','/uk/explore','/pl/explore'])
   expect((await request.get(path)).status()).toBe(404);
 }finally{await ctx.close();}
});
