import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.skip(process.env.EXPLORE_ENABLED!=='true','Requires the isolated Explore fixture');

test('Explore cards show published guides and link directly to the reviewed places',async({page,request},info)=>{
 await page.addInitScript(()=>localStorage.setItem('hoptrip.consent.v1',JSON.stringify({version:1,analytics:false,marketing:false,at:Date.now()})));
 await page.setViewportSize({width:info.project.name==='mobile'?320:1440,height:900});
 for(const [locale,landing,heading,city,country,count,action] of [
  ['pl','/explore','Co warto zobaczyć?','Rzym','Włochy','5 miejsc','Zobacz atrakcje'],
  ['en','/en/explore','What’s worth seeing?','Rome','Italy','5 places','See attractions'],
 ] as const){
  await page.goto(landing);
  await expect(page.getByRole('heading',{name:heading,level:1})).toBeVisible();
  const cards=await page.locator('main ul a:has(h3)').evaluateAll(links=>
   links.map(link=>link.getAttribute('href')));
  const directory=await request.get(`http://127.0.0.1:8100/api/v1/explore/directory?locale=${locale}`);
  expect(directory.ok()).toBe(true);
  const published=await directory.json() as {country:string;slug:string}[];
  expect(published.length).toBeGreaterThan(20);
  expect(new Set(cards)).toEqual(new Set(published.map(({country,slug})=>`${landing}/${country}/${slug}`)));
  for(const path of ['at/vienna','hu/budapest','pt/lisbon']){
   const card=page.locator(`main a[href="${landing}/${path}"]`);
   await expect(card).toContainText(count);
   await expect(card.locator('img')).toHaveAttribute('srcset',/\d+w/);
  }
  const guide=page.getByRole('link',{name:new RegExp(`^${city} · .* ${country} · ${action}$`)});
  await expect(guide).toContainText(count);
  await expect(guide.locator('img')).toHaveAttribute('srcset',/\d+w/);
  await expect(guide.locator('..').getByText(/Sebastian Straub/)).toBeAttached();
  await expect(page.locator('main a[href*="draft-milan"]')).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await guide.click();
  await expect(page).toHaveURL(new RegExp(`${landing}/it/rome$`));
  await expect(page.locator('main ol > li')).toHaveCount(5);
  await expect(page.locator('html')).toHaveAttribute('lang',locale);
 }
});

for(const [country,destination] of [['at','vienna'],['hu','budapest'],['pt','lisbon']]){
 test(`${destination} guide links to flights in both languages`,async({page})=>{
  for(const prefix of ['', '/en']){
   await page.goto(`${prefix}/explore/${country}/${destination}`);
   await expect(page.locator('main ol > li')).toHaveCount(5);
   await expect(page.locator('[data-explore-flights]'))
    .toHaveAttribute('href',`${prefix}/deals?destination=${destination}`);
  }
 });
}

test('suggestions resolve aliases and preserve ambiguity with keyboard navigation',async({page},info)=>{
 await page.goto('/en/explore');
 const city=page.getByRole('combobox',{name:'City'});
 await city.fill('Example');
 const first=page.getByRole('option',{name:'Example · Second region, France'});
 const second=page.getByRole('option',{name:'Example · Test, Italy'});
 await expect(first).toBeVisible();
 await expect(second).toBeVisible();
 if(info.project.name==='mobile'){
  const options=await page.getByRole('listbox').boundingBox();
  const submit=await page.getByRole('button',{name:'Discover a city'}).boundingBox();
  expect(options!.y+options!.height).toBeLessThanOrEqual(submit!.y);
 }
 await city.press('ArrowDown');
 await expect(first).toHaveAttribute('aria-selected','true');
 await city.press('ArrowDown');
 await expect(second).toHaveAttribute('aria-selected','true');
 const axe=await new AxeBuilder({page}).include('main').analyze();
 expect(axe.violations.map(item=>item.id)).toEqual([]);
 await city.press('Escape');
 await expect(city).toHaveAttribute('aria-expanded','false');
 await city.fill('No city like this');
 await expect(page.getByText('No matching cities.')).toBeVisible();
 await city.fill('Lodz');
 await expect(second).toBeVisible();
 await city.press('ArrowDown');
 await city.press('Enter');
 await expect(page).toHaveURL(/\/en\/explore\/it\/example$/);
});

