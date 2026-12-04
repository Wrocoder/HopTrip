import type {Locator,Page} from '@playwright/test';

export async function selectLanguage(page:Page,link:Locator) {
 await page.locator('.header-language > summary').click();
 await link.click();
}

export async function revealSiteLinks(page:Page,secondary=false) {
 const mobile=page.locator('.site-nav-mobile');
 const disclosure=await mobile.isVisible()?mobile:secondary?page.locator('.site-nav-more'):null;
 if(disclosure && (await disclosure.getAttribute('open'))===null)await disclosure.locator('summary').click();
}
