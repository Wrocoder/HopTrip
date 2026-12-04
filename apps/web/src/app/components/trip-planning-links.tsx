import type {Locale} from '../../lib/i18n/config';
import {editorialCopy} from '../../lib/i18n/editorial-copy';
import {navigation} from '../../lib/i18n/navigation';
import {localizedHref} from '../../lib/i18n/routing';
import {tripSectionCopy} from '../../lib/i18n/trip-section-copy';

export function TripPlanningLinks({locale,targetLocale=locale,offerBudget}:{
 locale:Locale;targetLocale?:Locale;offerBudget?:string;
}) {
 const labels=navigation[locale];
 return <nav className="trip-planning-links" aria-label={editorialCopy[locale].planning}>
  <a className="text-link" href={offerBudget??localizedHref('/info/trip-budget#calculator',targetLocale)} hrefLang={targetLocale}>
   {offerBudget?tripSectionCopy[locale].budget:labels.budget}
  </a>
  <a className="text-link" href={localizedHref('/saved',targetLocale)} hrefLang={targetLocale}>{labels.saved}</a>
 </nav>;
}