test('late suggestions cannot replace the current input and upstream loss has a fallback',async({page})=>{
 let release!:()=>void;
 const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route(url=>url.pathname==='/api/v1/explore/cities',async route=>{
  const query=new URL(route.request().url()).searchParams.get('q');
  if (query==='Slow'){
   await gate;
   await route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},json:[
    {id:101,country:'it',slug:'stale',region:'Test',name:'Stale result'},
   ]}).catch(()=>{});
  } else if (query==='Unavailable'){
   await route.fulfill({status:503,headers:{'access-control-allow-origin':'*'},json:{}});
  } else await route.continue();
 });
 try{
  await page.goto('/en/explore');
  const city=page.getByRole('combobox',{name:'City'});
  const slow=page.waitForRequest(url=>url.url().includes('q=Slow'));
  await city.fill('Slow');
  await slow;
  await expect(page.getByText('Searching for cities…')).toBeVisible();
  await city.fill('Roma');
  await expect(page.getByRole('option',{name:/Rome/})).toBeVisible();
  release();
  await expect(page.getByRole('option',{name:/Stale result/})).toHaveCount(0);
  await city.fill('Unavailable');
  await expect(page.getByText('Suggestions are temporarily unavailable.',{exact:false})).toBeVisible();
  await expect(page.getByRole('button',{name:'Discover a city'})).toBeEnabled();
 } finally {release();}
});

test('all curated cities are searchable in both locales',async({request})=>{
 const endpoint='http://127.0.0.1:8100/api/v1/explore/cities';
 for(const [country,slug,pl,en] of [
  ['it','rome','Rzym','Rome'],['es','barcelona','Barcelona','Barcelona'],
  ['fr','paris','Paryż','Paris'],['cz','prague','Praga','Prague'],['pl','krakow','Krakow','Kraków'],
  ['at','vienna','Wiedeń','Vienna'],['hu','budapest','Budapeszt','Budapest'],['pt','lisbon','Lizbona','Lisbon'],
  ['at','vienna','Wien','Wien'],['pt','lisbon','Lisboa','Lisboa'],
 ]){
  for(const [locale,query] of [['pl',pl],['en',en]]){
   const response=await request.get(endpoint+'?'+new URLSearchParams({locale,q:query}));
   expect(response.ok()).toBe(true);
   expect(await response.json()).toEqual(expect.arrayContaining([
    expect.objectContaining({country,slug}),
   ]));
  }
 }
});

