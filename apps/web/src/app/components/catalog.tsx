import {timelineView,timelineCopy} from "../../lib/trip-timeline";
import {TripDetails} from "./trip-details";
import {FlightSchedule} from "./flight-schedule";
import {CountryFlag} from "./country-flag";
import {flightPriceBasis} from "../../lib/flight-facts";
import {cityLabel,originLabel} from "../../lib/cities";
import Link from "next/link";
import type {Deal,FlightGuide} from "../../lib/api";
import {date} from "../../lib/i18n/format";
import {getMessages} from "../../lib/i18n/messages";
import type {Locale} from "../../lib/i18n/config";
import {catalogText,type CatalogKey} from "../../lib/i18n/catalog-copy";
import {localizedHref} from "../../lib/i18n/routing";
import {PriceSummary} from "./price-assessment";
import {Price} from "./price";
import {PriceFreshness} from "./price-freshness";
import {DealCardLink,Impression} from "./deal-view-tracker";
import {ScoreDetails} from "./score-details";
import {ScoreTrigger} from "./score-trigger";
import {ExploreGuideLink} from "./explore-guide-link";
import {DestinationPhoto,DestinationPhotoCredit} from "./destination-card";
import {countryLabel} from "../../lib/country-label";
import {offerPlanToken} from "../../lib/offer-plan";
import {OfferSave,OfferSaveGroup} from "./offer-save";
import './offer-card.css';
type CardOptions = {locale?:Locale;returnTo?:string;preview?:boolean;withPhoto?:boolean};

export function DealCard({deal,locale="pl",returnTo,preview=false,withPhoto=false,exploreGuide,eagerPhoto=false}:CardOptions & {deal:Deal;exploreGuide?:FlightGuide;eagerPhoto?:boolean}) {
  const t=(source:CatalogKey)=>catalogText(locale,source);
  const detailHref=localizedHref(`/deals/${deal.slug}${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`,locale);
  const {nights}=timelineView(deal,locale);
  const city=cityLabel(deal.destination_city,deal.destination_slug,locale);
  const country=countryLabel(deal.destination_country_code,locale);
  const pictured=withPhoto||!preview;
  const identity=<div className={pictured?"offer-identity":undefined}>
    <p className="deal-origin">{originLabel(deal.origin_city,deal.origin_code,locale)} ({deal.origin_code}) <span aria-hidden="true">→</span></p>
    <div className={pictured?"offer-city":undefined}>
      <h2>{city}<CountryFlag code={deal.destination_country_code} locale={locale}/></h2>
      {pictured&&<p className="offer-destination">{[country,deal.flight_facts?.destination_airport].filter(Boolean).join(" · ")}</p>}
    </div>
    <p className="deal-dates">{timelineCopy[locale].departures+":"} {date(deal.trip_start,locale)}{deal.trip_type === "ROUND_TRIP" && ` – ${date(deal.trip_end,locale)}`}</p>
    {nights && <p className="deal-note">{nights}</p>}
  </div>;
  const price=
    <div className="deal-card-bottom">
      <p className="deal-price"><Price value={deal.price_per_person_pln} locale={locale} showEuro={false}/> <span>{flightPriceBasis(deal,locale)}</span></p>
      <span className="card-cta">{t('Zobacz lot')} <span aria-hidden="true">→</span></span>
    </div>;
  return <article className={`deal-card flight-offer-card${pictured?" pictured-offer":""}`}>
    <span className="offer-impression"><Impression slug={deal.slug}/></span>
    <DealCardLink slug={deal.slug} className="deal-card-link" href={detailHref}>
      {pictured && <DestinationPhoto slug={deal.destination_slug} locale={locale} className="offer-photo" eager={eagerPhoto}
       sizes="(max-width: 650px) clamp(72px, 22vw, 112px), (max-width: 1100px) calc((100vw - 84px) / 2), (max-width: 1344px) calc((100vw - 104px) / 3), 414px"/>}
      {identity}
      {price}
    </DealCardLink>
    {pictured&&<OfferSave slug={deal.slug} destination={city} token={offerPlanToken(deal)}/>}
    <div className="offer-card-meta">
    {pictured && <DestinationPhotoCredit slug={deal.destination_slug} locale={locale}/>}
    {!preview&&<>
      <PriceSummary deal={deal} locale={locale} compact/>
      <PriceFreshness deal={deal} compact locale={locale}/>
      <FlightSchedule deal={deal} compact card locale={locale}/>
      <p className="deal-note card-conditions"><span className="card-cost-scope flight-cost-scope">{t('Cena dotyczy lotu. Nocleg nie jest wliczony.')}</span>{' '}
       <span className="card-baggage-scope flight-baggage-scope">{t('Bagaż do sprawdzenia')}</span></p>
      <TripDetails deal={deal} locale={locale} qualityDetails/>
      <ScoreTrigger slug={deal.slug} href={`${detailHref}#score`} destination={cityLabel(deal.destination_city,deal.destination_slug,locale)} locale={locale}><ScoreDetails deal={deal} locale={locale}/></ScoreTrigger>
      {exploreGuide && <p><ExploreGuideLink guide={exploreGuide} locale={locale} origin={deal.origin_code} returnTo={returnTo} offer={deal.slug}/></p>}
    </>}
    </div>
  </article>;

}
export function DealGrid({deals,locale="pl",returnTo,preview=false,withPhoto=false,exploreGuides}:CardOptions & {deals:Deal[];exploreGuides?:ReadonlyMap<string,FlightGuide>}) {
  const pl=getMessages(locale),t=(source:CatalogKey)=>catalogText(locale,source);
  const grid=<section className="deal-grid">{deals.map((d,index)=><DealCard key={d.slug} deal={d} locale={locale} returnTo={returnTo} preview={preview} withPhoto={withPhoto}
   eagerPhoto={!preview&&index===0} exploreGuide={exploreGuides?.get(d.destination_slug)}/>)}</section>;
  return deals.length ? <>{withPhoto||!preview?<OfferSaveGroup>{grid}</OfferSaveGroup>:grid}{!preview && <p className="catalog-note">{t("Przedział między przylotem a odlotem obejmuje też sen, transfery i odprawę — to nie czas samego zwiedzania. Cena lotu za osobę. Dostępność, bagaż i rozkład potwierdź u partnera; nocleg osobno.")}</p>}</>
    : <div className="empty-state"><span className="empty-mark" aria-hidden="true">↗</span><p>{pl.empty}</p><Link className="text-link" href={localizedHref("/info/price-freshness",locale)}>{t("Co oznacza świeżość oferty")} <span aria-hidden="true">→</span></Link></div>;
}
