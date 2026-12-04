"use client";

import {createContext,useContext,useState,type ReactNode} from 'react';
import Link from 'next/link';
import {decodeTrip} from '../../lib/shared-trip';
import {localizedHref} from '../../lib/i18n/routing';
import {savedTripCopy} from '../../lib/i18n/saved-trip-copy';
import {planStorageCopy} from '../../lib/i18n/plan-storage-copy';
import {track} from '../../lib/session';
import {useSavedTrips} from './use-saved-trips';
import {useLocale} from './locale-provider';

const SavedOffers=createContext<{store:ReturnType<typeof useSavedTrips>;slugs:Set<string>}|null>(null);

export function OfferSaveGroup({children}:{children:ReactNode}) {
 const store=useSavedTrips();
 const slugs=new Set<string>();
 for(const token of store.tokens){
  const trip=decodeTrip(token);
  if(trip)slugs.add(trip.offer.slug);
 }
 return <SavedOffers.Provider value={{store,slugs}}>{children}</SavedOffers.Provider>;
}

const labels={
 pl:{save:'Zapisz lot',saved:'Zapisane loty',error:'Nie udało się zapisać lotu.',full:'Lista zapisanych planów jest pełna.'},
 en:{save:'Save flight',saved:'Saved flights',error:'Could not save this flight.',full:'Your saved plans list is full.'},
 ru:{save:'Сохранить перелёт',saved:'Сохранённые перелёты',error:'Не удалось сохранить перелёт.',full:'Список сохранённых планов заполнен.'},
 uk:{save:'Зберегти переліт',saved:'Збережені перельоти',error:'Не вдалося зберегти переліт.',full:'Список збережених планів заповнений.'},
};

export function OfferSave({slug,token,destination}:{slug:string;token:string|null;destination:string}) {
 const context=useContext(SavedOffers),{locale}=useLocale();
 const label=labels[locale],copy=savedTripCopy[locale],storage=planStorageCopy[locale];
 const [message,setMessage]=useState('');
 if(!context||!token)return null;
 const {store,slugs}=context;
 const saved=slugs.has(slug);
 const unavailable=store.requiresMigration||store.corrupt||store.readError||store.ready&&!store.lockingAvailable;
 async function save(){
  if(!token||saved||unavailable)return;
  const result=await store.mutate({type:'save',token});
  if(result.status==='saved')track('TRIP_SAVE');
  setMessage(result.status==='saved'?copy.saved:result.status==='already'?copy.already:
   result.status==='full'?label.full:result.status==='busy'?storage.busy:label.error);
 }
 return <div className="offer-save">
  {saved||unavailable
   ? <Link prefetch={false} href={localizedHref('/saved',locale)} className="offer-save-control" aria-label={saved?`${label.saved} · ${destination}`:label.saved}>
     <span aria-hidden="true">{saved?'★':'☆'}</span></Link>
   : <button type="button" className="offer-save-control" aria-label={`${label.save} · ${destination}`} disabled={!store.ready||store.busy}
     onClick={save}><span aria-hidden="true">☆</span></button>}
  <span className={message&&message!==copy.saved&&message!==copy.already?'offer-save-feedback':'sr-only'} role="status">{message}</span>
 </div>;
}
