import type {Page} from '@playwright/test';

export async function revealCatalogFilters(page:Page) {
 const toggle=page.locator('.catalog-filter-toggle');
 if(await toggle.isVisible()&&await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
}
