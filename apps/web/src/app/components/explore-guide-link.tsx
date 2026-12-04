import type {FlightGuide} from '../../lib/api';
import {cityGuideHref,exploreLocale,requestedFlightOrigin} from '../../lib/explore';
import type {Locale} from '../../lib/i18n/config';
import {navigation} from '../../lib/i18n/navigation';
import {exploreCopy} from '../../lib/i18n/explore-copy';
import {searchReturnFilters} from '../../lib/search-context';
import {ExploreLink} from './explore-analytics';

export function ExploreGuideLink({guide,locale,origin,returnTo,offer,className='text-link'}:{
 guide:FlightGuide; locale:Locale; origin?:string; returnTo?:string; offer?:string; className?:string;
}) {
 const language = exploreLocale(locale);
 const foreignLanguage = locale==='ru'?'на английском':locale==='uk'?'англійською':null;
 const airport=requestedFlightOrigin(undefined,searchReturnFilters(returnTo).origin)||requestedFlightOrigin(undefined,origin);
 const href=cityGuideHref(guide,language,airport,{returnTo,offer,flightLocale:locale});
 const props={className,'data-explore-guide':true,href,hrefLang:language,
  children:<span>{foreignLanguage?navigation[locale].explore:exploreCopy[language].attractions}{' · '}<span lang={language}>{guide.name}</span>
   {foreignLanguage&&' ('+foreignLanguage+')'}</span>};
 return offer
  ? <ExploreLink {...props} event="EXPLORE_FLIGHT_TO_GUIDE" context={{city_id:guide.id}}/>
  : <a {...props}/>;
}
