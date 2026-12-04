import type {Deal} from './api';
import {offerBudgetProvenance} from './budget-provenance';
import {cityLabel,originLabel} from './cities';
import {encodeTrip,type TripOffer} from './shared-trip';
import {budgetForTrip,emptyBudget} from './trip-budget';

export function tripOffer(deal:Deal):TripOffer {
 return {
  slug:deal.slug,
  origin:originLabel(deal.origin_city,deal.origin_code),
  destination:cityLabel(deal.destination_city,deal.destination_slug),
  start:deal.trip_start,
  end:deal.trip_type==='ROUND_TRIP'?deal.trip_end:'',
  price:deal.flight_price_pln??'',
  observedAt:deal.last_verified_at??'',
 };
}

export function offerPlanToken(deal:Deal):string|null {
 const offer=tripOffer(deal);
 return encodeTrip({version:1,offer,draft:{
  version:1,input:{...emptyBudget,...budgetForTrip(deal)},start:offer.start,end:offer.end,
  context:'',review:true,adultsOnly:true,provenance:offerBudgetProvenance(deal),
 }});
}
