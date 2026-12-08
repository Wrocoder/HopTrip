import {test,expect} from '@playwright/test';
import {shell} from '../src/lib/i18n/shell';

const enabled=process.env.EXPLORE_ENABLED==='true';
const indexed=enabled&&process.env.EXPLORE_INDEXING_ENABLED==='true';
const site='http://127.0.0.1:3100';
const pl='/explore/it/example';
const en='/en'+pl;

test('Explore sitemap is independent of the existing site and lists published locale pairs only',async({request,page})=>{
 const [robots,root,sitemap]=await Promise.all([
  request.get('/robots.txt'),request.get('/sitemap.xml'),request.get('/sitemap-explore.xml'),
 ]);
 expect(root.ok()).toBe(true);
 expect(await root.text()).toContain(site+'/destinations');
 expect(await robots.text()).toContain('Disallow: /api/');
 expect(await robots.text()).toContain('Sitemap: '+site+'/sitemap.xml');
 if(!indexed){
  expect(sitemap.status()).toBe(404);
  expect(await robots.text()).not.toContain('sitemap-explore.xml');
  if(enabled)expect(await (await request.get(en,{headers:{'User-Agent':'Googlebot'}})).text()).toContain('noindex, nofollow');
  return;
 }
 expect(sitemap.status()).toBe(200);
 expect(sitemap.headers()['content-type']).toContain('application/xml');
 expect(await robots.text()).toContain('Sitemap: '+site+'/sitemap-explore.xml');
 const entries=await page.evaluate(xml=>{
  const document=new DOMParser().parseFromString(xml,'application/xml');
  if(document.querySelector('parsererror'))throw new Error('Invalid sitemap XML');
  return [...document.querySelectorAll('url')].map(entry=>({
   url:entry.querySelector('loc')?.textContent,
   date:entry.querySelector('lastmod')?.textContent,
   alternates:Object.fromEntries([...entry.getElementsByTagNameNS('http://www.w3.org/1999/xhtml','link')]
    .map(link=>[link.getAttribute('hreflang'),link.getAttribute('href')])),
  }));
 },await sitemap.text());
 expect(new Set(entries.map(entry=>entry.url)).size).toBe(entries.length);
 expect(entries).toEqual(expect.arrayContaining([pl,en].map(path=>({
  url:site+path,date:expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
  alternates:{pl:site+pl,en:site+en,'x-default':site+pl},
 }))));
 expect(entries.some(entry=>entry.url===site+'/en/explore/about')).toBe(true);
 expect(entries.every(entry=>!entry.url?.includes('draft-milan')&&!entry.url?.includes('?'))).toBe(true);
});

test('reviewed guides have SSR metadata, structured places and localized methodology',async({browser,request})=>{
 test.skip(!indexed,'Requires indexing in the local fixture');
 const context=await browser.newContext({javaScriptEnabled:false,baseURL:site,userAgent:'Googlebot'});
 try{
  const page=await context.newPage();
  for(const [path,name,locale] of [[pl,'Przykład','pl'],[en,'Example','en']] as const){
   expect((await page.goto(path))?.status()).toBe(200);
   await expect(page).toHaveTitle(new RegExp(name+' .*'));
   await expect(page.locator('main h1')).toHaveCount(1);
   await expect(page.locator('head meta[name=description]')).toHaveAttribute('content',new RegExp(name));
   await expect(page.locator('head meta[name=robots]')).toHaveAttribute('content','index, follow');
   await expect(page.locator('head link[rel=canonical]')).toHaveAttribute('href',site+path);
   for(const [lang,alternate] of [['pl',pl],['en',en],['x-default',pl]])
    await expect(page.locator(`head link[hreflang="${lang}"]`)).toHaveAttribute('href',site+alternate);
   const data=JSON.parse((await page.locator('main script[type="application/ld+json"]').textContent())!);
   expect(data['@context']).toBe('https://schema.org');
   expect(data['@graph'][0]['@type']).toBe('BreadcrumbList');
   const list=data['@graph'][1];
   expect(list['@type']).toBe('ItemList');
   expect(list.numberOfItems).toBe(await page.locator('main ol > li').count());
   expect(list.itemListElement[0].item).toMatchObject({
    '@type':'TouristAttraction',url:site+path+'#place-test-0',geo:{'@type':'GeoCoordinates'},
   });
   for(const {item} of list.itemListElement)await expect(page.locator(new URL(item.url).hash)).toBeVisible();
   const prefix=locale==='en'?'/en':'';
   await page.locator(`main a[href="${prefix}/explore/about"]`).click();
   await expect(page.locator(`main a[href="${prefix}/info/contact"]`)).toBeVisible();
   await expect(page.locator(`main a[href="${prefix}/info/privacy"]`)).toBeVisible();
  }
  for(const [variant,canonical] of [[en+'?origin=WRO',en],['/explore?q=Example','/explore']]){
   expect((await page.goto(variant))?.status()).toBe(200);
   await expect(page.locator('head link[rel=canonical]')).toHaveAttribute('href',site+canonical);
   await expect(page.locator('head meta[name=robots]')).toHaveAttribute('content','noindex, nofollow');
  }
  for(const path of ['/en/explore/it/draft-milan','/explore/it/unknown','/ru/explore/about','/uk/explore/it/example'])
   expect((await request.get(path)).status()).toBe(404);
 }finally{await context.close();}
});

