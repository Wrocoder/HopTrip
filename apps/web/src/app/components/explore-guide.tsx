import styles from './explore.module.css';
import type {Metadata} from 'next';
import Image from 'next/image';
import {cache} from 'react';
import {notFound} from 'next/navigation';
import {ApiError,getExploreGuide,searchExploreCities,type ExploreGuide,type ExplorePlace} from '../../lib/api';
import {localizedHref} from '../../lib/i18n/routing';
import {countryLabel} from '../../lib/country-label';
import {cityGuideHref,googleMapsHref,tileProvider,type ExploreLocale} from '../../lib/explore';
import {loadExploreFlightsHref} from '../../lib/explore-integration';
import {exploreAbsoluteUrl,exploreAlternates,exploreIndexingEnabled} from '../../lib/explore-seo';
import {exploreCopy as copy} from '../../lib/i18n/explore-copy';
import {ExploreLink,ExploreView} from './explore-analytics';
import {ExplorePlaces} from './explore-places';
import {ExploreSearch} from './explore-search';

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
 try{return await searchExploreCities(q,locale);}
 catch(e){if(e instanceof ApiError&&e.status===429)return null;throw e;}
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
function PlacePhoto({place,locale}:{place:ExplorePlace;locale:ExploreLocale}){
 const photo=place.photo;
 if(!photo)return null;
 const labels=copy[locale];
 return <figure className={styles.photo}>
  <Image src={`/media/explore/${photo.asset}.jpg`} width={photo.width} height={photo.height}
   unoptimized loading={place.rank===1?'eager':'lazy'} fetchPriority={place.rank===1?'high':undefined} alt={place.name}/>
  <figcaption>{photo.author} · <a href={photo.source}>{labels.commons}</a> ·{' '}
   <a href={photo.license_url}>{photo.license}</a> · {labels.unchanged}
  </figcaption>
 </figure>;
}
export async function exploreMetadata({params,searchParams}:ExploreProps):Promise<Metadata>{
 const {key,path,locale,about}=route(await params),t=copy[locale];
 const guide=key?await readGuide(key,locale):null;
 const title=guide?`${guide.name} (${guide.region}) · ${t.places}`:about?t.methodology:t.title;
 const description=guide?t.guideDescription(guide.name,guide.region,guide.items.length):about?t.editorial:t.description;
 const canonical=localizedHref(path,locale);
 const index=exploreIndexingEnabled() && !Object.keys(await searchParams).length &&
  (guide!==null || Boolean((await readCities('',locale))?.length));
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
  const flightsHref=await loadExploreFlightsHref(g.destination_slug,query.origin,locale);
  const provider=g.items.every(p=>Math.abs(p.latitude)<=85) ? tileProvider(process.env) : null;
  return <main className="page-shell"><article className={styles.guide}><a href={localizedHref('/explore',locale)}>{t.back}</a>
   <ExploreView cityId={g.id}/>
   {exploreIndexingEnabled() && !Object.keys(query).length && <GuideStructuredData guide={g} path={path} locale={locale}/>}
   <header className={styles.guideHeader}>
   <h1>{g.name} · {t.places} ({g.items.length})</h1><p>{g.intro}</p>
   <p>{t.date}: <time dateTime={g.reviewed_at}>{new Intl.DateTimeFormat(locale,{dateStyle:'long',timeZone:'UTC'}).format(new Date(g.reviewed_at))}</time></p>
   <p><ExploreLink className="button button-secondary" data-explore-flights href={flightsHref}
    event="EXPLORE_FLIGHT_CTA_CLICK" context={{city_id:g.id,flight_kind:g.destination_slug?'city':'catalog',placement:'guide_header'}}>
    {g.destination_slug?t.cityFlights:t.flights}</ExploreLink></p>
   </header>
   <ExplorePlaces cityId={g.id} provider={provider} locale={locale} items={g.items.map(p=>({
    point:{id:p.id,name:p.name,rank:p.rank,latitude:p.latitude,longitude:p.longitude},
    content:<><h2>{p.name}</h2><PlacePhoto place={p} locale={locale}/><p>{p.summary}</p>
    <p><ExploreLink href={googleMapsHref(p.latitude,p.longitude)} referrerPolicy="no-referrer"
     aria-label={t.googleMaps+' · '+p.name} event="EXPLORE_GOOGLE_MAPS_CLICK"
     context={{city_id:g.id,place_id:p.id,rank:p.rank}}>{t.googleMaps}</ExploreLink></p>
    <div className={styles.sources}>{p.sources.map(s=><a key={s.url} href={s.url}>{s.label} · {p.name}</a>)}</div>
    </>,
   }))}/>
   <p>{methodology}</p>
  </article></main>;
 }
 const raw=query.q,q=typeof raw==='string'?raw.trim().slice(0,100):'';
 const cities=await readCities(q,locale);
 return <main className="page-shell"><h1>{t.title}</h1>
  {q && cities!==null && <ExploreView resultCount={cities.length}/>}
  <ExploreSearch key={q} initialQuery={q} action={localizedHref(path,locale)} locale={locale}/>
  {cities===null?<p role="status">{t.rateLimited}</p>:cities.length?<ul className={styles.cityGrid}>{cities.map(c=><li key={c.id}>
   <a href={cityGuideHref(c,locale)}><strong>{c.name}</strong> · {c.region}, {countryLabel(c.country,locale) ?? c.country.toUpperCase()}</a>
  </li>)}</ul>:<p>{t.empty} <a href={localizedHref('/deals',locale)}>{t.flights}</a></p>}
  <p>{methodology}</p>
 </main>;
}
