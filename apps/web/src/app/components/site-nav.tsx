"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {useSyncExternalStore} from 'react';
import {useLocale} from "./locale-provider";
import {navigation,activeNavigation} from "../../lib/i18n/navigation";
import {localizedHref,availableHref,pageLocales} from "../../lib/i18n/routing";
import {shell} from "../../lib/i18n/shell";
import {HeaderDisclosure} from "./header-disclosure";

function subscribeHash(change:()=>void){
 window.addEventListener('hashchange',change);window.addEventListener('popstate',change);
 return ()=>{window.removeEventListener('hashchange',change);window.removeEventListener('popstate',change);};
}
const hashSnapshot=()=>window.location.hash;
const serverHash=()=>'';

export function SiteNav({exploreEnabled=false}:{exploreEnabled?:boolean}) {
 const pathname=usePathname();
 const {locale}=useLocale();
 const hash=useSyncExternalStore(subscribeHash,hashSnapshot,serverHash);
 const labels=navigation[locale];
 const NavLink=locale==="pl" ? Link : "a";
 const currentPath=localizedHref(pathname,"pl");
 const active=activeNavigation(currentPath,hash);
 const primary=[
  {href:"/deals",label:labels.flights},
  {href:"/city-break",label:labels.cityBreak},
  ...(exploreEnabled && (locale==="en" || locale==="pl") ? [{href:"/explore",label:labels.explore}] : []),
  {href:"/saved",label:labels.saved},
 ];
 const secondary=[
  {href:"/tanie-loty-na-weekend",label:labels.weekend},
  {href:"/destinations",label:labels.destinations},
  {href:"/info/trip-budget",label:labels.budget},
 ];
 const renderLink=({href,label}:{href:string;label:string})=>
  <NavLink key={href} href={availableHref(href,locale)} aria-current={active===href ? currentPath===href ? 'page' : 'location' : undefined}>
   {label}{!pageLocales(href).includes(locale) && ` (${shell[locale].polish})`}
  </NavLink>;
 return <>
  <nav className="site-nav site-nav-desktop" aria-label={labels.main}>
   {primary.map(renderLink)}
   <HeaderDisclosure className="header-disclosure site-nav-more" trigger={<>
    {labels.more}<span className="header-chevron" aria-hidden="true"/>
   </>}>
    <div className="header-menu">{secondary.map(renderLink)}</div>
   </HeaderDisclosure>
  </nav>
  <HeaderDisclosure className="header-disclosure site-nav-mobile" label={labels.menu} trigger={<>
   <span className="header-menu-icon" aria-hidden="true"/><span className="header-menu-label">{labels.menu}</span>
  </>}>
   <nav className="header-menu site-nav" aria-label={labels.main}>
    {[...primary,...secondary].map(renderLink)}
   </nav>
  </HeaderDisclosure>
 </>;
}
