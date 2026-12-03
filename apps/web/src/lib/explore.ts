import {localizedHref} from './i18n/routing.ts';
import {normalizedOrigin} from './origin-preference.ts';
import {searchUrl} from './search-policy.ts';
import type {Locale} from './i18n/config';

export type ExploreLocale = 'pl' | 'en';
export type MapPoint = {id:string; rank:number; name:string; latitude:number; longitude:number};
export type TileProvider = {
 template:string;
 attribution:string;
 attributionUrl:string;
 dataAttributions?: {label:string; url:string}[];
};

export function cityGuideHref(city:{country:string;slug:string},locale:ExploreLocale,origin?:string):string {
 const query = origin ? '?'+new URLSearchParams({origin}) : '';
 return localizedHref('/explore/'+city.country+'/'+city.slug+query,locale);
}

export function exploreLocale(locale:Locale):ExploreLocale {
 return locale==='pl'?'pl':'en';
}

export function requestedFlightOrigin(explicit:unknown,stored:unknown):string {
 const candidate = explicit===undefined?stored:explicit;
 if (typeof candidate==='string' && ['WAW,WMI','WMI,WAW'].includes(candidate.trim().toUpperCase()))
  return 'WAW,WMI';
 return normalizedOrigin(candidate);
}

export function exploreFlightsHref(destination:string|null|undefined,origin:string,
  activeAirports:readonly string[],locale:ExploreLocale):string {
 const validOrigin = origin && origin.split(',').every(iata=>activeAirports.includes(iata));
 return localizedHref(searchUrl('/deals',{
  destination:destination??undefined,origin:validOrigin?origin:undefined,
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
