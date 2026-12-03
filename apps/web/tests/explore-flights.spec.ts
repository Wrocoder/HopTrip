import {test,expect} from '@playwright/test';

const fixture = 'http://127.0.0.1:8100';
const guide = '/en/explore/it/preview-rome';
test.skip(process.env.EXPLORE_ENABLED!=='true','Requires the isolated Explore fixture');

test('guide opens the existing catalog with an active origin, both Rome airports and no expired fare',async({page,request})=>{
 expect((await request.post(fixture+'/__test__/growth?explore=true')).ok()).toBe(true);
 try{
  await page.context().addCookies([{name:'hoptrip.origin.v1',value:'KRK',url:'http://127.0.0.1:3100'}]);
  await page.goto(guide);
  const cta = page.getByRole('link',{name:'Search flights to this city'});
  await expect(cta).toHaveAttribute('href','/en/deals?origin=KRK&destination=rome');
  await cta.click();
  await expect(page).toHaveURL(/\/en\/deals\?origin=KRK&destination=rome$/);
  for(const slug of ['growth-0','growth-2']) await expect(page.locator('.deal-card-link[href*="/'+slug+'?"]')).toBeVisible();
  await expect(page.locator('.deal-card-link[href*="/growth-1?"]')).toHaveCount(0);
  for(const [slug,arrival] of [['growth-0','FCO'],['growth-2','CIA']]){
   const response = await request.get(fixture+'/api/v1/deals/'+slug);
   expect(response.ok()).toBe(true);
   const deal = await response.json();
   expect(deal.destination_slug).toBe('rome');
   expect(deal.flight_facts.destination_airport).toBe(arrival);
  }
  expect((await request.get(fixture+'/api/v1/deals/growth-1')).status()).toBe(404);

  await page.goto('/en/deals/growth-0');
  await expect(page.locator('#trip-stay [data-explore-guide]')).toHaveAttribute('href',guide+'?origin=KRK');
  await page.goto('/en/tanie-loty-na-weekend?destination=rome&origin=KRK');
  expect(await page.locator('.deal-grid [data-explore-guide]').count()).toBeGreaterThan(1);
  await expect(page.locator('.deal-grid [data-explore-guide]').first()).toHaveAttribute('href',guide+'?origin=KRK');
  await expect(page.locator('.deal-card-link[href*="/growth-1?"]')).toHaveCount(0);

  await page.goto(guide+'?origin=WMI,WAW');
  await expect(cta).toHaveAttribute('href','/en/deals?origin=WAW%2CWMI&destination=rome');
  await page.goto(guide+'?origin=ZZZ');
  await expect(cta).toHaveAttribute('href','/en/deals?destination=rome');
  await page.goto(guide+'?origin=');
  await expect(cta).toHaveAttribute('href','/en/deals?destination=rome');
 }finally{
  await request.delete(fixture+'/__test__/growth');
 }
});

test('direction backlinks respect language and require a published guide',async({page})=>{
 await page.goto('/en/destinations/rome');
 await expect(page.locator('header.page-heading [data-explore-guide]')).toHaveAttribute('href',guide);
 await expect(page.locator('.footer-nav a[href="/en/explore"]')).toBeVisible();
 await page.goto('/destinations/rome');
 await expect(page.locator('header.page-heading [data-explore-guide]')).toHaveAttribute('href','/explore/it/preview-rome');
 for(const locale of ['ru','uk']){
  await page.goto('/'+locale+'/destinations/rome');
  const link=page.locator('header.page-heading [data-explore-guide]');
  await expect(link).toHaveAttribute('hreflang','en');
  await expect(link).toHaveAttribute('href',guide);
  await expect(link).toContainText(locale==='ru'?'на английском':'англійською');
  await expect(page.locator('.site-nav [href$="/explore"], .footer-nav [href$="/explore"]')).toHaveCount(0);
 }
 await page.goto('/en/destinations/milan');
 await expect(page.locator('[data-destination-search]')).toBeVisible();
 await expect(page.locator('[data-explore-guide]')).toHaveCount(0);
 await page.goto('/');
 await expect(page.locator('.deal-card [data-explore-guide]')).toHaveCount(0);
});

test('mapped guide without fares keeps the destination and an unmapped guide opens broad search',async({page})=>{
 await page.goto('/en/explore/cz/preview-prague');
 const cta=page.getByRole('link',{name:'Search flights to this city'});
 await expect(cta).toHaveAttribute('href','/en/deals?destination=prague');
 await cta.click();
 await expect(page.getByRole('heading',{name:'No current offers'})).toBeVisible();
 await page.goto('/en/explore/it/example');
 await expect(page.getByRole('link',{name:'Search flights',exact:true})).toHaveAttribute('href','/en/deals');
});

test('weekend HTML makes one guide lookup and keeps fares when Explore is unavailable',async({request})=>{
 const counter = fixture+'/__test__/explore-link-reads';
 const reads = async()=> (await (await request.get(counter)).json()).reads as number;
 expect((await request.post(fixture+'/__test__/growth?explore=true')).ok()).toBe(true);
 try{
  const before = await reads();
  const url = '/en/tanie-loty-na-weekend?destination=rome&origin=KRK';
  const response = await request.get(url);
  expect(response.ok()).toBe(true);
  expect((await response.text()).match(/<a [^>]*data-explore-guide/g)?.length).toBeGreaterThan(1);
  expect(await reads()-before).toBe(1);
  expect((await request.post(counter+'?available=false')).ok()).toBe(true);
  const fallback = await request.get(url);
  expect(fallback.ok()).toBe(true);
  const html = await fallback.text();
  expect(html).toContain('deal-card-link');
  expect(html).not.toContain('data-explore-guide');
  expect(await reads()-before).toBe(2);
 }finally{
  await request.post(counter+'?available=true');
  await request.delete(fixture+'/__test__/growth');
 }
});
