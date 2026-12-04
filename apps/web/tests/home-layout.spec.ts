import {test,expect} from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";
import {chooseOrigin} from './origin-helpers';

test.afterEach(async({request})=>{
 await request.post('http://127.0.0.1:8100/__test__/short-trips?enabled=false');
});

test("home layout comparison",async({page,request},testInfo)=>{
 const mobile=testInfo.project.name==="mobile";
 expect((await request.post('http://127.0.0.1:8100/__test__/short-trips?enabled=true&diverse=true')).ok()).toBe(true);
 await page.setViewportSize(mobile ? {width:390,height:844} : {width:1440,height:900});
 await page.goto("/");
 await expect(page.locator(".consent-panel")).toBeVisible();
 await page.evaluate(()=>document.fonts.ready);
 const phase=process.env.HOPTRIP_HOME_PHASE ?? "after";
 const dir=process.env.HOPTRIP_HOME_PHASE ? path.resolve("../../docs") : testInfo.outputDir;
 await fs.mkdir(dir,{recursive:true});
 const prefix=path.join(dir,`hoptrip-ht07-${phase}-${testInfo.project.name}`);
 await page.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
 await page.screenshot({path:prefix+"-consent.png"});
 if(phase!=="before") {
   const panel=await page.locator(".consent-panel").boundingBox();
   expect(panel!.y+panel!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
   await expect(page.getByRole("checkbox",{name:/Analityka HopTrip/})).not.toBeChecked();
   await expect(page.getByRole("checkbox",{name:/Travelpayouts Drive/})).not.toBeChecked();
 }
 await page.getByRole("button",{name:"Odrzuć opcjonalne",exact:true}).click();
 await page.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
 await page.screenshot({path:prefix+".png"});
 const firstCard=await page.locator(".home-featured .deal-card").first().boundingBox();
 await fs.writeFile(prefix+".json",JSON.stringify({viewport:page.viewportSize(),firstCardTop:firstCard?.y},null,2)+"\n");
 if(phase!=="before") {
   await expect(page.locator('.hero button[type="submit"]')).toBeInViewport();
   if(!mobile)expect(firstCard!.y).toBeLessThan(900);
   await expect(page.getByRole("combobox",{name:"Skąd",exact:true})).toHaveValue("");
   await chooseOrigin(page,"WRO");
   await expect(page.locator('.hero input[name="departure_from"]')).toBeVisible();
   await page.getByRole("combobox",{name:"Dokąd",exact:true}).fill("Mediolan");
   await page.locator('.hero .advanced-filters > summary').click();
   await page.locator('input[name="budget"]').fill("300");
   await page.getByRole("button",{name:"Szukaj lotów",exact:true}).click();
   await expect(page).toHaveURL(/destination=milan/);
   await expect(page).toHaveURL(/origin=WRO/);
   await expect(page).toHaveURL(/budget=300/);
 }
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
});
