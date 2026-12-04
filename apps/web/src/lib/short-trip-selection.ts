import type {Deal} from './api.ts';
import {tripSelectionEligible} from './trip-selection.ts';
import {stayRecommendationEligible} from './weekend-stay.ts';

function shortTripEligible(deal:Deal,origin:string):boolean {
 const nights=(Date.parse(deal.trip_end)-Date.parse(deal.trip_start))/86400000;
 return tripSelectionEligible(deal) && stayRecommendationEligible(deal) && (!origin || deal.origin_code===origin) &&
  deal.trip_type==='ROUND_TRIP' && Number.isInteger(nights) && nights>=2 && nights<=4;
}

export function shortTripSelection(deals:Deal[],origin:string):Deal[] {
 return deals.filter(deal=>shortTripEligible(deal,origin)).slice(0,6);
}

export function homeShortTripSelection(deals:Deal[],origin:string):Deal[] {
 const cities=new Set<string>();
 const selected:Deal[]=[];
 for(const deal of deals){
  if(cities.has(deal.destination_slug)||!shortTripEligible(deal,origin)) continue;
  selected.push(deal);
  cities.add(deal.destination_slug);
  if(selected.length===6)break;
 }
 return selected;
}
