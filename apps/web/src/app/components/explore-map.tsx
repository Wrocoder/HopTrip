'use client';

import {useEffect,useRef,useState} from 'react';
import type {Map as LeafletMap,Marker} from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type {ExploreLocale,MapPoint,TileProvider} from '../../lib/explore';
import {exploreCopy} from '../../lib/i18n/explore-copy';
import styles from './explore.module.css';

export function ExploreMap({points,provider,locale,selected,onSelect}:{
 points:MapPoint[]; provider:TileProvider; locale:ExploreLocale;
 selected:string|null; onSelect:(id:string)=>void;
}) {
 const container = useRef<HTMLDivElement>(null);
 const instance = useRef<{map:LeafletMap;markers:Map<string,Marker>}|null>(null);
 const [status,setStatus] = useState<'loading'|'ready'|'error'>('loading');
 const [touchDrag,setTouchDrag] = useState(false);
 const copy = exploreCopy[locale];

 useEffect(()=>{
  let stopped = false;
  let map:LeafletMap|undefined;
  let resize:ResizeObserver|undefined;
  const fail = ()=>{if(!stopped) setStatus('error');};
  const timer = setTimeout(fail,8000);

  void import('leaflet').then(L=>{
   if(stopped || !container.current) return;
   map = L.map(container.current,{
    attributionControl:false,zoomControl:false,scrollWheelZoom:false,zoomAnimation:false,
    dragging:!window.matchMedia('(pointer: coarse)').matches,
   });
   map.fitBounds(points.map(point=>[point.latitude,point.longitude]),
    {padding:[30,30],maxZoom:16,animate:false});
   L.control.zoom({zoomInTitle:copy.zoomIn,zoomOutTitle:copy.zoomOut}).addTo(map);
   const markers = new Map<string,Marker>();
   for(const point of points){
    const pin = document.createElement('span');
    pin.textContent = String(point.rank);
    const label = point.rank + '. ' + point.name;
    const icon = L.divIcon({className:styles.pin,html:pin,iconSize:[44,44],iconAnchor:[22,22]});
    const marker = L.marker([point.latitude,point.longitude],{icon,title:label}).addTo(map);
    marker.on('click',()=>onSelect(point.id));
    const element = marker.getElement();
    if(element){
     element.setAttribute('aria-label',label);
     element.setAttribute('aria-pressed','false');
     element.addEventListener('keydown',event=>{
      if(event.key===' '){event.preventDefault();onSelect(point.id);}
     });
    }
    markers.set(point.id,marker);
   }
   instance.current = {map,markers};
   resize=new ResizeObserver(()=>map?.invalidateSize({pan:false}));
   resize.observe(container.current);
   let loaded = false;
   L.tileLayer(provider.template,{noWrap:true,maxZoom:18,updateWhenIdle:true,keepBuffer:1})
    .on('loading',()=>{loaded=false;})
    .on('tileload',()=>{
     loaded=true;
     clearTimeout(timer);
     if(!stopped) setStatus('ready');
    })
    .on('load',()=>{
     if(!loaded){clearTimeout(timer);fail();}
    })
    .addTo(map);
  }).catch(fail);

  return ()=>{
   stopped=true;
   clearTimeout(timer);
   resize?.disconnect();
   instance.current=null;
   map?.remove();
  };
 },[copy.zoomIn,copy.zoomOut,onSelect,points,provider.template]);

 useEffect(()=>{
  const current = instance.current;
  if(!current) return;
  for(const [id,marker] of current.markers){
   marker.getElement()?.setAttribute('aria-pressed',String(id===selected));
   marker.setZIndexOffset(id===selected ? 1000 : 0);
  }
  const picked = selected && current.markers.get(selected);
  if(picked) current.map.panInside(picked.getLatLng(),{padding:[35,35],animate:false});
 },[selected,status]);

 return <>
  {status==='ready'&&<button type="button" className={`button button-secondary ${styles.touchDrag}`} aria-pressed={touchDrag}
   onClick={()=>{
    const dragging=instance.current?.map.dragging;
    if(!dragging)return;
    if(touchDrag)dragging.disable();else dragging.enable();
    setTouchDrag(!touchDrag);
   }}>{copy.panMap}</button>}
  <div ref={container} className={styles.map} aria-label={copy.map+' · '+provider.attribution}
   role="group" data-map-status={status}/>
  {status!=='ready' && <p role="status">{status==='loading'?copy.loadingMap:copy.mapError}</p>}
  <p className={styles.attribution}>
   <a href={provider.attributionUrl}>{provider.attribution}</a>
   {provider.dataAttributions?.map(({label,url})=><span key={url}> · <a href={url}>{label}</a></span>)}
  </p>
 </>;
}
