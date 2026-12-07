import {test,expect} from '@playwright/test';
import {localizedHref} from '../src/lib/i18n/routing';
import {navigation} from '../src/lib/i18n/navigation';
import {tripText} from '../src/lib/i18n/trip-copy';
import {tripSectionCopy} from '../src/lib/i18n/trip-section-copy';
import {selectLanguage} from './header-helpers';

const fixture = 'http://127.0.0.1:8100';
const guide = '/en/explore/it/rome';
test.skip(process.env.EXPLORE_ENABLED!=='true','Requires the isolated Explore fixture');

test('guide opens the existing catalog with an active origin, both Rome airports and no expired fare',async({page,request})=>{
 expect((await request.post(fixture+'/__test__/growth?explore=true')).ok()).toBe(true);
 try{
  await page.context().addCookies([{name:'hoptrip.origin.v1',value:'KRK',url:'http://127.0.0.1:3100'}]);
  await page.goto(guide);
  const cta = page.getByRole('link',{name:'Find cheap flights to Rome'});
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
  await expect(page.locator('#flight-guide-heading')).toHaveText('Places to see · Rome');
  await expect(page.locator('.flight-guide-preview li')).toHaveText(['Colosseum','Pantheon','Trevi Fountain']);
  await expect(page.locator('#trip-stay [data-explore-guide]')).toHaveAttribute('href',guide+'?origin=KRK&offer=growth-0');
  await page.goto('/en/tanie-loty-na-weekend?destination=rome&origin=KRK');
  expect(await page.locator('.deal-grid [data-explore-guide]').count()).toBeGreaterThan(1);
  const weekendHref=await page.locator('.deal-grid [data-explore-guide]').first().getAttribute('href');
  expect(new URL(weekendHref!,'http://127.0.0.1:3100').searchParams.get('returnTo')).toBe('/deals?origin=KRK&destination=rome&weekend=true');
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
 await expect(page.locator('header.page-heading [data-explore-guide]')).toHaveAttribute('href','/explore/it/rome');
 for(const locale of ['ru','uk']){
  await page.goto('/'+locale+'/destinations/rome');
  const link=page.locator('header.page-heading [data-explore-guide]');
  await expect(link).toHaveAttribute('hreflang','en');
  await expect(link).toHaveAttribute('href',guide+'?flightLocale='+locale);
  await expect(link).toContainText(locale==='ru'?'на английском':'англійською');
  await expect(page.locator('.site-nav [href$="/explore"], .footer-nav [href$="/explore"]')).toHaveCount(0);
  await link.click();
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await expect(page.locator('[data-explore-flights]')).toHaveAttribute('href',`/${locale}/deals?destination=rome`);
  await expect(page.locator('.trip-planning-links a').first()).toHaveAttribute('href',`/${locale}/info/trip-budget#calculator`);
  await expect(page.locator('link[rel="alternate"][hreflang="ru"],link[rel="alternate"][hreflang="uk"]')).toHaveCount(0);
  if(locale==='uk'){
   await selectLanguage(page,page.locator('.language-switcher').getByRole('link',{name:'Polski',exact:true}));
   await expect(page).toHaveURL(/\/explore\/it\/rome$/);
   await expect(page.locator('[data-explore-flights]')).toHaveAttribute('href','/deals?destination=rome');
  }
 }
 await page.goto('/en/destinations/milan');
 await expect(page.locator('[data-destination-search]')).toBeVisible();
 await expect(page.locator('header.page-heading [data-explore-guide]')).toHaveAttribute('href','/en/explore/it/milan');
 await page.goto('/');
 await expect(page.locator('.deal-card [data-explore-guide]')).toHaveCount(0);
});

for(const locale of ['pl','uk'] as const)test(`${locale}: directions, flight, guide and saved budget form one journey`,async({page,request},info)=>{
 test.setTimeout(90000);
 expect((await request.post(fixture+'/__test__/growth?explore=true')).ok()).toBe(true);
 try{
  await page.addInitScript(()=>localStorage.setItem('hoptrip.consent.v1',JSON.stringify({version:1,analytics:false,marketing:false,at:Date.now()})));
  await page.goto(localizedHref('/destinations',locale));
  await page.locator('[data-destination-slug="rome"]').click();
  await expect(page.locator('main header [data-explore-guide]')).toBeVisible();
  await expect(page.locator('[data-destination-planning]').getByRole('link',{name:navigation[locale].saved})).toHaveAttribute('href',localizedHref('/saved',locale));
  await page.locator('[data-destination-search]').click();
  await expect(page).toHaveURL(new URL(localizedHref('/deals?destination=rome',locale),info.project.use.baseURL).href);

  const filterPath='/deals?origin=KRK&destination=rome&departure_from=2030-05-03&departure_to=2030-05-05&budget=115&duration_min=2&duration_max=4&weekend=true&sort=departure&round_trip=true';
  const filtered=localizedHref(filterPath,locale);
  await page.goto(filtered);
  await page.locator('.deal-card-link[href*="/growth-0?"]').click();
  await expect(page.locator('.back-link')).toHaveAttribute('href',filtered);
  await page.locator('#budget-food').fill('42');
  await page.locator('#trip-stay [data-explore-guide]').click();
  const guideUrl=page.url(),guideLocale=locale==='pl'?'pl':'en';
  await expect(page.locator('html')).toHaveAttribute('lang',guideLocale);
  expect(new URL(guideUrl).searchParams.get('offer')).toBe('growth-0');
  await expect(page.locator('[data-explore-flights]')).toHaveAttribute('href',filtered);
  await expect(page.locator('[data-explore-flights]')).toHaveAttribute('hreflang',locale);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href',new URL(localizedHref('/explore/it/rome',guideLocale),guideUrl).href);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content',/noindex/);
  await page.locator('[data-explore-flights]').click();
  await expect(page).toHaveURL(new URL(filtered,guideUrl).href);
  await expect(page.locator('.deal-card-link[href*="/growth-0?"]')).toBeVisible();

  await page.goto(guideUrl);
  await page.locator('.trip-planning-links').getByRole('link',{name:tripSectionCopy[guideLocale].budget}).click();
  await expect(page).toHaveURL(/\/deals\/growth-0\?returnTo=.*#calculator$/);
  await expect(page.locator('html')).toHaveAttribute('lang',locale);
  await expect(page.locator('#budget-flight')).toHaveValue(/^100(?:\.00)?$/);
  await expect(page.locator('#budget-food')).toHaveValue('42');
  await page.getByRole('button',{name:tripText(locale,'Zapisz wyjazd'),exact:true}).click();
  await expect(page).toHaveURL(/\/trip#local=/);
  await page.goto(guideUrl);
  await page.locator('.trip-planning-links').getByRole('link',{name:navigation[guideLocale].saved,exact:true}).click();
  await expect(page).toHaveURL(new URL(localizedHref('/saved',locale),guideUrl).href);
  await page.locator('[data-plan-id] a[href*="#local="]').click();
  await expect(page.locator('#budget-food')).toHaveValue('42');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }finally{
  await request.delete(fixture+'/__test__/growth');
 }
});

test('mapped guide without fares keeps the destination and an unmapped guide opens broad search',async({page})=>{
 await page.goto('/en/explore/cz/prague');
 const cta=page.getByRole('link',{name:'Find cheap flights to Prague'});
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
