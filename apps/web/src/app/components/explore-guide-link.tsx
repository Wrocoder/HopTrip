import type {FlightGuide} from '../../lib/api';
import {cityGuideHref,exploreLocale} from '../../lib/explore';
import type {Locale} from '../../lib/i18n/config';
import {normalizedOrigin} from '../../lib/origin-preference';

const labels:Record<Locale,string> = {
 pl:'Co zobaczyć',
 en:'What to see',
 ru:'Что посмотреть',
 uk:'Що подивитися',
};

export function ExploreGuideLink({guide,locale,origin}:{
 guide:FlightGuide; locale:Locale; origin?:string;
}) {
 const language = exploreLocale(locale);
 const foreignLanguage = locale==='ru'?'на английском':locale==='uk'?'англійською':null;
 const href = cityGuideHref(guide,language,normalizedOrigin(origin));
 return <a className="text-link" data-explore-guide href={href} hrefLang={language}>
  {labels[locale]} · {guide.name}{foreignLanguage && ' ('+foreignLanguage+')'}
 </a>;
}
