import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {navigation} from '../src/lib/i18n/navigation';
import {localizedHref} from '../src/lib/i18n/routing';
import {directoryCopy} from '../src/lib/i18n/directory-copy';

test.beforeEach(async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('hoptrip.consent.v1',JSON.stringify({version:1,analytics:false,marketing:false,at:Date.now()})));
});

test('mobile menu and language links work with JavaScript disabled',async({browser},info)=>{
 const context=await browser.newContext({javaScriptEnabled:false,baseURL:info.project.use.baseURL,viewport:{width:320,height:844}});
 try{
  const page=await context.newPage();
  await page.goto('/saved');
  await page.locator('.header-language > summary').click();
  await page.locator('.language-switcher a[lang="en"]').click();
  await expect(page).toHaveURL(/\/en\/saved$/);
  await page.locator('.site-nav-mobile > summary').click();
  await page.getByRole('navigation',{name:navigation.en.main}).getByRole('link',{name:navigation.en.cityBreak}).click();
  await expect(page).toHaveURL(/\/en\/city-break$/);
 }finally{await context.close();}
});
for(const locale of ['pl','en','ru','uk'] as const)test(`${locale}: primary journeys, hash history and secondary information`,async({page},info)=>{
 test.setTimeout(120000);
 const labels=navigation[locale];
 const mobile=info.project.name==='mobile';
 await page.setViewportSize(mobile?{width:320,height:844}:{width:1440,height:900});
 await page.goto(localizedHref('/saved',locale));
 const nav=page.getByRole('navigation',{name:labels.main,exact:true});
 const disclosure=page.locator(mobile?'.site-nav-mobile':'.site-nav-more');
 const trigger=disclosure.locator('summary');
 const openMenu=async()=>{
  if((await disclosure.getAttribute('open'))===null)await trigger.press('Enter');
  await expect(disclosure).toHaveAttribute('open','');
 };
 await openMenu();
 const explore=process.env.EXPLORE_ENABLED==='true'&&(locale==='pl'||locale==='en');
 await expect(nav.getByRole('link')).toHaveText([
  labels.flights,labels.cityBreak,...(explore?[labels.explore]:[]),labels.saved,labels.weekend,labels.destinations,labels.budget,
 ]);
 for(const link of await nav.getByRole('link').all()){
  await expect(link).toBeVisible();
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
 }
 await nav.getByRole('link',{name:labels.destinations,exact:true}).focus();
 await page.keyboard.press('Escape');
 await expect(disclosure).not.toHaveAttribute('open','');
 await expect(trigger).toBeFocused();
 for(const [key,route] of [['budget','/info/trip-budget'],['saved','/saved'],['weekend','/tanie-loty-na-weekend'],['cityBreak','/city-break'],['flights','/deals']] as const){
  await openMenu();
  await nav.getByRole('link',{name:labels[key],exact:true}).click();
  await expect(page).toHaveURL(new URL(localizedHref(route,locale),info.project.use.baseURL).href);
  await openMenu();
  await expect(nav.getByRole('link',{name:labels[key],exact:true})).toHaveAttribute('aria-current','page');
  await expect(nav.locator('[aria-current]')).toHaveCount(1);
 }
 await nav.getByRole('link',{name:labels.destinations,exact:true}).click();
 await expect(page).toHaveURL(new URL(localizedHref('/destinations',locale),info.project.use.baseURL).href);
 await expect(page.getByRole('heading',{level:1})).toHaveText(directoryCopy[locale].heading);
 await openMenu();
 await expect(nav.getByRole('link',{name:labels.destinations,exact:true})).toHaveAttribute('aria-current','page');
 await page.goBack();await openMenu();await expect(nav.getByRole('link',{name:labels.flights,exact:true})).toHaveAttribute('aria-current','page');
 await page.goForward();await openMenu();await expect(nav.getByRole('link',{name:labels.destinations,exact:true})).toHaveAttribute('aria-current','page');
 // Country anchors keep the directory selected; legacy home bookmarks still work.
 await page.evaluate(()=>{location.hash='country-IT';});
 await openMenu();
 await expect(nav.getByRole('link',{name:labels.destinations,exact:true})).toHaveAttribute('aria-current','page');
 await page.goto(localizedHref('/#home-destinations',locale));
 await expect(page.locator('#home-destinations')).toBeInViewport();
 await openMenu();
 await expect(nav.getByRole('link',{name:labels.destinations,exact:true})).toHaveAttribute('aria-current','location');
 await nav.getByRole('link',{name:labels.destinations,exact:true}).click();
 await expect(page).toHaveURL(new URL(localizedHref('/destinations',locale),info.project.use.baseURL).href);
 await openMenu();
 await expect(nav.getByRole('link',{name:labels.destinations,exact:true})).toHaveAttribute('aria-current','page');
 const footer=page.locator('.footer-nav');
 for(const route of ['/info','/info/about','/info/contact','/info/privacy','/info/terms','/info/partners','/alerts','/city-break','/from/warszawa'])
  await expect(footer.locator(`a[href="${localizedHref(route,locale)}"]`)).toHaveCount(1);
 await footer.getByRole('link',{name:labels.howItWorks,exact:true}).click();
 await expect(page).toHaveURL(new URL(localizedHref('/info',locale),info.project.use.baseURL).href);
 await openMenu();
 await expect(nav.locator('[aria-current]')).toHaveCount(0);
 expect((await new AxeBuilder({page}).include('.site-header').include('.site-footer').analyze()).violations).toEqual([]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
