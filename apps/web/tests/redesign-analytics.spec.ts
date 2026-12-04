import {test,expect} from '@playwright/test';

test.skip(process.env.EXPLORE_ENABLED!=='true','Requires the published Explore fixture');

for(const analytics of [false,true])test(`card and guide clicks respect analytics consent = ${analytics}`,async({page})=>{
 const names=['DEAL_CARD_CLICK','EXPLORE_FLIGHT_TO_GUIDE','EXPLORE_CITY_CARD_CLICK'];
 const events:{name:string;status:number;payload:Record<string,unknown>}[]=[];
 page.on('response',response=>{
  if(response.request().method()!=='POST'||!response.url().endsWith('/api/v1/analytics/events'))return;
  const payload=response.request().postDataJSON();
  if(names.includes(payload.event_name))events.push({name:payload.event_name,status:response.status(),payload});
 });
 await page.addInitScript(analytics=>localStorage.setItem('hoptrip.consent.v1',JSON.stringify({version:1,analytics,marketing:false,at:Date.now()})),analytics);
 await page.goto('/en/deals?origin=WRO&budget=300&utm_campaign=private-click-text&email=private@example.test');
 await page.locator('.deal-card-link[href*="/browser-deal?"]').click();
 await page.locator('#trip-stay [data-explore-guide]').click();
 await expect(page).toHaveURL(/\/explore\/es\/barcelona\?/);
 if(analytics)await expect.poll(()=>events.some(event=>event.name==='EXPLORE_FLIGHT_TO_GUIDE')).toBe(true);
 await page.goto('/en/explore?q=Barc&email=private@example.test');
 await page.getByRole('link',{name:/Barcelona.*See attractions/}).click();
 await expect(page).toHaveURL(/\/explore\/es\/barcelona$/);
 if(analytics){
  await expect.poll(()=>events.map(event=>event.name).sort()).toEqual([...names].sort());
  expect(events.every(event=>event.status===202)).toBe(true);
  expect(events.find(event=>event.name==='DEAL_CARD_CLICK')?.payload.deal_slug).toBe('browser-deal');
  for(const event of events.filter(event=>event.name.startsWith('EXPLORE_')))expect(event.payload.explore).toEqual({city_id:expect.any(Number)});
  expect(JSON.stringify(events)).not.toMatch(/private-click-text|private@example|returnTo|Barc|https?:|latitude|longitude/);
 }else{
  expect(events).toEqual([]);
  expect(await page.evaluate(()=>localStorage.getItem('hoptrip.session.v2'))).toBeNull();
 }
});
