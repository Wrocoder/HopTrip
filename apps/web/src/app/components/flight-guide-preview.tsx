import type {ComponentProps} from 'react';
import {getExploreGuide} from '../../lib/api';
import {exploreLocale} from '../../lib/explore';
import {ExploreGuideLink} from './explore-guide-link';

const headings={
 pl:'Miejsca do zobaczenia',en:'Places to see',
 ru:'Что посмотреть',uk:'Що подивитися',
};

export async function FlightGuidePreview(props:ComponentProps<typeof ExploreGuideLink>) {
 const {guide,locale}=props;
 const language=exploreLocale(locale);
 const published=await getExploreGuide(`${guide.country}/${guide.slug}`,language,true).catch(()=>null);
 const link=<ExploreGuideLink {...props}/>;
 if(!published||published.id!==guide.id||published.destination_slug!==guide.destination_slug)return <p>{link}</p>;
 return <section className="flight-guide-preview" aria-labelledby="flight-guide-heading">
  <h3 id="flight-guide-heading">{headings[locale]} · {guide.name}</h3>
  <ol lang={language}>{published.items.slice(0,3).map(place=><li key={place.id}>{place.name}</li>)}</ol>
  {link}
 </section>;
}