test('Explore index outage returns a retryable response without dropping the main sitemap',async({request})=>{
 test.skip(!indexed,'Requires indexing in the local fixture');
 const toggle='http://127.0.0.1:8100/__test__/explore-index?available=';
 expect((await request.post(toggle+'false')).ok()).toBe(true);
 try{
  const unavailable=await request.get('/sitemap-explore.xml');
  expect(unavailable.status()).toBe(503);
  expect(unavailable.headers()['retry-after']).toBe('60');
  expect((await request.get('/sitemap.xml')).ok()).toBe(true);
 }finally{await request.post(toggle+'true');}
});

test('published itineraries expose localized titles and crawlable links to the listed places',async({browser})=>{
 test.skip(!indexed,'Requires indexing in the local fixture');
 const context=await browser.newContext({javaScriptEnabled:false,baseURL:site,userAgent:'Googlebot'});
 try{
  const page=await context.newPage();
  for(const [path,title,description,first,last] of [
   ['/explore/it/rome','Rzym — co zobaczyć w 1 lub 2 dni?','Rzym — plan zwiedzania na 1–2 dni.',
    '#place-flavian-amphitheatre-colosseum','#place-spanish-steps'],
   ['/en/explore/es/barcelona','Barcelona — what to see in 1 or 2 days','Barcelona — itinerary for 1–2 days.',
    '#place-barcelona-cathedral','#place-park-guell'],
   ['/explore/pt/porto','Porto — co zobaczyć w 1 lub 2 dni?','Porto — plan zwiedzania na 1–2 dni.',
    '#place-sao-bento-railway-station','#place-jardins-do-palacio-de-cristal'],
   ['/en/explore/de/berlin','Berlin — what to see in 1 or 2 days','Berlin — itinerary for 1–2 days.',
    '#place-brandenburg-gate','#place-east-side-gallery'],
  ] as const){
   expect((await page.goto(path))?.status()).toBe(200);
   await expect(page).toHaveTitle(title);
   expect(await page.locator('head meta[name=description]').getAttribute('content')).toContain(description);
   const route=page.locator('section[aria-labelledby="explore-itinerary"]');
   await expect(route.locator('h3')).toHaveCount(2);
   const stops=await route.getByRole('link').evaluateAll(links=>links.map(link=>link.getAttribute('href')!));
   expect(stops).toHaveLength(5);
   expect(stops[0]).toBe(first);
   expect(stops.at(-1)).toBe(last);
   for(const stop of stops)await expect(page.locator(stop)).toBeVisible();
  }
 }finally{await context.close();}
});

