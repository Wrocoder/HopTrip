import Image from 'next/image';
import type {ExplorePlace} from '../../lib/api';
import {googleMapsHref,type ExploreLocale} from '../../lib/explore';
import {exploreCategories,exploreCopy} from '../../lib/i18n/explore-copy';
import {ExploreLink} from './explore-analytics';
import styles from './explore.module.css';

// Use only operator links already present in the reviewed sources for this place.
const operatorHosts=new Map([
 ['sagrada-familia','sagradafamilia.org'], ['park-guell','parkguell.barcelona'],
 ['casa-batllo','www.casabatllo.es'], ['palau-musica','www.palaumusica.cat'],
 ['barcelona-cathedral','catedralbcn.org'], ['louvre','www.louvre.fr'],
 ['arc-de-triomphe','www.paris-arc-de-triomphe.fr'], ['luxembourg-garden','jardin.senat.fr'],
 ['barbican','www.muzeumkrakowa.pl'],
]);

export function ExplorePlaceCard({place,locale,cityId}:{place:ExplorePlace;locale:ExploreLocale;cityId:number}) {
 const {id,category,photo,rank,name,summary,sources,latitude,longitude}=place;
 const t=exploreCopy[locale];
 const categoryLabel=category?exploreCategories[category]?.[locale]:undefined;
 const operator=operatorHosts.get(id);
 const website=operator?sources.find(source=>URL.canParse(source.url)&&new URL(source.url).hostname===operator):undefined;
 return <>
  <header className={styles.placeHeader}>
   <span className={styles.placeNumber} aria-hidden="true">{rank}</span>
   <div><h3 id={`place-name-${id}`}>{name}</h3>{categoryLabel&&<p>{categoryLabel}</p>}</div>
  </header>
  {photo&&<figure className={styles.photo}>
   <Image src={`/media/explore/${photo.asset}.jpg`} width={photo.width} height={photo.height}
    unoptimized loading="lazy" alt={name}/>
   <figcaption>{photo.author} · <a href={photo.source}>{t.commons}</a> ·{' '}
    <a href={photo.license_url}>{photo.license}</a> · {t.unchanged}
   </figcaption>
  </figure>}
  <p>{summary}</p>
  <div className={styles.placeLinks}>
   <ExploreLink className="text-link" href={googleMapsHref(latitude,longitude)} referrerPolicy="no-referrer"
    aria-label={t.googleMaps+' · '+name} event="EXPLORE_GOOGLE_MAPS_CLICK"
    context={{city_id:cityId,place_id:id,rank}}>{t.googleMaps}</ExploreLink>
   {website&&<a className="text-link" href={website.url} aria-label={t.officialSite+' · '+name}>{t.officialSite}</a>}
  </div>
  <details className={styles.placeSources}>
   <summary>{t.sources}</summary>
   <ul>{sources.map(source=><li key={source.url}><a href={source.url}>{source.label} · {name}</a></li>)}</ul>
  </details>
 </>;
}
