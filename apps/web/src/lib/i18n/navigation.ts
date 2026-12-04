import type {Locale} from "./config.ts";
type NavigationLabels={
 flights:string;cityBreak:string;explore:string;weekend:string;destinations:string;budget:string;
 howItWorks:string;main:string;saved:string;menu:string;more:string;
};
export const navigation:Record<Locale,NavigationLabels>={
 pl:{flights:"Loty",cityBreak:"City break",explore:"Co zobaczyć",weekend:"Na weekend",destinations:"Kierunki",budget:"Kalkulator budżetu",howItWorks:"Jak działa HopTrip",main:"Nawigacja główna",saved:"Zapisane",menu:"Menu",more:"Więcej"},
 ru:{flights:"Перелёты",cityBreak:"Поездки в города",explore:"Что посмотреть",weekend:"На выходные",destinations:"Направления",budget:"Калькулятор бюджета",howItWorks:"Как работает HopTrip",main:"Основная навигация",saved:"Сохранённое",menu:"Меню",more:"Ещё"},
 en:{flights:"Flights",cityBreak:"City breaks",explore:"Explore",weekend:"Weekends",destinations:"Destinations",budget:"Budget calculator",howItWorks:"How HopTrip works",main:"Main navigation",saved:"Saved",menu:"Menu",more:"More"},
 uk:{flights:"Перельоти",cityBreak:"Поїздки до міст",explore:"Що подивитися",weekend:"На вихідні",destinations:"Напрямки",budget:"Калькулятор бюджету",howItWorks:"Як працює HopTrip",main:"Основна навігація",saved:"Збережене",menu:"Меню",more:"Ще"},
};

export function activeNavigation(path:string,hash:string):string|undefined {
 if(path==='/' && hash==='#home-destinations' || path==='/destinations' || path.startsWith('/destinations/'))return '/destinations';
 if(path==='/explore' || path.startsWith('/explore/'))return '/explore';
 if(['/tanie-loty-na-weekend','/saved','/info/trip-budget','/city-break'].includes(path))return path;
 if(['/deals','/from','/routes'].some(base=>path===base || path.startsWith(base+'/')))return '/deals';
}
