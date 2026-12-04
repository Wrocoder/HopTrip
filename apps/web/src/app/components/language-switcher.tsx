"use client";
import {usePathname,useSearchParams} from "next/navigation";
import {useLocale} from "./locale-provider";
import {localizedHref,pageLocales} from "../../lib/i18n/routing";
import {localeNames,type Locale} from "../../lib/i18n/config";
import {shell} from "../../lib/i18n/shell";
import {HeaderDisclosure} from "./header-disclosure";

export function LanguageSwitcher() {
 const pathname=usePathname(),query=useSearchParams();
 const {locale}=useLocale();
 const available=pageLocales(pathname);
 if(available.length<2)return null;
 const label=shell[locale].language;
 const guide=/^\/explore\/[a-z]{2}\//.test(localizedHref(pathname,'pl'));
 function languageHref(language:Locale){
  const params=new URLSearchParams(query);
  if(guide&&language!==locale)params.delete('flightLocale');
  return localizedHref(pathname+(params.size?`?${params}`:''),language);
 }
 return <HeaderDisclosure className="header-disclosure header-language" label={`${label}: ${localeNames[locale]}`} trigger={<>
  <span aria-hidden="true">{locale.toUpperCase()}</span><span className="header-chevron" aria-hidden="true"/>
 </>}>
 <nav className="header-menu language-switcher" aria-label={label}>
  {available.map(language=><a key={language} lang={language} hrefLang={language}
   href={languageHref(language)}
   aria-current={language===locale ? "page" : undefined}
   onClick={event=>{const url=new URL(event.currentTarget.href);url.hash=location.hash;event.currentTarget.href=url.href;}}>{localeNames[language]}</a>)}
 </nav>
 </HeaderDisclosure>;
}
