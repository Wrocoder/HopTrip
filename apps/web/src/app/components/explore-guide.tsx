import styles from './explore.module.css';
import type {Metadata} from 'next';
import {cache} from 'react';
import {notFound} from 'next/navigation';
import {ApiError,getExploreDirectory,getExploreGuide,searchExploreCities,type ExploreGuide} from '../../lib/api';
import {localizedHref} from '../../lib/i18n/routing';
import {guideBudgetHref,guideFlightLocale,tileProvider,type ExploreLocale} from '../../lib/explore';
import {exploreCityPhoto} from '../../lib/destination-imagery';
import {localeNames} from '../../lib/i18n/config';
import {loadExploreFlightsHref} from '../../lib/explore-integration';
import {exploreAbsoluteUrl,exploreAlternates,exploreGuideDescription,exploreIndexingEnabled} from '../../lib/explore-seo';
import {exploreItinerary} from '../../lib/explore-itineraries';
import {exploreCopy as copy} from '../../lib/i18n/explore-copy';
import {ExploreLink,ExploreView} from './explore-analytics';
import {ExplorePlaces} from './explore-places';
import {ExploreLanding} from './explore-landing';
import {DestinationPhoto,DestinationPhotoCredit} from './destination-card';
import {ExplorePlaceCard} from './explore-place-card';
import {TripPlanningLinks} from './trip-planning-links';

export type ExploreParams={locale?:string;city?:string[]};
type ExploreQuery=Record<string,string|string[]|undefined>;
type ExploreProps={params:Promise<ExploreParams>;searchParams:Promise<ExploreQuery>};
function route(params:ExploreParams) {
 const locale=params.locale??'pl', parts=params.city??[];
 if(process.env.EXPLORE_ENABLED!=='true'||(locale!=='pl'&&locale!=='en')||params.locale==='pl')notFound();
 const about=parts.length===1 && parts[0]==='about';
 if(!about && parts.length && (parts.length!==2||!/^[a-z]{2}$/.test(parts[0])||parts[1].length>100||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(parts[1])))notFound();
 return {locale:locale as ExploreLocale,key:about?'':parts.join('/'),path:['/explore',...parts].join('/'),about};
}
const readGuide=cache(async(key:string,locale:ExploreLocale)=>{
 try{return await getExploreGuide(key,locale);}
 catch(e){if(e instanceof ApiError&&e.status===404)notFound();throw e;}
});
const readCities=cache(async(q:string,locale:ExploreLocale)=>{
 try{return {status:'ok',cities:await (q?searchExploreCities(q,locale):getExploreDirectory(locale))} as const;}
 catch(e){
  if(!(e instanceof ApiError))throw e;
  return {status:e.status===429?'rateLimited':'unavailable',cities:[]} as const;
 }
});

function GuideStructuredData({guide,path,locale}:{guide:ExploreGuide;path:string;locale:ExploreLocale}){
 const t=copy[locale];
 const url=exploreAbsoluteUrl(localizedHref(path,locale));
 const data={'@context':'https://schema.org','@graph':[
  {'@type':'BreadcrumbList',itemListElement:[
   {'@type':'ListItem',position:1,name:t.title,item:exploreAbsoluteUrl(localizedHref('/explore',locale))},
   {'@type':'ListItem',position:2,name:guide.name,item:url},
  ]},
  {'@type':'ItemList',name:t.places,numberOfItems:guide.items.length,itemListElement:guide.items.map(place=>({
   '@type':'ListItem',position:place.rank,item:{
    '@type':'TouristAttraction',name:place.name,description:place.summary,url:url+'#place-'+place.id,
    geo:{'@type':'GeoCoordinates',latitude:place.latitude,longitude:place.longitude},
   },
  }))},
 ]};
 return <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(data).replace(/</g,'\\u003c')}}/>;
}
const polishFlightCities=new Map([
 ['barcelona','Barcelony'], ['rome','Rzymu'], ['paris','Paryża'], ['prague','Pragi'], ['krakow','Krakowa'],
]);

