import {test,expect} from '@playwright/test';

test('Explore mobile lab on the local production build',async({browser,browserName,request},info)=>{
 test.skip(process.env.HOPTRIP_EXPLORE_LAB!=='1'||info.project.name!=='desktop'||browserName!=='chromium',
  'Opt-in local Chromium lab');
 test.setTimeout(120000);
 const baseURL=String(info.project.use.baseURL);
 expect(new URL(baseURL).hostname).toBe('127.0.0.1');
 const results=[];
 for(const path of ['/','/deals','/en/explore/it/example']){
  expect((await request.get(path)).ok()).toBe(true);
  for(let sample=0;sample<3;sample++){
   const context=await browser.newContext({baseURL,viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1});
   try{
    const page=await context.newPage();
    await page.route('https://**',route=>route.abort());
    const cdp=await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
    await cdp.send('Network.emulateNetworkConditions',{
     offline:false,latency:150,downloadThroughput:1600000/8,uploadThroughput:750000/8,
    });
    await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
    let bytes=0;
    cdp.on('Network.loadingFinished',event=>{bytes+=event.encodedDataLength;});
    await page.addInitScript(()=>{
     localStorage.setItem('hoptrip.consent.v1',JSON.stringify({version:1,analytics:false,marketing:false,at:Date.now()}));
     const metrics={lcp:0,cls:0,lcpElement:''};
     Object.assign(window,{exploreLab:metrics});
     new PerformanceObserver(list=>{
      for(const entry of list.getEntries() as (PerformanceEntry & {element?:Element})[]){
       metrics.lcp=entry.startTime;
       metrics.lcpElement=entry.element?.tagName??'';
      }
     }).observe({type:'largest-contentful-paint',buffered:true});
     new PerformanceObserver(list=>{
      for(const entry of list.getEntries() as (PerformanceEntry & {hadRecentInput:boolean;value:number})[]){
       if(!entry.hadRecentInput)metrics.cls+=entry.value;
      }
     }).observe({type:'layout-shift',buffered:true});
    });
    const response=await page.goto(path,{waitUntil:'networkidle'});
    expect(response?.ok()).toBe(true);
    await expect.poll(()=>page.evaluate(()=>Reflect.get(window,'exploreLab').lcp as number)).toBeGreaterThan(0);
    const metrics=await page.evaluate(()=>({
     ...Reflect.get(window,'exploreLab') as {lcp:number;cls:number;lcpElement:string},
     ttfb:(performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).responseStart,
    }));
    results.push({path,bytes,...metrics});
   }finally{await context.close();}
  }
 }
 await info.attach('explore-mobile-lab',{body:JSON.stringify(results,null,2),contentType:'application/json'});
 console.log(JSON.stringify(results));
});
