import {timelineCopy} from "../../../lib/trip-timeline";
import {locales,openGraphLocales,type Locale} from "../../../lib/i18n/config";
import {localizedHref,languageAlternates} from "../../../lib/i18n/routing";
import {tripText,type TripKey} from "../../../lib/i18n/trip-copy";
import {TripNavigation} from "../../components/trip-navigation";
import {TripDraftProvider} from "../../components/trip-draft";
import {TripDetails} from "../../components/trip-details";
import {TripDecisionSummary} from '../../components/trip-decision-summary';
import {CountryFlag} from "../../components/country-flag";
import {flightPriceBasis} from "../../../lib/flight-facts";
import {cityLabel,originLabel} from "../../../lib/cities";
import {notFound} from "next/navigation";
import Link from "next/link";
import {getDeal} from "../../../lib/api";
import {date} from "../../../lib/i18n/format";
import {getMessages} from "../../../lib/i18n/messages";
import {Price} from "../../components/price";
import {cardCopy} from '../../../lib/i18n/card-copy';
import {offerDeadline} from "../../../lib/offer-expiry";
import {DealViewTracker} from "../../components/deal-view-tracker";
import {Outbound} from "../../components/outbound";
import {ScoreDetails} from "../../components/score-details";
import {DestinationGuides} from "../../components/destination-guides";
import {ExploreGuideLink} from "../../components/explore-guide-link";
import {FlightGuidePreview} from "../../components/flight-guide-preview";
import {FlightFacts} from "../../components/flight-facts";
import {tripOffer} from "../../../lib/offer-plan";
import {loadFlightGuideLinks} from "../../../lib/explore-integration";
import {DestinationActivities} from "../../components/destination-activities";
import {TripEvents} from "../../components/trip-events";
import {activitiesForDestination} from "../../../lib/destination-activities";
import {TripAccommodation} from "../../components/trip-accommodation";
import {TripBudgetCalculator} from "../../components/trip-budget-calculator";
import {budgetForTrip,moneyInGrosz} from "../../../lib/trip-budget";
import {offerBudgetProvenance} from '../../../lib/budget-provenance';
import {socialMetadata} from "../../../lib/catalog-pages";
import {searchReturnPath} from "../../../lib/search-context";
import {cache,Suspense} from 'react';
import {OfferState} from '../../components/offer-state';
import {stateText} from '../../../lib/i18n/state-copy';
import {tripSectionCopy} from '../../../lib/i18n/trip-section-copy';
import './offer-detail.css';
const scheduleTitle:Record<Locale,string>={pl:'Rozkład lotu',en:'Flight schedule',ru:'Расписание перелёта',uk:'Розклад перельоту'};
export const dynamic="force-dynamic";
// Metadata and body share one outcome within a request, never across requests.
const loadDeal=cache(async(slug:string)=>{
  try{return {deal:await getDeal(slug),failed:false};}
  catch{return {deal:null,failed:true};}
});
type Props={params:Promise<{slug:string}>;locale?:Locale;searchParams?:Promise<Record<string,string|string[]|undefined>>};
export async function generateMetadata({params,locale="pl"}:Props) {
  const pl=getMessages(locale),t=(source:TripKey)=>tripText(locale,source);
  const {slug}=await params;
  const {deal,failed}=await loadDeal(slug);
  if(failed)return {title:stateText(locale,'Nie możemy teraz wczytać tej oferty.'),robots:{index:false,follow:true},alternates:{canonical:localizedHref(`/deals/${encodeURIComponent(slug)}`,locale)},openGraph:null,twitter:null};
  if(!deal)notFound();
  const metadata=socialMetadata({title:deal ? `${originLabel(deal.origin_city,deal.origin_code,locale)} → ${cityLabel(deal.destination_city,deal.destination_slug,locale)} | HopTrip` : pl.notFound,
    description:deal ? `${originLabel(deal.origin_city,deal.origin_code,locale)} → ${cityLabel(deal.destination_city,deal.destination_slug,locale)}. ${date(deal.trip_start,locale)}${deal.trip_type==="ROUND_TRIP" ? ` – ${date(deal.trip_end,locale)}` : ""}. ${deal.trip_type==="ROUND_TRIP" ? pl.roundTrip : pl.oneWay}. ${t("Sprawdź cenę lotu i zaplanuj budżet podróży.")}` : pl.notFound,
    path:`/deals/${encodeURIComponent(slug)}`,image:`/preview/deal/${encodeURIComponent(slug)}`});
  const path=`/deals/${encodeURIComponent(slug)}`;
  return {...metadata,alternates:{canonical:localizedHref(path,locale),languages:languageAlternates(path,locales)},
    openGraph:{...metadata.openGraph,url:localizedHref(path,locale),locale:openGraphLocales[locale],...(locale!=="pl" ? {images:[]} : {})},
    twitter:{...metadata.twitter,...(locale!=="pl" ? {card:"summary" as const,images:[]} : {})}};
}
export default async function DealPage({params,searchParams,locale="pl"}:Props) {
  const pl=getMessages(locale),t=(source:TripKey)=>tripText(locale,source);
  const {slug}=await params;
  const {deal,failed}=await loadDeal(slug);
  const back=searchReturnPath((await searchParams)?.returnTo);
  if(failed)return <main className="page-shell"><OfferState kind="error" heading="h1" title={stateText(locale,'Nie możemy teraz wczytać tej oferty.')} actions={<><a href={localizedHref(`/deals/${encodeURIComponent(slug)}${back==='/deals'?'':`?returnTo=${encodeURIComponent(back)}`}`,locale)}>{pl.retry}</a><Link prefetch={false} href={localizedHref(back,locale)}>{stateText(locale,'Wróć do katalogu lotów')}</Link></>}><p>{stateText(locale,'Oferty są chwilowo niedostępne. Spróbuj ponownie z tymi samymi warunkami.')}</p></OfferState></main>;
  if (!deal) notFound();
  const exploreGuide=(await loadFlightGuideLinks([deal.destination_slug],locale)).get(deal.destination_slug);
  const guideLink=exploreGuide?{guide:exploreGuide,locale,origin:deal.origin_code,returnTo:back,offer:deal.slug}:null;
  return <main className="page-shell trip-detail-page"><Link className="back-link" href={localizedHref(back,locale)}>← {pl.deals}</Link><TripDraftProvider key={deal.slug} tripId={deal.slug} initialInput={budgetForTrip(deal)} initialProvenance={offerBudgetProvenance(deal)} start={deal.trip_start} end={deal.trip_type==="ROUND_TRIP" ? deal.trip_end : ""} adultsOnly><article className="offer-detail">
    <DealViewTracker dealSlug={deal.slug}/>
    <header className="page-heading"><h1>{originLabel(deal.origin_city,deal.origin_code,locale)} ({deal.origin_code}) → {cityLabel(deal.destination_city,deal.destination_slug,locale)}<CountryFlag code={deal.destination_country_code} locale={locale}/></h1>
    <p className="lead">{timelineCopy[locale].departures+":"} {date(deal.trip_start,locale)}{deal.trip_type === "ROUND_TRIP" && ` – ${date(deal.trip_end,locale)}`}</p></header>
    <section id="trip-flight" tabIndex={-1} aria-label={tripSectionCopy[locale].flight}>
    <div className="detail-layout"><section className="detail-panel detail-summary" aria-label={t("Cena lotu")}>
    <p className="deal-price"><Price value={deal.price_per_person_pln} locale={locale}/> <span>{flightPriceBasis(deal,locale)}</span></p>
    <TripDecisionSummary deal={deal} locale={locale}/>
    <p className="detail-cost-scope"><span className="decision-price-note">{cardCopy[locale].notLive}</span> <span className="flight-cost-scope">{t('Cena dotyczy lotu. Nocleg nie jest wliczony.')}</span> <span className="flight-baggage-scope">{t('Bagaż do sprawdzenia')}</span></p>

    </section><section id="trip-booking" tabIndex={-1} className="booking-card" aria-labelledby="trip-booking-title"><h2 id="trip-booking-title">{t("Przejście do partnera")}</h2>
    {deal.components.length ? deal.components.map(c=><section className="booking-component" key={c.id}>{(c.component_type!=='FLIGHT'||moneyInGrosz(c.price_pln??'')===null||moneyInGrosz(c.price_pln??'')!==moneyInGrosz(deal.price_per_person_pln))&&<p className="booking-price"><Price value={c.price_pln} locale={locale}/>{c.component_type==="FLIGHT" && <span className="flight-price-basis">{flightPriceBasis(deal,locale)}</span>}</p>}<Outbound component={c} dealSlug={deal.slug} hiddenAfter={offerDeadline(deal)} facts={deal.flight_facts}/></section>) : <p>{pl.noLink}</p>}
    <p className="muted">{pl.disclosure}</p></section></div>
    <TripNavigation locale={locale}/>
    <div className="decision-information">
     <section className="detail-schedule" aria-labelledby="detail-schedule-title">
      <h2 id="detail-schedule-title">{scheduleTitle[locale]}</h2>
      <FlightFacts deal={deal} locale={locale}/>
     </section>
     <TripDetails deal={deal} locale={locale} qualityDetails includePrice={false} includeFlightFacts={false}/>
    </div>
    <section className="rationale" id="score" tabIndex={-1}><h2>{t("Cena na tle historii")}</h2>
    <ScoreDetails deal={deal} locale={locale}/></section>
    </section>
    <section id="trip-stay" tabIndex={-1} aria-labelledby="trip-stay-heading">
    <h2 id="trip-stay-heading">{tripSectionCopy[locale].stay}</h2>
    {guideLink&&<Suspense fallback={<p><ExploreGuideLink {...guideLink}/></p>}>
     <FlightGuidePreview {...guideLink}/>
    </Suspense>}
    <TripAccommodation key={deal.slug} deal={deal}/>
    <DestinationActivities slug={deal.destination_slug} inTrip locale={locale}/>
    <TripEvents key={`events-${deal.slug}`} deal={deal} locale={locale} activitiesHref={activitiesForDestination(deal.destination_slug)?'#destination-activities':undefined}/>
    <DestinationGuides slug={deal.destination_slug} locale={locale}/>
    </section>
    <TripBudgetCalculator separateActions key={deal.slug} tripId={deal.slug} shareOffer={tripOffer(deal)} start={deal.trip_start} end={deal.trip_type==="ROUND_TRIP" ? deal.trip_end : ""} destinationSlug={deal.destination_slug} initialInput={budgetForTrip(deal)} note={deal.trip_type==="ONE_WAY"
      ? t("To lot w jedną stronę. Uzupełnij koszt powrotu, jeśli go planujesz. Liczba nocy i dni to wartości przykładowe — dopasuj je do swojego pobytu.")
      : t("Cena lotu pochodzi z tej oferty, a liczba nocy i dni z dat podróży. Sprawdź ceny u sprzedawcy i dopasuj liczbę osób oraz pozostałe koszty.")}/>
  </article></TripDraftProvider></main>;
}
