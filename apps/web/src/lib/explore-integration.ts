import 'server-only';

import {cookies} from 'next/headers';
import {getExploreAirports,getFlightGuides,type FlightGuide} from './api';
import {exploreFlightsHref,exploreLocale,requestedFlightOrigin,type ExploreLocale} from './explore';
import type {Locale} from './i18n/config';
import {originPreferenceCookie} from './origin-preference';

export async function loadFlightGuideLinks(
 destinations:readonly string[],locale:Locale,
):Promise<ReadonlyMap<string,FlightGuide>> {
 const slugs = [...new Set(destinations.filter(slug=>slug.length<=160&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)))].slice(0,20);
 if(process.env.EXPLORE_ENABLED!=='true'||!slugs.length) return new Map();
 try {
  const links = await getFlightGuides(slugs,exploreLocale(locale));
  return new Map(links.filter(link=>slugs.includes(link.destination_slug)).map(link=>[link.destination_slug,link]));
 } catch {
  // A contextual link is optional. The catalog and offers stay independently usable.
  return new Map();
 }
}

export async function loadExploreFlightsHref(
 destination:string|null|undefined,explicitOrigin:unknown,locale:ExploreLocale,
):Promise<string> {
 const stored = explicitOrigin===undefined ? (await cookies()).get(originPreferenceCookie)?.value : undefined;
 const origin = requestedFlightOrigin(explicitOrigin,stored);
 const airports = origin ? await getExploreAirports().catch(()=>[]) : [];
 return exploreFlightsHref(destination,origin,airports.map(airport=>airport.iata_code),locale);
}
