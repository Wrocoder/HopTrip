import styles from './explore.module.css';
import type {Metadata} from 'next';
import Image from 'next/image';
import {cache} from 'react';
import {notFound} from 'next/navigation';
import {ApiError,getExploreGuide,searchExploreCities,type ExplorePlace} from '../../lib/api';
import {localizedHref,languageAlternates} from '../../lib/i18n/routing';
import {countryLabel} from '../../lib/country-label';
import {cityGuideHref,googleMapsHref,tileProvider,type ExploreLocale} from '../../lib/explore';
import {loadExploreFlightsHref} from '../../lib/explore-integration';
import {exploreCopy as copy} from '../../lib/i18n/explore-copy';
import {ExplorePlaces} from './explore-places';
import {ExploreSearch} from './explore-search';

export type ExploreParams={locale?:string;city?:string[]};
function route(params:ExploreParams) {
 const locale=params.locale??'pl', parts=params.city??[];
 if(process.env.EXPLORE_ENABLED!=='true'||(locale!=='pl'&&locale!=='en')||params.locale==='pl')notFound();
 if(parts.length && (parts.length!==2||!/^[a-z]{2}$/.test(parts[0])||parts[1].length>100||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(parts[1])))notFound();
 return {locale:locale as ExploreLocale,key:parts.join('/'),path:['/explore',...parts].join('/')};
}
const readGuide=cache(async(key:string,locale:ExploreLocale)=>{
 try{return await getExploreGuide(key,locale);}
 catch(e){if(e instanceof ApiError&&e.status===404)notFound();throw e;}
});
function PlacePhoto({place,locale}:{place:ExplorePlace;locale:ExploreLocale}){
 const photo=place.photo;
 if(!photo)return null;
 const labels=copy[locale];
 return <figure className={styles.photo}>
  <Image src={`/media/explore/${photo.asset}.jpg`} width={photo.width} height={photo.height}
   unoptimized loading="lazy" alt={place.name}/>
  <figcaption>{photo.author} · <a href={photo.source}>{labels.commons}</a> ·{' '}
   <a href={photo.license_url}>{photo.license}</a> · {labels.unchanged}
  </figcaption>
 </figure>;
}
export async function exploreMetadata({params}:{params:Promise<ExploreParams>}):Promise<Metadata>{
 const {key,path,locale}=route(await params);
 const title=key?(await readGuide(key,locale)).name+' · '+copy[locale].places:copy[locale].title;
 return {title,robots:{index:false,follow:false},alternates:{canonical:localizedHref(path,locale),languages:languageAlternates(path,['pl','en'])}};
}
export async function ExplorePage({params,searchParams}:{params:Promise<ExploreParams>;searchParams:Promise<{q?:string|string[];origin?:string|string[]}>}){
 const {locale,key,path}=route(await params),t=copy[locale];
 if(key){
  const g=await readGuide(key,locale);
  const flightsHref=await loadExploreFlightsHref(g.destination_slug,(await searchParams).origin,locale);
  const provider=g.items.every(p=>Math.abs(p.latitude)<=85) ? tileProvider(process.env) : null;
  return <main className="page-shell"><article className={styles.guide}><a href={localizedHref('/explore',locale)}>{t.back}</a>
   <header className={styles.guideHeader}>
   <h1>{g.name} · {t.places} ({g.items.length})</h1><p>{g.intro}</p>
   <p>{t.date}: <time dateTime={g.reviewed_at}>{new Intl.DateTimeFormat(locale,{dateStyle:'long',timeZone:'UTC'}).format(new Date(g.reviewed_at))}</time></p>
   <p><a className="button button-secondary" data-explore-flights href={flightsHref}>{g.destination_slug?t.cityFlights:t.flights}</a></p>
   </header>
   <ExplorePlaces provider={provider} locale={locale} items={g.items.map(p=>({
    point:{id:p.id,name:p.name,rank:p.rank,latitude:p.latitude,longitude:p.longitude},
    content:<><h2>{p.name}</h2><PlacePhoto place={p} locale={locale}/><p>{p.summary}</p>
    <p><a href={googleMapsHref(p.latitude,p.longitude)} aria-label={t.googleMaps+' · '+p.name}>{t.googleMaps}</a></p>
    <div className={styles.sources}>{p.sources.map(s=><a key={s.url} href={s.url}>{s.label} · {p.name}</a>)}</div>
    </>,
   }))}/>
  </article></main>;
 }
 const raw=(await searchParams).q,q=typeof raw==='string'?raw.trim().slice(0,100):'';
 const cities=await searchExploreCities(q,locale);
 return <main className="page-shell"><h1>{t.title}</h1>
  <ExploreSearch key={q} initialQuery={q} action={localizedHref(path,locale)} locale={locale}/>
  {cities.length?<ul className={styles.cityGrid}>{cities.map(c=><li key={c.id}>
   <a href={cityGuideHref(c,locale)}><strong>{c.name}</strong> · {c.region}, {countryLabel(c.country,locale) ?? c.country.toUpperCase()}</a>
  </li>)}</ul>:<p>{t.empty} <a href={localizedHref('/deals',locale)}>{t.flights}</a></p>}
 </main>;
}