test('a disabled map retains Google Maps links',async({page})=>{
 test.skip(process.env.EXPLORE_MAP_ENABLED==='true','Run with the map disabled');
 await page.goto('/en/explore/it/example');
 await expect(page.getByRole('button',{name:'Show map',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Map',exact:true})).toHaveCount(0);
 await expect(page.getByRole('link',{name:'Open in Google Maps · Place 0'})).toBeVisible();
});

test('city guide shows verified place metadata and official source links',async({page},info)=>{
 await page.addInitScript(()=>localStorage.setItem('hoptrip.consent.v1',JSON.stringify({version:1,analytics:false,marketing:false,at:Date.now()})));
 await page.setViewportSize({width:info.project.name==='mobile'?320:1440,height:840});
 await page.goto('/explore/es/barcelona');
 await expect(page.getByRole('heading',{name:'Barcelona — co warto zobaczyć?',level:1})).toBeVisible();
 const breadcrumb=page.getByRole('navigation',{name:'Ścieżka nawigacji'});
 await expect(breadcrumb.getByRole('link')).toHaveAttribute('href','/explore');
 await expect(breadcrumb.locator('[aria-current="page"]')).toHaveText('Barcelona');
 await expect(page.locator('main header time')).toHaveAttribute('datetime',/^\d{4}-/);
 await expect(page.getByRole('link',{name:'Znajdź tanie loty do Barcelony'})).toHaveAttribute('href','/deals?destination=barcelona');
 await expect(page.locator('main header img').first()).toHaveAttribute('srcset',/\d+w/);
 const place=page.locator('#place-sagrada-familia');
 await expect(place.getByRole('heading')).toHaveText('Sagrada Família');
 await expect(place.getByText('Zabytek',{exact:true})).toBeVisible();
 const official=place.getByRole('link',{name:'Oficjalna strona · Sagrada Família'});
 await expect(official).toHaveAttribute('href','https://sagradafamilia.org/en/history-of-the-temple');
 const sources=place.getByText('Źródła informacji',{exact:true});
 await sources.click();
 await expect(place.getByRole('link',{name:'Wikidata · Sagrada Família'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test.describe('configured tile provider',()=>{
 test.skip(process.env.EXPLORE_MAP_ENABLED!=='true','Requires a fixture tile template');

 test('map loads on demand and keeps marker and list selection synchronized',async({page},info)=>{
  const tiles:string[]=[];
  await page.route('https://tiles.example.test/**',async route=>{
   tiles.push(route.request().url());
   await route.fulfill({contentType:'image/png',body:Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jCdoAAAAASUVORK5CYII=','base64')});
  });
  const narrow=info.project.name==='mobile';
  await page.setViewportSize({width:narrow?320:1280,height:820});
  await page.goto('/en/explore/it/example');
  await expect(page.locator('main ol > li')).toHaveCount(5);
  await expect(page.locator('[data-map-status]')).toHaveCount(0);
  expect(tiles).toHaveLength(0);
  const external=page.getByRole('link',{name:'Open in Google Maps · Place 0'});
  const maps=new URL((await external.getAttribute('href'))!);
  expect(maps.searchParams.get('query')).toBe('41.889373,12.492438');
  const map=page.locator('[data-map-status]');
  const list=page.locator('main ol');
  const open=page.getByRole('button',{name:narrow?'Map':'Show map',exact:true});
  await open.click();
  await expect(map).toHaveAttribute('data-map-status','ready');
  const zoom=await map.getByRole('button',{name:'Zoom in'}).boundingBox();
  expect(zoom!.width).toBeGreaterThanOrEqual(44);
  expect(zoom!.height).toBeGreaterThanOrEqual(44);
  if(narrow){
   await expect(list).toBeHidden();
   const pan=page.getByRole('button',{name:'Pan the map',exact:true});
   await expect(map).not.toHaveClass(/leaflet-touch-drag/);
   await pan.click();
   await expect(map).toHaveClass(/leaflet-touch-drag/);
   await pan.click();
   await expect(map).not.toHaveClass(/leaflet-touch-drag/);
  }else{
   const panel=page.getByRole('region',{name:'Map of places',exact:true});
   const listBox=(await list.boundingBox())!;
   const panelBox=(await panel.boundingBox())!;
   expect(panelBox.x).toBeGreaterThan(listBox.x+listBox.width-1);
   expect(listBox.width/(listBox.width+panelBox.width)).toBeCloseTo(.55,2);
   await expect(panel).toHaveCSS('position','sticky');
  }
  expect(tiles.length).toBeGreaterThan(0);
  const pin=page.getByRole('button',{name:'2. Place 1'});
  await expect(pin).toHaveCSS('display','grid');
  await pin.focus();
  await pin.press('Space');
  await expect(pin).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#place-test-1')).toHaveAttribute('data-selected','true');
  const jump=page.getByRole('link',{name:'Read about this place · Place 1'});
  await expect(jump).toHaveAttribute('href','#place-test-1');
  await jump.click();
  await expect(page.locator('#place-test-1')).toBeFocused();
  await expect(page).toHaveURL(/#place-test-1$/);
  if(narrow)await expect(map).toHaveCount(0);
  await page.getByRole('button',{name:'Show on map · Place 3'}).focus();
  await page.getByRole('button',{name:'Show on map · Place 3'}).press('Enter');
  await expect(page.getByRole('button',{name:'4. Place 3'})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('region',{name:'Map of places',exact:true})).toBeFocused();
  await expect(page.getByRole('link',{name:'Fixture tiles'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const axe=await new AxeBuilder({page}).include('main').analyze();
  expect(axe.violations.map(item=>item.id)).toEqual([]);
  await page.getByRole('button',{name:narrow?'List':'Hide map',exact:true}).click();
  await expect(page.locator('[data-map-status]')).toHaveCount(0);
 });

 test('tile failures retain list navigation',async({page},info)=>{
  await page.route('https://tiles.example.test/**',route=>route.abort('failed'));
  const narrow=info.project.name==='mobile';
  await page.goto('/explore/it/example');
  await page.getByRole('button',{name:narrow?'Mapa':'Pokaż mapę',exact:true}).click();
  await expect(page.locator('[data-map-status]')).toHaveAttribute('data-map-status','error');
  await expect(page.getByText(/Mapa jest chwilowo niedostępna/)).toBeVisible();
  if(narrow)await page.getByRole('button',{name:'Lista',exact:true}).click();
  await expect(page.getByRole('link',{name:'Otwórz w Google Maps · Obiekt 0'})).toBeVisible();
  await expect(page.locator('main ol > li')).toHaveCount(5);
 });
});
