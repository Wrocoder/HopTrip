"use client";

import {useCallback,useEffect,useMemo,useOptimistic,useRef,useState,useTransition,type ReactNode} from 'react';
import {useRouter,useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {type Airport,type Destination,type Filters} from '../../lib/api';
import {normalizedOrigin,selectedOrigin} from '../../lib/origin-preference';
import {getMessages} from '../../lib/i18n/messages';
import {homeText,type HomeKey} from '../../lib/i18n/home-copy';
import {qualityText} from '../../lib/i18n/quality-copy';
import {localizedHref} from '../../lib/i18n/routing';
import type {Locale} from '../../lib/i18n/config';
import {rememberOrigin} from '../actions/origin-preference';
import {FilterForm} from './filters';
import {OfferState} from './offer-state';
import {stateText} from '../../lib/i18n/state-copy';
import {searchKeys,searchUrl} from '../../lib/search-policy';
import {collectionsMatchOrigin,type HomeCollection} from '../../lib/home-collections';
import {collectionCopy} from '../../lib/i18n/collection-copy';

type Props={airports:Airport[];destinations:Destination[];initialOrigin:string;initialFilters:Filters;
 count:number;children:ReactNode;initialFailed:boolean;locale:Locale;collections:HomeCollection[];collectionPreviews:ReactNode;heroPhoto:ReactNode};

export function HomeOrigin({airports,destinations,initialOrigin,initialFilters,count,children,initialFailed,locale,collections,collectionPreviews,heroPhoto}:Props){
 const router=useRouter(),query=useSearchParams(),[pending,startTransition]=useTransition();
 const queryOrigin=query.has('origin') ? (query.getAll('origin').length===1 ? query.get('origin') : []) : undefined;
 const baseOrigin=selectedOrigin(queryOrigin,initialOrigin,null);
 const [origin,setOrigin]=useOptimistic(baseOrigin);
 const [resetCount,setResetCount]=useState(0);
 const latest=useRef(0);
 const searching=useRef(false);
 const focusAfterReset=useRef(false);
 const onSearch=useCallback(()=>{searching.current=true;latest.current++;},[]);
 const select=useCallback((value:string,reset=false)=>{
  searching.current=false;
  const next=normalizedOrigin(value),url=new URL(window.location.href);
  if(!url.searchParams.has('origin')){
   url.searchParams.set('origin',origin);
   window.history.replaceState(null,'',url.pathname+url.search+url.hash);
  }
  if(reset){
   for(const key of searchKeys)url.searchParams.delete(key);
   focusAfterReset.current=true;
   setResetCount(count=>count+1);
  }
  url.searchParams.set('origin',next);
  const request=++latest.current;
  startTransition(async()=>{
   setOrigin(next);
   // Cookie writes re-render the current route. Navigate after that response so
   // an older snapshot cannot replace links for the newly selected airport.
   try{await rememberOrigin(next);}catch{/* Preference storage is optional. */}
   if(request===latest.current)router.push(url.pathname+url.search+url.hash,{scroll:false});
  });
 },[origin,router,setOrigin]);
 useEffect(()=>{
  if(pending||!focusAfterReset.current)return;
  focusAfterReset.current=false;
  document.getElementById('home-origin')?.focus({preventScroll:true});
 },[pending,resetCount]);
 const selection=useMemo(()=>({value:origin,select,onSearch}),[origin,select,onSearch]);
 const current=origin===initialOrigin;
 // Back may restore a cached snapshot from before a cookie write.
 useEffect(()=>{if(!pending && !searching.current && baseOrigin!==initialOrigin)router.refresh();},[pending,baseOrigin,initialOrigin,router]);
 const pl=getMessages(locale);
 const t=(key:HomeKey,values?:Record<string,string|number>)=>homeText(locale,key,values);
 const catalogHref=localizedHref('/deals?'+new URLSearchParams({origin,duration_min:'2',duration_max:'4'}),locale);
 const formQuery=new URLSearchParams(query.toString());formQuery.delete('origin');
 return <>
  <section className="hero" aria-labelledby="hero-title">
   <div className="hero-copy home-hero-intro">
    <h1 id="hero-title">{t('Twoja następna podróż zaczyna się tutaj.')}</h1>
    <p className="lead">{t('Odkryj tanie loty i najciekawsze miejsca w Europie.')}</p>
   </div>
   <FilterForm key={`${resetCount}:${formQuery}`} filters={{...initialFilters,origin}} airports={airports} destinations={destinations} hero originSelection={selection}
    onReset={()=>select("",true)}/>
   {heroPhoto}
  </section>
  <section className="catalog-section home-featured" aria-labelledby="current-deals" aria-busy={!current}>
   <div className="section-heading">
    <div><p className="eyebrow">{t('Wylot:')} {origin || t('dowolne lotnisko')}</p><h2 id="current-deals">{t('Krótkie wyjazdy · 2–4 noce')}</h2></div>
    <Link className="home-catalog-link" href={catalogHref}>{t('Zobacz wszystkie loty na 2–4 noce →')}</Link>
   </div>
   <p className="home-offer-conditions">{pl.flightOnly}</p>
   {!current ? <OfferState kind="loading" heading="h3" title={pl.loading}><p>{stateText(locale,'Pobieramy oferty. Warunki wyszukiwania pozostają w adresie strony.')}</p></OfferState> : initialFailed ? <OfferState kind="error" heading="h3" title={pl.error} actions={<><button type="button" onClick={()=>router.refresh()}>{pl.retry}</button><Link prefetch={false} href={catalogHref}>{stateText(locale,'Wróć do katalogu lotów')}</Link></>}/> : <>
    {count>0 && children}
    {count ? <p role="status">{t('Liczba propozycji na 2–4 noce: {count}.',{count})}</p> : <OfferState kind="empty" heading="h3" title={pl.empty} actions={<><button type="button" onClick={()=>document.getElementById('home-origin')?.focus()}>{stateText(locale,'Wybierz inne lotnisko')}</button><Link prefetch={false} href={localizedHref(searchUrl('/deals',{origin}),locale)}>{stateText(locale,'Sprawdź inne długości pobytu')}</Link></>}><p>{collectionCopy[locale].empty}</p></OfferState>}
    {count>0 && count<6 && <p>{t('Obecnie pokazujemy mniej propozycji spełniających te warunki. Sprawdź ponownie później lub zmień lotnisko.')}</p>}
   </>}
   <button type="button" className="home-change-origin" onClick={()=>document.getElementById('home-origin')?.focus()}>{t('Zmień lotnisko')}</button>
   <details className="home-offer-method">
    <summary>{t('Jak wybieramy oferty?')}</summary>
    <p>{qualityText(locale,'selection')}</p>
    <p>{collectionCopy[locale].preview} {t('Sprawdź godziny lotów i potrzebne dni urlopu.')}</p>
    <Link prefetch={false} href={localizedHref('/info/price-comparison',locale)}>{pl.why}</Link>
   </details>
  </section>
  <section className="home-section home-collections" aria-labelledby="home-collections" aria-busy={!current||!collectionsMatchOrigin(collections,origin)}>
   <h2 id="home-collections">{t('Kolekcje na krótki wyjazd')}</h2>
   <p>{t('Wylot:')} {origin||t('dowolne lotnisko')}</p>
   <p className="catalog-note">{collectionCopy[locale].preview}</p>
   {current&&collectionsMatchOrigin(collections,origin)?collectionPreviews:<OfferState kind="loading" heading="h3" title={pl.loading}><p>{stateText(locale,'Pobieramy oferty. Warunki wyszukiwania pozostają w adresie strony.')}</p></OfferState>}
   <nav className="route-link-grid" aria-label={t('Pomysły na krótki wyjazd')}>{([['/city-break','City break na 2–4 noce'],['/tanie-loty-na-weekend','Tanie loty na weekend'],['/from/warszawa','Warszawa — oba lotniska']] as const).map(([href,label])=><Link prefetch={false} key={href} href={localizedHref(href,locale)} hrefLang={locale}>{t(label)}</Link>)}</nav>
   <p><Link prefetch={false} href={localizedHref('/deals',locale)}>{t('Zobacz loty ze wszystkich lotnisk →')}</Link></p>
  </section>
 </>;
}
