'use client';

import {useEffect,useSyncExternalStore,type ComponentProps} from 'react';
import {analyticsPageType,type ExploreEntry,type ExploreEvents} from '../../lib/analytics-context';
import {analyticsAllowed,subscribeConsent} from '../../lib/consent';
import {trackExplore} from '../../lib/session';

function entryPoint():ExploreEntry {
 if (!document.referrer) return 'direct';
 const referrer = new URL(document.referrer);
 if (referrer.origin !== location.origin) return 'other';
 const type = analyticsPageType(referrer.pathname);
 if (type==='explore' || type==='explore_city') return 'explore';
 return type==='deal' || type==='destination' || type==='weekend' ? type : 'other';
}

export function ExploreView({cityId,resultCount}:{cityId?:number;resultCount?:number}) {
 const allowed = useSyncExternalStore(subscribeConsent,analyticsAllowed,()=>false);
 useEffect(()=>{
  if (!allowed) return;
  if (cityId!==undefined) trackExplore('EXPLORE_CITY_VIEW',{city_id:cityId,entry:entryPoint()});
  else if (resultCount!==undefined) trackExplore('EXPLORE_SEARCH',{result_count:resultCount,search_kind:'form'});
 },[allowed,cityId,resultCount]);
 return null;
}

type LinkEvent = 'EXPLORE_GOOGLE_MAPS_CLICK' | 'EXPLORE_FLIGHT_CTA_CLICK' | 'EXPLORE_CITY_CARD_CLICK' | 'EXPLORE_FLIGHT_TO_GUIDE';
export function ExploreLink<Event extends LinkEvent>({event,context,...props}:{
 event:Event;context:ExploreEvents[Event];
} & Omit<ComponentProps<'a'>,'onClick'>) {
 return <a {...props} onClick={()=>trackExplore(event,context)}/>;
}
