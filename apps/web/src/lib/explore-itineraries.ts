import type {ExploreGuide} from './api';
import type {ExploreLocale} from './explore';

type Day = {
 stops: readonly string[];
 pl: string;
 en: string;
};

const itineraries = new Map<string, readonly [Day, Day]>([
 ['it/rome', [
  {
   stops:['flavian-amphitheatre-colosseum','pantheon','navona-square'],
   pl:'Zacznij przy Koloseum. Stamtąd przejdź w stronę Panteonu i zakończ spacer na Piazza Navona. Przy krótkiej wizycie wybierz jedno wnętrze do zwiedzenia i zobacz pozostałe miejsca z zewnątrz.',
   en:'Start at the Colosseum, walk towards the Pantheon and finish at Piazza Navona. On a short visit, choose one interior to explore and see the other landmarks from outside.',
  },
  {
   stops:['trevi-fountain','spanish-steps'],
   pl:'Drugiego dnia połącz Fontannę di Trevi ze Schodami Hiszpańskimi. Ten krótszy spacer zostawia czas na miejsce z pierwszego dnia, do którego chcesz wrócić.',
   en:'Pair the Trevi Fountain with the Spanish Steps on day two. The shorter walk leaves time to revisit a stop from day one.',
  },
 ]],
 ['es/barcelona', [
  {
   stops:['barcelona-cathedral','palau-musica'],
   pl:'Zacznij przy katedrze w Dzielnicy Gotyckiej i przejdź do Pałacu Muzyki Katalońskiej. Po drodze porównaj wąskie uliczki wokół katedry z dekoracyjną fasadą sali koncertowej.',
   en:'Start at the cathedral in the Gothic Quarter and walk to the Palau de la Música Catalana. Compare the narrow lanes around the cathedral with the concert hall’s ornate façade.',
  },
  {
   stops:['casa-batllo','sagrada-familia','park-guell'],
   pl:'Na drugi dzień wybierz architekturę Gaudíego. Zacznij przy Casa Batlló, potem zobacz Sagradę Famílię. Park Güell leży dalej na północ i wymaga osobnego odcinka podróży.',
   en:'Spend day two on Gaudí’s architecture. Start at Casa Batlló, then visit the Sagrada Família. Park Güell is farther north, so plan a separate leg for it.',
  },
 ]],
 ['cz/prague', [
  {
   stops:['old-town-square','charles-bridge','prague-castle'],
   pl:'Z Rynku Staromiejskiego idź w stronę Mostu Karola. Po przejściu przez Wełtawę zostaw czas na podejście do Zamku Praskiego. Wybierz wcześniej, które wnętrza chcesz zobaczyć.',
   en:'From Old Town Square, head towards Charles Bridge. After crossing the Vltava, allow time for the uphill walk to Prague Castle. Decide in advance which interiors you want to see.',
  },
  {
   stops:['municipal-house','petrin-tower'],
   pl:'Zobacz secesyjny Miejski Dom Reprezentacyjny w centrum. Na wieżę Petřín po drugiej stronie Wełtawy zaplanuj osobny odcinek, szczególnie jeśli chcesz wejść na wzgórze pieszo.',
   en:'See the Art Nouveau Municipal House in the centre. Set aside a separate outing for Petřín Tower across the Vltava, especially if you want to walk up the hill.',
  },
 ]],
 ['pl/krakow', [
  {
   stops:['wawel','cloth-hall','st-marys'],
   pl:'Zacznij na Wawelu i idź ulicą Grodzką na Rynek Główny. Sukiennice i bazylikę Mariacką zobacz podczas tego samego spaceru. Jeśli zwiedzasz wnętrza na Wawelu, zostaw na nie osobny czas.',
   en:'Start at Wawel and follow Grodzka Street to the Main Square. See the Cloth Hall and St Mary’s Basilica on the same walk. Set aside extra time if you plan to tour the castle interiors.',
  },
  {
   stops:['barbican','planty'],
   pl:'Zacznij przy Barbakanie i wybierz odcinek Plant wokół Starego Miasta. Spacer łatwo skrócić, wracając jedną z ulic w stronę Rynku Głównego.',
   en:'Start at the Barbican and walk a section of the Planty gardens around the Old Town. Take a side street back towards the Main Square if you want a shorter walk.',
  },
 ]],
 ['fr/paris', [
  {
   stops:['louvre','notre-dame','luxembourg-garden'],
   pl:'Zacznij przy Luwrze i wybierz, czy wchodzisz do muzeum. Potem idź wzdłuż Sekwany do Notre-Dame i przejdź na lewy brzeg do Ogrodu Luksemburskiego. Jeśli planujesz dłuższą wizytę w Luwrze, ogród zostaw jako opcję.',
   en:'Start at the Louvre and decide whether to go inside. Follow the Seine to Notre-Dame, then cross to the Left Bank for the Luxembourg Garden. Keep the garden optional if you plan to spend longer in the museum.',
  },
  {
   stops:['arc-de-triomphe','eiffel-tower'],
   pl:'Zacznij przy Łuku Triumfalnym. Do Wieży Eiffla podejdź od strony Trocadéro, żeby najpierw zobaczyć ją z drugiego brzegu Sekwany. Jeśli chcesz wjechać na wieżę, zaplanuj wokół tego resztę dnia.',
   en:'Start at the Arc de Triomphe. Approach the Eiffel Tower via Trocadéro for a view from across the Seine before heading to the tower. If you plan to go up, build the rest of the day around that visit.',
  },
 ]],
 ['at/vienna', [
  {
   stops:['st-stephens-cathedral','hofburg','volksgarten'],
   pl:'Zacznij przy katedrze św. Szczepana, potem przejdź przez dziedzińce Hofburga w stronę Heldenplatz. Volksgarten leży tuż obok i sprawdzi się na koniec spaceru, zwłaszcza jeśli wcześniej zwiedzasz wnętrza pałacu.',
   en:'Start at St Stephen’s Cathedral and walk through the Hofburg courtyards towards Heldenplatz. Finish nearby in the Volksgarten, especially if you spent time touring the palace interiors.',
  },
  {
   stops:['belvedere','schonbrunn-palace'],
   pl:'W Belwederze wybierz galerię albo spacer między pałacami. Na Schönbrunn przewidź osobny dojazd. Jeśli chcesz zobaczyć wnętrza obu rezydencji, wybierz wcześniej, która jest dla Ciebie ważniejsza.',
   en:'At the Belvedere, choose between the gallery and a walk between the palaces. Allow for a separate journey to Schönbrunn. If you want to see both interiors, decide which one is your priority.',
  },
 ]],
 ['hu/budapest', [
  {
   stops:['fishermans-bastion','shoes-on-the-danube','hungarian-parliament'],
   pl:'Z Baszty Rybackiej spójrz na Peszt, zanim zejdziesz ze wzgórza zamkowego nad Dunaj. Po przejściu na drugi brzeg obejrzyj pomnik Buty na brzegu Dunaju i zakończ spacer przy parlamencie.',
   en:'Look across to Pest from Fisherman’s Bastion before leaving the Castle District. Cross the Danube to see the Shoes on the Danube Bank memorial, then finish at the Parliament building.',
  },
  {
   stops:['heroes-square','city-park'],
   pl:'Podejdź do placu Bohaterów od strony alei Andrássyego. Za placem wejdź do Lasku Miejskiego i wybierz trasę w stronę zamku Vajdahunyad albo Domu Muzyki Węgierskiej.',
   en:'Approach Heroes’ Square along Andrássy Avenue. Continue into City Park and choose a walk towards Vajdahunyad Castle or the House of Music Hungary.',
  },
 ]],
 ['pt/lisbon', [
  {
   stops:['rossio','praca-do-comercio','sao-jorge-castle'],
   pl:'Z Rossio przejdź przez Baixę do Praça do Comércio. Zostaw siły na podejście do zamku św. Jerzego i czas na widoki z góry. Przy krótkiej wizycie wystarczy dolna część trasy między placami.',
   en:'Walk from Rossio through Baixa to Praça do Comércio. Save your energy for the uphill walk to São Jorge Castle and leave time for the views. On a shorter visit, stick to the lower stretch between the squares.',
  },
  {
   stops:['jeronimos-monastery','belem-tower'],
   pl:'Na Belém zaplanuj osobny dojazd z centrum. Zacznij przy klasztorze Hieronimitów i przejdź nad Tagiem w stronę wieży Belém. Jeśli zależy Ci na wnętrzu jednego z zabytków, wybierz je przed wyruszeniem.',
   en:'Make a separate trip from the centre to Belém. Start at the Jerónimos Monastery and walk along the Tagus towards Belém Tower. If you want to go inside one of the landmarks, choose it before setting off.',
  },
 ]],
 ['de/berlin', [
  {
   stops:['brandenburg-gate','reichstag-building','grosser-tiergarten'],
   pl:'Zacznij od Bramy Brandenburskiej i przejdź do Reichstagu. Potem wybierz krótki odcinek alejek Tiergarten. Jeśli chcesz wejść do kopuły Reichstagu, sprawdź zasady rejestracji przed wizytą.',
   en:'Start at the Brandenburg Gate and walk to the Reichstag, then explore a short stretch of Tiergarten. If you plan to visit the Reichstag dome, check the registration requirements before you go.',
  },
  {
   stops:['museum-island','east-side-gallery'],
   pl:'Na Wyspie Muzeów wybierz jedno muzeum, na które chcesz przeznaczyć więcej czasu. Do East Side Gallery zaplanuj osobny przejazd i zostaw czas na spacer wzdłuż murali nad Sprewą.',
   en:'Choose one museum on Museum Island to spend more time in. Plan a separate journey to the East Side Gallery and allow time to walk along the murals beside the Spree.',
  },
 ]],
 ['gb/london', [
  {
   stops:['hyde-park-london','westminster-abbey','trafalgar-square'],
   pl:'Zacznij spacer w Hyde Parku, potem przejdź w stronę Opactwa Westminsterskiego. Z Westminsteru idź Whitehall do Trafalgar Square. Przy krótszej wizycie zacznij od opactwa i pomiń zachodni odcinek przez park.',
   en:'Start with a walk in Hyde Park, then head towards Westminster Abbey. From Westminster, follow Whitehall to Trafalgar Square. On a shorter visit, start at the abbey and skip the western stretch through the park.',
  },
  {
   stops:['british-museum','tower-of-london'],
   pl:'W Muzeum Brytyjskim wybierz wcześniej kilka galerii, które najbardziej Cię interesują. Na Tower of London zaplanuj osobny przejazd i zarezerwuj więcej czasu, jeśli chcesz zobaczyć wnętrza twierdzy.',
   en:'Pick a few galleries that interest you at the British Museum. Plan a separate journey to the Tower of London and allow extra time if you want to explore inside the fortress.',
  },
 ]],
 ['it/milan', [
  {
   stops:['milan-cathedral','galleria-vittorio-emanuele-ii','pinacoteca-di-brera'],
   pl:'Zacznij na placu katedralnym i przejdź przez Galerię Wiktora Emanuela II w stronę Brery. Jeśli planujesz wizytę na dachu katedry, zdecyduj, czy tego samego dnia chcesz też zwiedzać pinakotekę.',
   en:'Start in the cathedral square and walk through the Galleria Vittorio Emanuele II towards Brera. If you plan to visit the cathedral roof, decide whether to see the Pinacoteca on the same day.',
  },
  {
   stops:['sforza-castle','parco-sempione'],
   pl:'Zacznij od dziedzińców zamku Sforzów i przejdź dalej do parku Sempione. Jeśli masz mało czasu, połącz krótki spacer po parku z obejrzeniem zamku z zewnątrz.',
   en:'Start in the courtyards of Sforza Castle and continue into Parco Sempione. If time is tight, combine a short park walk with a look at the castle from outside.',
  },
 ]],
 ['es/madrid', [
  {
   stops:['plaza-mayor-madrid','royal-palace-of-madrid','temple-of-debod'],
   pl:'Z Plaza Mayor skieruj się w stronę Pałacu Królewskiego. Świątynię Debod zostaw na koniec spaceru. Jeśli zwiedzasz pałac w środku, potraktuj świątynię jako dodatkowy przystanek zależny od czasu.',
   en:'From Plaza Mayor, head towards the Royal Palace. Save the Temple of Debod for the end of the walk. If you tour the palace interiors, treat the temple as an optional stop depending on the time you have.',
  },
  {
   stops:['museo-del-prado','el-retiro-park'],
   pl:'W Prado wybierz wcześniej kilka sal albo wybrane dzieła. Po muzeum przejdź do parku Retiro i dopasuj długość spaceru do tego, ile czasu zostało po zwiedzaniu.',
   en:'Choose a few galleries or works of art at the Prado before your visit. Afterwards, walk over to El Retiro and adjust the length of your park walk to the time you have left.',
  },
 ]],
 ['pt/porto', [
  {
   stops:['sao-bento-railway-station','porto-cathedral','dom-luis-i-bridge'],
   pl:'Zacznij od płytek azulejos w hali dworca São Bento. Podejdź do katedry, a potem idź w stronę górnego poziomu mostu Ludwika I. Przy krótkiej wizycie możesz zakończyć spacer na punkcie widokowym przy katedrze.',
   en:'Start with the azulejo tiles in the São Bento station hall. Walk uphill to the cathedral and continue towards the upper deck of the Dom Luís I Bridge. On a short visit, finish at the viewpoint by the cathedral.',
  },
  {
   stops:['palacio-da-bolsa','jardins-do-palacio-de-cristal'],
   pl:'Zacznij przy Palácio da Bolsa w dolnej części miasta. Do ogrodów Pałacu Kryształowego prowadzi podejście, więc zostaw czas na przejście. W ogrodach wybierz alejki z widokiem na Douro.',
   en:'Start at Palácio da Bolsa in the lower part of town. Allow time for the uphill stretch to the Crystal Palace gardens, then choose the paths overlooking the Douro.',
  },
 ]],
 ['gr/athens', [
  {
   stops:['acropolis-of-athens','acropolis-museum','ancient-agora-of-athens'],
   pl:'Zacznij od podejścia na Akropol, potem zejdź do Muzeum Akropolu. Agorę zaplanuj jako ostatni przystanek. Jeśli masz tylko część dnia, wybierz Akropol i jedno z pozostałych miejsc.',
   en:'Start with the climb to the Acropolis, then head down to the Acropolis Museum. Visit the Ancient Agora as the last stop. If you only have part of the day, choose the Acropolis and one of the other two stops.',
  },
  {
   stops:['national-garden-athens','panathenaic-stadium'],
   pl:'Przejdź alejkami Ogrodu Narodowego w stronę Zappeionu, a potem skieruj się do Stadionu Panatenajskiego. Jeśli masz mało czasu, wybierz krótsze przejście przez południową część ogrodu.',
   en:'Walk through the National Garden towards the Zappeion, then continue to the Panathenaic Stadium. If time is short, take a more direct route through the southern part of the garden.',
  },
 ]],
]);

export function exploreItinerary(guide:Pick<ExploreGuide,'country'|'slug'|'items'>,locale:ExploreLocale) {
 const days=itineraries.get(`${guide.country}/${guide.slug}`);
 if(!days)return null;
 const places=new Map(guide.items.map(place=>[place.id,place.name]));
 if(days.some(day=>day.stops.some(id=>!places.has(id))))return null;
 return days.map(day=>({
  description:day[locale],
  stops:day.stops.map(id=>({id,name:places.get(id)})),
 }));
}