test('Explore sends bounded interactions only with analytics consent',async({page})=>{
 test.skip(!enabled,'Requires the isolated Explore fixture');
 type Event={event_name:string;explore:Record<string,unknown>;metadata:Record<string,unknown>};
 const events:Event[]=[];
 page.on('request',request=>{
  if(request.method()==='POST'&&request.url().endsWith('/api/v1/analytics/events')){
   const payload=request.postDataJSON() as Event;
   if(payload.event_name.startsWith('EXPLORE_')) events.push(payload);
  }
 });
 await page.route('https://tiles.example.test/**',route=>route.abort('failed'));
 await page.route('https://www.google.com/maps/**',route=>route.fulfill({body:'Fixture map destination'}));
 const privateText='No-match privacy fixture';
 await page.goto('/en/explore');
 await page.getByRole('button',{name:shell.en.reject,exact:true}).click();
 const submit=async()=>{
  await page.getByRole('combobox',{name:'City'}).fill(privateText);
  await page.getByRole('button',{name:'Discover a city',exact:true}).click();
  await expect(page.getByText('No guide found for this city.')).toBeVisible();
 };
 await submit();
 expect(events).toHaveLength(0);
 expect(await page.evaluate(()=>localStorage.getItem('hoptrip.session.v2'))).toBeNull();
 await page.goto('/en/explore');
 const settings=page.getByRole('button',{name:shell.en.settings,exact:true});
 await settings.click();
 await page.locator('.consent-panel input[type=checkbox]').first().check();
 await page.getByRole('button',{name:shell.en.save,exact:true}).click();
 const searchAccepted=page.waitForResponse(response=>response.url().endsWith('/analytics/events')&&
  response.request().method()==='POST'&&response.request().postDataJSON().event_name==='EXPLORE_SEARCH');
 await submit();
 expect((await searchAccepted).status()).toBe(202);
 expect(events[0]).toMatchObject({
  event_name:'EXPLORE_SEARCH',explore:{result_count:0,search_kind:'form'},metadata:{locale:'en',page_type:'explore'},
 });
 await page.goto('/en/explore');
 await page.getByRole('link',{name:/Example · Test/}).click();
 await expect.poll(()=>events.filter(event=>event.event_name==='EXPLORE_CITY_VIEW').length).toBe(1);
 const view=events.find(event=>event.event_name==='EXPLORE_CITY_VIEW')!;
 expect(view.explore).toEqual({city_id:expect.any(Number),entry:'explore'});
 if(process.env.EXPLORE_MAP_ENABLED==='true'){
  await page.getByRole('button',{name:'Show on map · Place 0'}).click();
  await expect.poll(()=>events.filter(event=>event.event_name==='EXPLORE_MAP_OPEN').length).toBe(1);
  expect(events).toContainEqual(expect.objectContaining({
   event_name:'EXPLORE_ATTRACTION_SELECT',explore:{city_id:view.explore.city_id,place_id:'test-0',rank:1},
  }));
  expect(events).toContainEqual(expect.objectContaining({
   event_name:'EXPLORE_MAP_OPEN',explore:{city_id:view.explore.city_id,map_trigger:'place'},
  }));
  const list=page.getByRole('button',{name:'List',exact:true});
  if(await list.isVisible())await list.click();
 }
 await page.getByRole('link',{name:'Open in Google Maps · Place 0'}).click();
 await expect.poll(()=>events.filter(event=>event.event_name==='EXPLORE_GOOGLE_MAPS_CLICK').length).toBe(1);
 await page.goto('/en/explore/it/rome?origin=WRO');
 await page.locator('[data-explore-flights]').click();
 await expect.poll(()=>events.filter(event=>event.event_name==='EXPLORE_FLIGHT_CTA_CLICK').length).toBe(1);
 expect(events).toContainEqual(expect.objectContaining({
  event_name:'EXPLORE_FLIGHT_CTA_CLICK',explore:{city_id:expect.any(Number),flight_kind:'city',placement:'guide_header'},
 }));
 expect(JSON.stringify(events)).not.toMatch(/No-match|origin=WRO|https?:|latitude|longitude/);

 await page.goto(en);
 await expect.poll(()=>events.filter(event=>event.event_name==='EXPLORE_CITY_VIEW').length).toBe(3);
 await settings.click();
 await page.getByRole('button',{name:shell.en.reject,exact:true}).click();
 const count=events.length;
 await page.reload();
 await page.getByRole('link',{name:'Open in Google Maps · Place 0'}).click();
 expect(events).toHaveLength(count);
});
