import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.skip(process.env.EXPLORE_ENABLED!=='true','Requires the isolated Explore fixture');

test('suggestions resolve aliases and preserve ambiguity with keyboard navigation',async({page})=>{
 await page.goto('/en/explore');
 const city=page.getByRole('combobox',{name:'City'});
 await city.fill('Example');
 const first=page.getByRole('option',{name:'Example · Second region, France'});
 const second=page.getByRole('option',{name:'Example · Test, Italy'});
 await expect(first).toBeVisible();
 await expect(second).toBeVisible();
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
  await city.fill('Roma');
  await expect(page.getByRole('option',{name:/Rome/})).toBeVisible();
  release();
  await expect(page.getByRole('option',{name:/Stale result/})).toHaveCount(0);
  await city.fill('Unavailable');
  await expect(page.getByText('Suggestions are temporarily unavailable.',{exact:false})).toBeVisible();
  await expect(page.getByRole('button',{name:'Search'})).toBeEnabled();
 } finally {release();}
});

test('all five pilot names are searchable in both locales',async({request})=>{
 const endpoint='http://127.0.0.1:8100/api/v1/explore/cities';
 for(const [country,slug,pl,en] of [
  ['it','rome','Rzym','Rome'],['es','barcelona','Barcelona','Barcelona'],
  ['fr','paris','Paryż','Paris'],['cz','prague','Praga','Prague'],['pl','krakow','Krakow','Kraków'],
 ]){
  for(const [locale,query] of [['pl',pl],['en',en]]){
   const response=await request.get(endpoint+'?'+new URLSearchParams({locale,q:query}));
   expect(response.ok()).toBe(true);
   expect(await response.json()).toEqual(expect.arrayContaining([
    expect.objectContaining({country,slug:'preview-'+slug}),
   ]));
  }
 }
});

test('a disabled map retains Google Maps links',async({page})=>{
 test.skip(process.env.EXPLORE_MAP_ENABLED==='true','Run with the map disabled');
 await page.goto('/en/explore/it/example');
 await expect(page.getByRole('button',{name:'Show map',exact:true})).toHaveCount(0);
 await expect(page.getByRole('link',{name:'Open in Google Maps · Place 0'})).toBeVisible();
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
  await expect(page.locator('main ol li')).toHaveCount(5);
  await expect(page.locator('[data-map-status]')).toHaveCount(0);
  expect(tiles).toHaveLength(0);
  const external=page.getByRole('link',{name:'Open in Google Maps · Place 0'});
  const maps=new URL((await external.getAttribute('href'))!);
  expect(maps.searchParams.get('query')).toBe('41.889373,12.492438');
  await page.getByRole('button',{name:'Show map',exact:true}).click();
  await expect(page.locator('[data-map-status]')).toHaveAttribute('data-map-status','ready');
  expect(tiles.length).toBeGreaterThan(0);
  const pin=page.getByRole('button',{name:'2. Place 1'});
  await pin.focus();
  await pin.press('Space');
  await expect(pin).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#place-test-1')).toHaveAttribute('data-selected','true');
  await expect(page.getByRole('link',{name:'Read about this place · Place 1'})).toHaveAttribute('href','#place-test-1');
  await page.getByRole('button',{name:'Show on map · Place 3'}).focus();
  await page.getByRole('button',{name:'Show on map · Place 3'}).press('Enter');
  await expect(page.getByRole('button',{name:'4. Place 3'})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('link',{name:'Fixture tiles'})).toBeVisible();
  const mapBox=await page.locator('[data-map-status]').boundingBox();
  const listBox=await page.locator('main ol').boundingBox();
  expect(mapBox).not.toBeNull();
  expect(listBox).not.toBeNull();
  if(narrow) expect(listBox!.y).toBeGreaterThan(mapBox!.y);
  else expect(mapBox!.x).toBeGreaterThan(listBox!.x+listBox!.width-1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const axe=await new AxeBuilder({page}).include('main').analyze();
  expect(axe.violations.map(item=>item.id)).toEqual([]);
  await page.getByRole('button',{name:'Hide map',exact:true}).click();
  await expect(page.locator('[data-map-status]')).toHaveCount(0);
 });

 test('tile failures retain list navigation',async({page})=>{
  await page.route('https://tiles.example.test/**',route=>route.abort('failed'));
  await page.goto('/explore/it/example');
  await page.getByRole('button',{name:'Pokaż mapę',exact:true}).click();
  await expect(page.locator('[data-map-status]')).toHaveAttribute('data-map-status','error');
  await expect(page.getByText(/Mapa jest chwilowo niedostępna/)).toBeVisible();
  await expect(page.getByRole('link',{name:'Otwórz w Google Maps · Obiekt 0'})).toBeVisible();
  await expect(page.locator('main ol li')).toHaveCount(5);
 });
});