function flightLabel(guide:ExploreGuide,locale:ExploreLocale) {
 const t=copy[locale];
 if(!guide.destination_slug)return t.flights;
 const name=locale==='en'?guide.name:polishFlightCities.get(guide.destination_slug);
 return name?t.namedFlights(name):t.cityFlights;
}
export async function exploreMetadata({params,searchParams}:ExploreProps):Promise<Metadata>{
 const {key,path,locale,about}=route(await params),t=copy[locale];
 const guide=key?await readGuide(key,locale):null;
 const hasItinerary=guide!==null && exploreItinerary(guide,locale)!==null;
 const title=guide?(hasItinerary?t.timedGuideTitle(guide.name):`${t.guideHeading(guide.name)} · ${guide.region}`):about?t.methodology:t.title;
 const description=guide?exploreGuideDescription(guide,locale,hasItinerary):about?t.editorial:t.description;
 const canonical=localizedHref(path,locale);
 const index=exploreIndexingEnabled() && !Object.keys(await searchParams).length &&
  (guide!==null || Boolean((await readCities('',locale)).cities.length));
 return {title,description,robots:{index,follow:index},alternates:{canonical,languages:exploreAlternates(path)},
  openGraph:{title,description,url:canonical,type:'website',locale:locale==='pl'?'pl_PL':'en_GB'},
  twitter:{card:'summary',title,description}};
}
export async function ExplorePage({params,searchParams}:ExploreProps){
 const {locale,key,path,about}=route(await params),t=copy[locale];
 const query=await searchParams;
 const methodology=<a href={localizedHref('/explore/about',locale)}>{t.methodology}</a>;
 if(about)return <main className="page-shell"><article className={styles.guide}>
  <a href={localizedHref('/explore',locale)}>{t.back}</a>
  <h1>{t.methodology}</h1><p>{t.editorial}</p><p>{t.review}</p><p>{t.data}</p>
  <p><a href={localizedHref('/info/contact',locale)}>{t.contact}</a>{' · '}
   <a href={localizedHref('/info/privacy',locale)}>{t.privacy}</a></p>
 </article></main>;
 if(key){
  const g=await readGuide(key,locale);
  const flightLocale=guideFlightLocale(locale,query.flightLocale);
  const flightsHref=await loadExploreFlightsHref(g.destination_slug,query.origin,flightLocale,query.returnTo);
  const budgetHref=guideBudgetHref(query.offer,query.returnTo,flightLocale);
  const provider=g.items.every(p=>Math.abs(p.latitude)<=85) ? tileProvider(process.env) : null;
  const photo=exploreCityPhoto(g);
  const itinerary=exploreItinerary(g,locale);
  return <main className="page-shell"><article className={styles.guide}>
   <nav className={styles.breadcrumb} aria-label={t.breadcrumb}>
    <a href={localizedHref('/explore',locale)}>{t.back}</a><span aria-hidden="true">/</span>
    <span aria-current="page">{g.name}</span>
   </nav>
   <ExploreView cityId={g.id}/>
   {exploreIndexingEnabled() && !Object.keys(query).length && <GuideStructuredData guide={g} path={path} locale={locale}/>}
   <header className={styles.guideHeader} data-photo={Boolean(photo)}>
    <div className={styles.guideIntro}>
     <h1>{t.guideHeading(g.name)}</h1>
     <p className={styles.guideDescription}>{g.intro}</p>
     <p className={styles.guideMeta}><strong>{t.placeCount(g.items.length)}</strong>
      <span>{t.date}: <time dateTime={g.reviewed_at}>{new Intl.DateTimeFormat(locale,{dateStyle:'long',timeZone:'UTC'}).format(new Date(g.reviewed_at))}</time></span>
     </p>
     <ExploreLink className="button" data-explore-flights href={flightsHref} hrefLang={flightLocale}
      event="EXPLORE_FLIGHT_CTA_CLICK" context={{city_id:g.id,flight_kind:g.destination_slug?'city':'catalog',placement:'guide_header'}}>
      <span>{flightLabel(g,locale)}{flightLocale!==locale&&<> · <span lang={flightLocale}>{localeNames[flightLocale]}</span></>}</span>
     </ExploreLink>
     <TripPlanningLinks locale={locale} targetLocale={flightLocale} offerBudget={budgetHref}/>
    </div>
    {photo&&<div className={styles.guidePhoto}>
     <DestinationPhoto slug={photo} locale={locale} eager
      sizes="(max-width: 720px) calc(100vw - 32px), (max-width: 1344px) 44vw, 560px"/>
     <DestinationPhotoCredit slug={photo} locale={locale}/>
    </div>}
   </header>
   {itinerary&&<section className={styles.itinerary} aria-labelledby="explore-itinerary">
    <h2 id="explore-itinerary">{t.itinerary}</h2>
    <div className={styles.itineraryDays}>
     {itinerary.map((day,index)=><div key={index}>
      <h3>{t.itineraryDay(index+1)}</h3>
      <p>{day.description}</p>
      <ul>{day.stops.map(stop=><li key={stop.id}><a className="text-link" href={`#place-${stop.id}`}>{stop.name}</a></li>)}</ul>
     </div>)}
    </div>
   </section>}
   <ExplorePlaces cityId={g.id} provider={provider} locale={locale} items={g.items.map(p=>({
    point:{id:p.id,name:p.name,rank:p.rank,latitude:p.latitude,longitude:p.longitude},
    content:<ExplorePlaceCard place={p} locale={locale} cityId={g.id}/>,
   }))}/>
   <p>{methodology}</p>
  </article></main>;
 }
 const raw=query.q,q=typeof raw==='string'?raw.trim().slice(0,100):'';
 const result=await readCities(q,locale);
 return <ExploreLanding locale={locale} q={q} result={result}/>;
}
