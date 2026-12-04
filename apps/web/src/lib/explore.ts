import {localizedHref} from './i18n/routing.ts';
import {normalizedOrigin} from './origin-preference.ts';
import {searchUrl} from './search-policy.ts';
import {searchReturnPath} from './search-context.ts';
import type {Filters} from './api';
import type {Locale} from './i18n/config';

export type ExploreLocale = 'pl' | 'en';
export type MapPoint = {id:string; rank:number; name:string; latitude:number; longitude:number};
export type TileProvider = {
 template:string;
 attribution:string;
 attributionUrl:string;
 dataAttributions?: {label:string; url:string}[];
};

type GuideJourney = {returnTo?:string;offer?:string;flightLocale?:Locale};
function validOfferSlug(offer:unknown):offer is string {
 return typeof offer==='string' && /^[a-zA-Z0-9_-]{1,180}$/.test(offer);
}

export function cityGuideHref(city:{country:string;slug:string},locale:ExploreLocale,origin?:string,journey?:GuideJourney):string {
 const query=new URLSearchParams();
 const back=searchReturnPath(journey?.returnTo);
 if(origin)query.set('origin',origin);
 if(back!=='/deals')query.set('returnTo',back);
 if(validOfferSlug(journey?.offer))query.set('offer',journey.offer);
 if(locale==='en'&&(journey?.flightLocale==='ru'||journey?.flightLocale==='uk'))query.set('flightLocale',journey.flightLocale);
 return localizedHref('/explore/'+city.country+'/'+city.slug+(query.size?'?'+query:''),locale);
}

export function exploreLocale(locale:Locale):ExploreLocale {
 return locale==='pl'?'pl':'en';
}

export function guideFlightLocale(guideLocale:ExploreLocale,value:unknown):Locale {
 return guideLocale==='en'&&(value==='ru'||value==='uk')?value:guideLocale;
}

export function guideBudgetHref(offer:unknown,returnTo:unknown,locale:Locale):string|undefined {
 if(!validOfferSlug(offer))return undefined;
 const back=searchReturnPath(returnTo);
 const query=back==='/deals'?'':'?'+new URLSearchParams({returnTo:back});
 return localizedHref('/deals/'+offer+query+'#calculator',locale);
}

export function requestedFlightOrigin(explicit:unknown,stored:unknown):string {
 const candidate = explicit===undefined?stored:explicit;
 if (typeof candidate==='string' && ['WAW,WMI','WMI,WAW'].includes(candidate.trim().toUpperCase()))
  return 'WAW,WMI';
 return normalizedOrigin(candidate);
}

export function exploreFlightsHref(destination:string|null|undefined,origin:string,
  activeAirports:readonly string[],locale:Locale,context:Filters={}):string {
 const validOrigin=origin&&origin.split(',').every(iata=>activeAirports.includes(iata))?origin:undefined;
 const sameSearch=context.origin===validOrigin&&context.destination===(destination??undefined);
 return localizedHref(searchUrl('/deals',{...context,
  destination:destination??undefined,origin:validOrigin,offset:sameSearch?context.offset:undefined,
 }),locale);
}

export function googleMapsHref(latitude:number,longitude:number):string {
 const query = new URLSearchParams({api:'1',query:String(latitude)+','+String(longitude)});
 return 'https://www.google.com/maps/search/?'+query;
}

function safeHttps(value:string):URL|null {
 if (/[\u0000-\u0020\\]/.test(value)) return null;
 try {
  const url = new URL(value);
  return url.protocol==='https:' && url.hostname && !url.username && !url.password && !url.hash ? url : null;
 } catch {
  return null;
 }
}

export function tileProvider(env:NodeJS.ProcessEnv):TileProvider|null {
 if (env.EXPLORE_MAP_ENABLED!=='true') return null;
 const template = env.EXPLORE_MAP_TILE_URL?.trim() ?? '';
 const attribution = env.EXPLORE_MAP_ATTRIBUTION?.trim() ?? '';
 const attributionUrl = safeHttps(env.EXPLORE_MAP_ATTRIBUTION_URL?.trim() ?? '');
 // Only XYZ placeholders are accepted, all inside the path. Query strings may
 // carry a browser token restricted by the provider to approved site origins.
 const testUrl = safeHttps(template.replaceAll('{z}','12').replaceAll('{x}','1').replaceAll('{y}','2'));
 const parts = /^https:\/\/([^/?#]+)(\/[^?#]+)(\?[^#]*)?$/.exec(template);
 if (!testUrl || !parts || !attributionUrl || !attribution || attribution.length>200 ||
     /[{}]/.test(parts[1]+(parts[3]??'')+parts[2].replace(/\{[zxy]\}/g,'')) ||
     !['{z}','{x}','{y}'].every(part=>parts[2].includes(part))) return null;
 const provider:TileProvider = {template,attribution,attributionUrl:attributionUrl.href};
 if (testUrl.hostname==='maps.geoapify.com') {
  provider.dataAttributions = [
   {label:'© OpenStreetMap contributors',url:'https://www.openstreetmap.org/copyright'},
  ];
  if (!testUrl.pathname.startsWith('/v1/tile/osm-carto/')) {
   provider.dataAttributions.push({label:'© OpenMapTiles',url:'https://openmaptiles.org/'});
  }
 }
 return provider;
}
