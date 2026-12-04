import type {Airport,Destination,Filters} from "./api";
import {localizedHref} from "./i18n/routing.ts";
export const sources=["homepage","google","facebook","instagram","newsletter","direct","test"];
export const campaigns=["hoptrip-launch","wro-weekend","test"];
export const campaignLabel=(value:string|null|undefined)=>campaigns.includes(value??"") ? value! : undefined;
export const sourceLabel=(value:string|null|undefined)=>sources.includes(value??"") ? value! : undefined;
export type SearchContext={filters:Filters;result_count?:number;error?:"invalid_filters"|"unavailable"};
export type PartnerContext={category:"flight"|"stay"|"activity";provider:"catalog"|"stay22"|"tiqets"};
export type FilterContext={action:"apply"|"remove"|"reset"};
export type ExploreEntry='direct'|'explore'|'destination'|'weekend'|'deal'|'other';
type ExplorePlaceContext={city_id:number;place_id:string;rank:number};
export type ExploreEvents={
 EXPLORE_SEARCH:{result_count:number;search_kind:'form'|'suggestion'};
 EXPLORE_CITY_VIEW:{city_id:number;entry:ExploreEntry};
 EXPLORE_ATTRACTION_SELECT:ExplorePlaceContext;
 EXPLORE_MAP_OPEN:{city_id:number;map_trigger:'button'|'place'};
 EXPLORE_GOOGLE_MAPS_CLICK:ExplorePlaceContext;
 EXPLORE_FLIGHT_CTA_CLICK:{city_id:number;flight_kind:'city'|'catalog';placement:'guide_header'};
 EXPLORE_CITY_CARD_CLICK:{city_id:number};
 EXPLORE_FLIGHT_TO_GUIDE:{city_id:number};
};
export const exploreEvents=[
 'EXPLORE_SEARCH','EXPLORE_CITY_VIEW','EXPLORE_ATTRACTION_SELECT',
 'EXPLORE_MAP_OPEN','EXPLORE_GOOGLE_MAPS_CLICK','EXPLORE_FLIGHT_CTA_CLICK',
 'EXPLORE_CITY_CARD_CLICK','EXPLORE_FLIGHT_TO_GUIDE',
] as const satisfies readonly (keyof ExploreEvents)[];
export const analyticsEvents=["PAGE_VIEW","DEAL_IMPRESSION","DEAL_VIEW","DEAL_CARD_CLICK","SEARCH","FILTER_USE","ACTIVITY_CLICK","SEARCH_RESULT","PARTNER_CLICK","BUDGET_USE","TRIP_SAVE","ALERT_CONFIRMED","TRIP_REMOVE","EVENT_CLICK","ALERT_STARTED","TRIP_UPDATE","DEAL_DETAILS_OPEN","BUDGET_CALCULATED",...exploreEvents] as const;
export type AnalyticsEventName=typeof analyticsEvents[number];
export type EventContext={search?:SearchContext;partner?:PartnerContext;filter?:FilterContext;explore?:ExploreEvents[keyof ExploreEvents]};
export type AnalyticsViewport='small'|'medium'|'large';
export function analyticsViewport(width:unknown):AnalyticsViewport|undefined {
 if(typeof width!=='number'||!Number.isFinite(width)||width<=0)return undefined;
 return width<768?'small':width<1024?'medium':'large';
}
export function analyticsFilters(filters:Filters,airports:Airport[],destinations:Destination[]):Filters {
 const result:Filters={};
 if(filters.origin==="WAW,WMI" || airports.some(a=>a.iata_code===filters.origin))result.origin=filters.origin;
 if(destinations.some(d=>d.slug===filters.destination))result.destination=filters.destination;
 for(const key of ["departure_from","departure_to"] as const) {
  const value=filters[key];
  if(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value)result[key]=value;
 }
 for(const [key,max] of [["budget",1000000],["duration_min",365],["duration_max",365],["offset",10000]] as const) {
  const value=filters[key];
  if(value && /^\d+(\.\d{1,2})?$/.test(value) && Number(value)<=max && (key==="budget"||Number.isInteger(Number(value))))result[key]=value;
 }
 if(filters.weekend==="true")result.weekend="true";
 return result;
}

export function analyticsPageType(path:string):string|undefined {
 if(!path.startsWith("/") || path.startsWith("//"))return undefined;
 path=localizedHref(path,"pl");
 if(path==="/")return "home";
 if(path==="/city-break")return "city_break";
 if(path==="/tanie-loty-na-weekend")return "weekend";
 if(path==="/explore"||path==="/explore/about")return "explore";
 if(path.startsWith("/explore/"))return "explore_city";
 if(path==="/deals")return "catalog";
 if(path.startsWith("/deals/"))return "deal";
 if(path.startsWith("/from/"))return "origin";
 if(path.startsWith("/destinations/"))return "destination";
 if(path.startsWith("/routes/"))return "route";
 if(path==="/info/trip-budget")return "budget";
 if(path==="/trip")return "saved_trip";
 if(path==="/saved")return "saved";
 if(path.startsWith("/alerts"))return "alerts";
 if(path.startsWith("/info/"))return "guide";
}
