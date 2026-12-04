import test from 'node:test';
import assert from 'node:assert/strict';
import {tripSelectionEligible} from '../src/lib/trip-selection.ts';
import {homeShortTripSelection,shortTripSelection} from '../src/lib/short-trip-selection.ts';
import {planningQuality} from './fixtures/planning-quality.mjs';

const deal={flight_quality:{version:'flight-quality-v1',status:'COMPLETE',recommendation_eligible:true},
 trip_quality:planningQuality(),origin_code:'WRO',trip_type:'ROUND_TRIP',trip_start:'2030-05-03',trip_end:'2030-05-05',
 weekend_assessment:{stay:{version:'weekend-stay-v1',eligibility:'ELIGIBLE'}}};
test('date/price previews admit explicitly labelled planning; convenience promises need independent confirmation',()=>{
 assert.equal(tripSelectionEligible(deal),true);
 assert.equal(tripSelectionEligible(deal,'convenient'),false);
 const convenient={...deal,trip_quality:planningQuality({recommendation_eligible:true,label:'CONVENIENT',data_confidence:'COMPLETE',warnings_severity:'NONE',reasons:[]})};
 assert.equal(tripSelectionEligible(convenient,'convenient'),true);
});

test('the homepage keeps the first eligible offer for each city before limiting the display',()=>{
 const cheapIneligible={...deal,destination_slug:'milan',trip_quality:undefined};
 const firstMilan={...deal,destination_slug:'milan',slug:'milan-eligible'};
 const duplicates=Array.from({length:7},(_,i)=>({...firstMilan,slug:'milan-'+i}));
 const otherCities=['rome','venice','paris','vienna','prague','riga'].map(destination_slug=>({...deal,destination_slug}));
 const selected=homeShortTripSelection([cheapIneligible,firstMilan,...duplicates,...otherCities],'WRO');
 assert.equal(selected[0],firstMilan);
 assert.deepEqual(selected.map(item=>item.destination_slug),['milan','rome','venice','paris','vienna','prague']);
 assert.deepEqual(homeShortTripSelection([cheapIneligible,firstMilan,...duplicates],'WRO'),[firstMilan]);
});
test('legacy, incomplete and critical routes do not become previews because of a high score',()=>{
 for(const q of [undefined,{...planningQuality(),recommendation:undefined},
  planningQuality({planning_eligible:false,data_confidence:'INSUFFICIENT'}),
  planningQuality({planning_eligible:true,warnings_severity:'CRITICAL',reasons:['OVERNIGHT_CONNECTION','LONG_CONNECTION']})]){
  const candidate={...deal,trip_quality:q};
  assert.equal(tripSelectionEligible(candidate),false);
  assert.deepEqual(shortTripSelection([candidate],'WRO'),[]);
 }
});
