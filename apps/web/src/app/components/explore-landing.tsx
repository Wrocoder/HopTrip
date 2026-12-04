import type {ExploreCityResult} from '../../lib/api';
import {countryLabel} from '../../lib/country-label';
import {exploreCityPhoto} from '../../lib/destination-imagery';
import {cityGuideHref,type ExploreLocale} from '../../lib/explore';
import {exploreCopy} from '../../lib/i18n/explore-copy';
import {localizedHref} from '../../lib/i18n/routing';
import {DestinationPhoto,DestinationPhotoCredit} from './destination-card';
import {ExploreLink,ExploreView} from './explore-analytics';
import {ExploreSearch} from './explore-search';
import styles from './explore.module.css';

function ExploreCityCard({city,locale,eagerPhoto}:{city:ExploreCityResult;locale:ExploreLocale;eagerPhoto:boolean}) {
 const t=exploreCopy[locale], photo=exploreCityPhoto(city)??'';
 const location=`${city.region}, ${countryLabel(city.country,locale) ?? city.country.toUpperCase()}`;
 return <li className={styles.cityCard}>
  <ExploreLink className={styles.cityLink} href={cityGuideHref(city,locale)} aria-label={`${city.name} · ${location} · ${t.attractions}`}
   event="EXPLORE_CITY_CARD_CLICK" context={{city_id:city.id}}>
   <DestinationPhoto slug={photo} locale={locale} eager={eagerPhoto} className={styles.cityPhoto}
    sizes="(max-width: 560px) clamp(80px, 24vw, 112px), (max-width: 960px) calc((100vw - 56px) / 2), (max-width: 1344px) calc((100vw - 112px) / 3), 410px"/>
   <div className={styles.cityContent}>
    <h3>{city.name}</h3>
    <p>{location}</p>
    {city.places_count!==undefined && <p className={styles.placeCount}>{t.placeCount(city.places_count)}</p>}
    <span className={styles.cityAction}>{t.attractions}<span aria-hidden="true">→</span></span>
   </div>
  </ExploreLink>
  <DestinationPhotoCredit slug={photo} locale={locale}/>
 </li>;
}

export function ExploreLanding({locale,q,result}:{
 locale:ExploreLocale; q:string;
 result:{status:'ok'|'rateLimited'|'unavailable';cities:readonly ExploreCityResult[]};
}) {
 const t=exploreCopy[locale];
 const landing=localizedHref('/explore',locale);
 const cities=q?result.cities:[...result.cities].sort((a,b)=>Number(Boolean(exploreCityPhoto(b)))-Number(Boolean(exploreCityPhoto(a))));
 return <main className="page-shell">
  {q && result.status==='ok' && <ExploreView resultCount={cities.length}/>}
  <header className={styles.landingHeader}>
   <div><h1>{t.heading}</h1><p>{t.lead}</p></div>
   <ExploreSearch key={q} initialQuery={q} action={landing} locale={locale}/>
  </header>
  <section className={styles.directory} aria-labelledby="explore-cities">
   <h2 id="explore-cities">{q?t.results:t.discover}</h2>
   {cities.length>0 ? <ul className={styles.cityGrid}>
    {cities.map((city,index)=><ExploreCityCard key={city.id} city={city} locale={locale} eagerPhoto={index===0}/>)}
   </ul> : <div className={styles.directoryState}>
    <p role="status">{result.status==='ok'?(q?t.empty:t.noPublished):t[result.status]}</p>
    <div className={styles.stateActions}>
     {result.status==='unavailable' && <a className="text-link" href={q?`${landing}?${new URLSearchParams({q})}`:landing}>{t.retry}</a>}
     {q && <a className="text-link" href={landing}>{t.allCities}</a>}
     <a className="text-link" href={localizedHref('/deals',locale)}>{t.flights}</a>
    </div>
   </div>}
  </section>
  <p className={styles.methodology}><a className="text-link" href={localizedHref('/explore/about',locale)}>{t.methodology}</a></p>
 </main>;
}
