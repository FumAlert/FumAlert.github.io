// Romanian is the main language. English is the second one.
// Page text lives in index.html: Romanian as content, English in data-en attributes
// (or in the matching <article lang="en">). Text made by JavaScript lives here.
const STRINGS = {
  loading: ['Se încarcă', 'Loading'],
  detections: [{ one: '{n} detecție termică', few: '{n} detecții termice', other: '{n} de detecții termice' }, { one: '{n} thermal detection', other: '{n} thermal detections' }],
  chooseDates: ['Alege date valide', 'Choose valid dates'],
  chooseDatesHelp: ['Prima dată nu poate fi după ultima.', 'The first date must not be after the last one.'],
  collected: ['Date colectate la {time}.', 'Collected {time}, Romanian time.'],
  noData: ['Nu au fost colectate încă date satelitare.', 'No satellite data has been collected yet.'],
  stale: ['Ultima colectare a datelor: {ago}. Detecțiile mai noi nu apar pe hartă.', 'Data was last collected {ago}. Newer detections are not shown.'],
  gap: ['Nu avem date pentru toată perioada aleasă, deci pot lipsi detecții.', 'We have not collected data for this whole period, so detections may be missing.'],
  failing: ['Ultima colectare a eșuat pentru: {list}.', 'The last collection failed for: {list}.'],
  allHidden: ['Toate detecțiile de aici sunt ascunse de filtrele de mai sus.', 'All detections here are hidden by the filters above.'],
  empty: ['Nicio detecție în această perioadă și zonă. Norii și pauzele dintre treceri pot ascunde incendii.', 'No detections in this period and area. Clouds and the gaps between passes can hide fires.'],
  loadError: ['Datele nu s-au încărcat', 'Fire data did not load'],
  loadErrorHelp: ['Verifică conexiunea, apoi reîncarcă pagina.', 'Check your connection, then reload the page.'],
  never: ['Niciodată', 'Never'],
  none: ['Niciuna', 'None'],
  working: ['Funcționează', 'Working'],
  failed: ['A eșuat. Detalii tehnice, în engleză: {error}', 'Failed. {error}'],
  stored: ['Total stocat: {count}. Cea mai recentă: {time}. Sursa colectării: {route}.', '{count} stored. The latest is from {time}, Romanian time. Collected through: {route}.'],
  storedNone: ['Nicio detecție stocată încă. Sursa colectării: {route}.', 'No detections stored yet. Collected through: {route}.'],
  routePublic: ['fișierele publice FIRMS pe 7 zile', 'FIRMS public 7-day files'],
  routeApi: ['API-ul FIRMS', 'FIRMS Area API'],
  minutesAgo: [{ one: 'acum {n} minut', few: 'acum {n} minute', other: 'acum {n} de minute' }, '{n} min ago'],
  hoursAgo: [{ one: 'acum {n} oră', few: 'acum {n} ore', other: 'acum {n} de ore' }, '{n} h ago'],
  daysAgo: [{ one: 'acum {n} zi', few: 'acum {n} zile', other: 'acum {n} de zile' }, '{n} days ago'],
  notGiven: ['Nespecificat', 'Not given'],

  watchNone: ['nicio detecție', 'no detections'],
  watchScope: ['În perioada aleasă, pe o rază de {km} km, la orice nivel de încredere.', 'In the chosen period, within {km} km, at any confidence level.'],
  watchZero: ['Asta nu înseamnă că nu s-a ars nimic. Sateliții trec doar de câteva ori pe zi și pot rata focurile mici, scurte, mocnite sau acoperite de nori.', 'This does not mean that nothing burned. Satellites pass only a few times a day and can miss fires that are small, short, smouldering or under cloud.'],
  watchNewest: ['Cea mai nouă observație primită de la sateliți, din toată regiunea, nu neapărat de aici: {time}.', 'Newest satellite observation received, from the whole region and not necessarily from here: {time}.'],
  watchClosest: ['Cea mai apropiată detecție din afara zonei: la {km}, lângă {place}, {time}', 'Closest detection outside this area: {km} away, near {place}, {time}'],
  watchNoOther: ['Nicio altă detecție în România în această perioadă.', 'No other detections in Romania in this period.'],
  watchStation: ['Aerul măsurat la cea mai apropiată stație, {label}, la {km}: {values}, {time}.', 'Air measured at the nearest station, {label}, {km} away: {values}, {time}.'],
  watchStationOld: ['Valorile sunt vechi ({ago}) și nu arată aerul de acum.', 'These values are old ({ago}) and do not show the air now.'],
  watchNoStation: ['Nu avem măsurători ale aerului de la o stație apropiată.', 'We have no air measurements from a nearby station.'],

  areaNews: ['Știri despre arderi în zonă', 'News about burning in this area'],
  areaNewsMeaning: ['Sunt relatări din presă, nu detecții din satelit.', 'These are press reports, not satellite detections.'],
  areaNewsSearched: ['Căutate manual pe {time}. Pot exista și altele.', 'Searched by hand on {time}. There may be others.'],

  anomaly: ['Anomalie termică detectată din satelit', 'Satellite thermal anomaly'],
  nearPlace: ['Lângă {place}, {county}', 'Near {place}, {county}'],
  fromPlace: ['La {km} de centrul localității {place}', '{km} from the centre of {place}'],
  inCounty: ['Județul {county}', '{county} county'],
  nearBorder: ['În afara graniței, lângă județul {county}', 'Just outside the border, near {county}'],
  detected: ['Detectată', 'Detected'],
  coordinates: ['Coordonate', 'Coordinates'],
  satellite: ['Satelit', 'Satellite'],
  power: ['Putere radiativă', 'Radiative power'],
  confidence: ['Încredere', 'Confidence'],
  pass: ['Trecere', 'Pass'],
  day: ['Ziua', 'Day'],
  night: ['Noaptea', 'Night'],
  pixel: ['Dimensiune pixel', 'Pixel size'],
  retrieved: ['Colectată', 'Collected'],
  inside: ['Sursa de căldură se află undeva în zona punctată. Satelitul nu poate spune ce ardea.', 'The heat source is somewhere inside the dashed area. The satellite cannot tell what was burning.'],
  source: ['Sursa: NASA FIRMS. ', 'Source: NASA FIRMS. '],
  check: ['Verifică pe NASA FIRMS', 'Check it on NASA FIRMS'],

  news: ['Știre: {what}', 'News report: {what}'],
  cause: ['Cauza, potrivit {who}: {cause}', 'Cause according to {who}: {cause}'],
  noCause: ['Articolele citite nu precizează cauza.', 'The reports we read do not give a cause.'],
  strong: ['Potrivire puternică: la {km} de centrul localității {place}.', 'Strong match: {km} from the centre of {place}.'],
  possible: ['Potrivire posibilă: la {km} de centrul localității {place}.', 'Possible match: {km} from the centre of {place}.'],
  before: ['Satelitul a trecut cu {span} înainte de prima știre.', 'The satellite passed {span} before the first report.'],
  after: ['Satelitul a trecut la {span} după prima știre.', 'The satellite passed {span} after the first report.'],
  notMentioned: ['Știrea nu menționează această detecție.', 'The report does not mention this satellite detection.'],
  site: ['Sursă de căldură cunoscută: {name}', 'Known hot site: {name}'],
  siteText: ['Centrul pixelului este la {km} de fabrică. Cuptoarele de ciment sunt foarte fierbinți, deci probabil este fabrica, nu un incendiu. ', 'The pixel centre is {km} from the plant. Cement kilns run very hot, so this is probably the plant and not a fire. '],
  siteLink: ['Localizarea fabricii', 'Plant location'],
  interpretation: ['Este interpretarea noastră, nu o cauză confirmată.', 'This is our interpretation, not a confirmed cause.'],
  unknown: ['Cauză necunoscută', 'Cause unknown'],
  searched: ['Am căutat în presă la {time} și nu am găsit nicio știre potrivită.', 'We searched the news on {time} and found no matching report.'],
  notSearched: ['Nu am căutat încă știri despre această detecție.', 'We have not searched the news for this detection yet.'],
  minutes: [{ one: '{n} minut', few: '{n} minute', other: '{n} de minute' }, '{n} min'],
  hours: [{ one: '{n} oră', few: '{n} ore', other: '{n} de ore' }, '{n} h'],

  good: ['Bună', 'Good'],
  fair: ['Acceptabilă', 'Fair'],
  moderate: ['Moderată', 'Moderate'],
  poor: ['Proastă', 'Poor'],
  veryPoor: ['Foarte proastă', 'Very poor'],
  extremelyPoor: ['Extrem de proastă', 'Extremely poor'],
  none: ['Fără categorie', 'No category'],
  station: ['Stația {label}', 'Station {label}'],
  background: ['Stație de fond', 'Background station'],
  traffic: ['Stație de trafic', 'Traffic station'],
  industrial: ['Stație industrială', 'Industrial station'],
  measured: ['Măsurat', 'Measured'],
  modelled: ['Modelat', 'Modelled'],
  unverified: ['Date orare raportate de România, neverificate încă.', 'Hourly data reported by Romania, not verified yet.'],
  reading: ['Ultima măsurătoare: {time}, {ago}.', 'Latest measurement: {time}, {ago}.'],
  oldReading: ['Ultima măsurătoare publicată este din {time}, {ago}. Nu arată aerul de acum.', 'The latest published measurement is from {time}, {ago}. It does not show the air now.'],
  stationSource: ['Sursa: ', 'Source: '],
  eea: ['Agenția Europeană de Mediu', 'European Environment Agency'],
  modelTitle: ['Estimare a calității aerului', 'Air quality estimate'],
  modelMeaning: ['Calculat de un model atmosferic, nu măsurat aici. O celulă a modelului are circa 11 km, deci un incendiu local nu se vede.', 'Calculated by an atmospheric model, not measured here. A model cell is about 11 km wide, so a local fire does not show.'],
  modelSource: ['Sursa: Copernicus CAMS, prin ', 'Source: Copernicus CAMS, through '],
  chartLoading: ['Se încarcă graficul', 'Loading the chart'],
  chartError: ['Graficul nu s-a încărcat. Închide fereastra și încearcă din nou.', 'The chart did not load. Close this window and try again.'],
  chartMeasured: ['Medii orare din ultimele 30 de zile cu date.', 'Hourly means from the last 30 days with data.'],
  chartModel: ['Linia întreruptă este prognoza.', 'The dashed line is the forecast.'],
  noMeasurements: ['Nu avem încă măsurători de la stații.', 'We have no station measurements yet.'],
  newMeasurements: ['Cea mai nouă măsurătoare: {time}.', 'Newest measurement: {time}.'],
  oldMeasurements: ['Măsurătorile sunt vechi: cele mai noi publicate de Agenția Europeană de Mediu pentru România sunt din {time}, {ago}. Pătratele goale arată valori vechi.', 'These measurements are old: the newest that the European Environment Agency has published for Romania are from {time}, {ago}. Hollow squares show old values.'],
  modelStatus: ['Zonele colorate: {kind} {time}. Vin dintr-un model, nu din măsurători.', 'Shaded areas: {kind} {time}. They come from a model, not from measurements.'],
  noModel: ['Nu avem estimări ale calității aerului pentru ora aleasă.', 'We have no air quality estimates for the chosen hour.'],
  forecastFor: ['prognoză pentru', 'forecast for'],
  estimateFor: ['estimare pentru', 'estimate for'],
  now: ['Acum', 'Now'],
  hoursAhead: [{ one: 'Prognoză, peste {n} oră', few: 'Prognoză, peste {n} ore', other: 'Prognoză, peste {n} de ore' }, 'Forecast, in {n} hours'],
  forecast: ['Prognoză', 'Forecast'],
  estimated: ['Estimat', 'Estimated'],

  smokeArea: ['Zonă posibil afectată de fum', 'Area possibly affected by smoke'],
  smokeAreaMeaning: ['Până unde ajungea aerul în prima oră, cu vânt modelat de {speed} km/h dinspre {from} spre {to}.', 'How far the air travelled in the first hour, with modelled wind of {speed} km/h from the {from} towards the {to}.'],
  smokeAreaLimits: ['Nu știm dacă a existat fum sau dacă a ajuns în aceste locuri. Estimarea nu ține cont de relief, ploaie, înălțimea fumului sau schimbarea vântului.', 'We do not know whether there was smoke or whether it reached these places. The estimate ignores terrain, rain, the height of the smoke and changes in the wind.'],
  communities: ['Localități din zonă', 'Localities inside the area'],
  community: ['{name}, la {km} (circa {span})', '{name}, {km} away (about {span})'],
  communitiesHelp: ['În paranteză e timpul în care aerul ajungea acolo.', 'In brackets is the time the air took to get there.'],
  moreCommunities: [{ one: 'și încă {n} localitate', few: 'și încă {n} localități', other: 'și încă {n} de localități' }, 'and {n} more'],
  noCommunities: ['Niciun centru de localitate din lista noastră nu e în zonă. Din listă lipsesc unele sate mici.', 'No locality centre from our list is inside the area. The list lacks some small villages.'],
  airMeasured: ['Aerul la stații, înainte și după', 'Air at stations, before and after'],
  airModelled: ['Aerul din model, înainte și după', 'Air from the model, before and after'],
  beforeHours: ['{n} ore înainte', '{n} h before'],
  afterHours: ['{n} ore după', '{n} h after'],
  insideStation: ['în zonă ({label}, la {km})', 'inside ({label}, {km} away)'],
  outsideStation: ['în afara zonei ({label}, la {km})', 'outside ({label}, {km} away)'],
  insideArea: ['în zonă', 'inside'],
  outsideArea: ['în partea opusă', 'opposite side'],
  stationsStop: ['Nu avem măsurători pentru ora detecției: cele mai noi primite de la stații sunt din {time}.', 'We have no measurements for the time of the detection: the newest received from stations are from {time}.'],
  noStationInside: ['Nicio stație care măsoară PM2.5 sau PM10 nu e în zonă.', 'No station measuring PM2.5 or PM10 is inside the area.'],
  noStationHours: ['Stațiile nu au toate orele dinainte și de după detecție.', 'The stations lack some of the hours before and after the detection.'],
  noSmokeAir: ['Nu avem încă valori din model pentru orele din jurul detecției.', 'We have no model values yet for the hours around the detection.'],
  sameCell: ['Zona e prea mică pentru model: ambele părți sunt în aceeași celulă.', 'The area is too small for the model: both sides fall in the same cell.'],
  smokeAirLimits: ['Modelul are celule de circa 11 km și nu poate arăta fumul unui foc local. Valorile arată aerul din regiune. O diferență nu dovedește că focul a schimbat aerul. Sursa: Copernicus CAMS, prin Open-Meteo.', 'Model cells are about 11 km wide and cannot show the smoke of a local fire. The values show the air in the region. A difference does not prove that the fire changed the air. Source: Copernicus CAMS, through Open-Meteo.'],
  smokeMore: ['Vezi localitățile și aerul din zona estimată', 'See the localities and the air in the estimated area'],
  smokeCount: [{ one: '{n} zonă estimată.', few: '{n} zone estimate.', other: '{n} de zone estimate.' }, { one: '{n} estimated area.', other: '{n} estimated areas.' }],
  smokeNote: ['Arată prima oră după fiecare detecție, nu fumul de acum. Apasă pe o zonă pentru localități și aer.', 'They show the first hour after each detection, not smoke now. Select an area for localities and air.'],
  smokeCalmCount: [{ one: '{n} detecție nu are zonă: vântul era prea slab.', few: '{n} detecții nu au zonă: vântul era prea slab.', other: '{n} de detecții nu au zonă: vântul era prea slab.' }, { one: '{n} detection has no area: the wind was too light.', other: '{n} detections have no area: the wind was too light.' }],
  smokeSiteCount: [{ one: '{n} e probabil o fabrică de ciment și nu are zonă.', few: '{n} sunt probabil fabrici de ciment și nu au zonă.', other: '{n} sunt probabil fabrici de ciment și nu au zonă.' }, { one: '{n} is probably a cement plant and has no area.', other: '{n} are probably cement plants and have no area.' }],
  smokeUnknownCount: [{ one: 'Pentru {n} lipsesc datele despre vânt.', few: 'Pentru {n} lipsesc datele despre vânt.', other: 'Pentru {n} lipsesc datele despre vânt.' }, 'Wind data is missing for {n}.'],

  windTitle: ['Vânt estimat', 'Estimated wind'],
  windMeaning: ['Calculat de un model meteo pentru 10 m deasupra solului, nu măsurat aici.', 'Calculated by a weather model for 10 m above ground, not measured here.'],
  windSpeed: ['Viteză', 'Speed'],
  windFrom: ['Bate dinspre', 'Blows from'],
  windGust: ['Rafale', 'Gusts'],
  temperature: ['Temperatură', 'Temperature'],
  humidity: ['Umiditate', 'Humidity'],
  unsteady: ['Fără direcție sigură', 'No dependable direction'],
  windSource: ['Sursa: DWD ICON-EU, prin ', 'Source: DWD ICON-EU, through '],
  windArrow: ['Vânt de {speed} km/h dinspre {from}', 'Wind of {speed} km/h from the {from}'],
  windCalm: ['Vânt slab, {speed} km/h', 'Light wind, {speed} km/h'],
  windStatus: ['Săgețile arată încotro bate vântul: {kind} {time}. Un punct înseamnă vânt slab, sub 6 km/h. Vin dintr-un model, nu din măsurători.', 'Arrows show where the wind is blowing to: {kind} {time}. A dot means light wind, under 6 km/h. They come from a model, not from measurements.'],
  noWind: ['Nu avem date despre vânt pentru ora aleasă.', 'We have no wind data for the chosen hour.'],
  windThen: ['Vântul la ora detecției', 'Wind at the time of the detection'],
  windMissing: ['Nu avem date despre vânt pentru această detecție.', 'We have no wind data for this detection.'],
  windValues: ['{speed} km/h dinspre {from}', '{speed} km/h from the {from}'],
  gustValue: ['rafale de {gust} km/h', 'gusts of {gust} km/h'],
  humidityValue: ['umiditate {humidity}%', 'humidity {humidity}%'],
  smokeTowards: ['Dacă a existat fum, vântul l-ar fi dus spre {to}. Zona galbenă arată cât parcurge aerul de lângă sol într-o oră. Închide fereastra ca să o vezi întreagă.', 'If there was smoke, the wind would have carried it towards the {to}. The yellow area shows how far air near the ground travels in an hour. Close this window to see all of it.'],
  smokeLabel: ['Direcția estimată a fumului', 'Estimated smoke direction'],
  smokeCalm: ['Vântul era prea slab pentru a estima încotro ar fi mers fumul.', 'The wind was too light to estimate where smoke would have gone.'],
  smokeLimits: ['Detecția nu dovedește că a existat fum. Estimarea nu ține cont de relief, de înălțimea fumului sau de schimbarea vântului.', 'The detection does not prove that there was smoke. The estimate ignores terrain, the height of the smoke and changes in the wind.'],
  north: ['nord', 'north'],
  northEast: ['nord-est', 'northeast'],
  east: ['est', 'east'],
  southEast: ['sud-est', 'southeast'],
  south: ['sud', 'south'],
  southWest: ['sud-vest', 'southwest'],
  west: ['vest', 'west'],
  northWest: ['nord-vest', 'northwest'],
  noBands: ['Indicele european nu are categorii pentru CO.', 'The European index has no categories for CO.'],
  airError: ['Datele despre aer nu s-au încărcat.', 'Air quality data did not load.'],
  stationsState: ['Cea mai nouă măsurătoare primită: {time}. Stare: {state}', 'Newest measurement received: {time}. Status: {state}'],
  modelState: ['Ultima colectare: {time}. Stare: {state}', 'Last collected: {time}. Status: {state}'],

  notConnected: ['Stare: neconectată încă. Până atunci, stratul nu apare pe hartă.', 'Status: not connected yet. Until then, the layer does not appear on the map.'],
  meteosatState: ['Cel mai nou fișier primit: {time}. Stare: {state}', 'Newest file received: {time}. Status: {state}'],
  meteosatSpot: ['Anomalie termică văzută de Meteosat', 'Thermal anomaly seen by Meteosat'],
  meteosatCount: [{ one: '{n} loc în perioada și zona alese.', few: '{n} locuri în perioada și zona alese.', other: '{n} de locuri în perioada și zona alese.' }, { one: '{n} place in the chosen period and area.', other: '{n} places in the chosen period and area.' }],
  meteosatNewest: ['Ultima imagine primită: {time}.', 'Latest image received: {time}.'],
  meteosatOld: ['Ultima imagine primită este veche: {time} ({ago}).', 'The latest image received is old: {time} ({ago}).'],
  meteosatNote: ['Pixelii sunt mai mari decât la NASA, iar focurile mici scapă des. Un foc poate apărea în ambele straturi.', 'Pixels are larger than NASA’s and small fires are often missed. One fire can appear in both layers.'],
  meteosatWatch: [{ one: 'Meteosat, la 10 minute: {n} loc cu căldură, văzut ultima dată la {time}.', few: 'Meteosat, la 10 minute: {n} locuri cu căldură, ultimul văzut la {time}.', other: 'Meteosat, la 10 minute: {n} de locuri cu căldură, ultimul văzut la {time}.' }, { one: 'Meteosat, every 10 minutes: {n} place with heat, last seen {time}.', other: 'Meteosat, every 10 minutes: {n} places with heat, the latest seen {time}.' }],
  meteosatSource: ['Sursa: ', 'Source: '],
  meteosatAlso: ['{n} la Meteosat', '{n} from Meteosat'],
  meteosatWatchNone: ['Meteosat, la 10 minute: nicio detecție în datele primite.', 'Meteosat, every 10 minutes: no detections in the data received.'],
  meteosatError: ['Datele Meteosat nu s-au încărcat.', 'Meteosat data did not load.'],
  meteosatInside: ['Sursa de căldură este undeva în jurul zonei punctate, cu raza de 1,5 km. Un pixel acoperă aici circa 1 × 2 km, iar la munte poziția poate fi decalată cu încă 1-2 km. Satelitul nu poate spune ce ardea.', 'The heat source is somewhere around the dashed area, which has a radius of 1.5 km. A pixel covers about 1 × 2 km here, and in the mountains the position can be off by another 1 to 2 km. The satellite cannot tell what was burning.'],
  meteosatLimits: ['Produs demonstrativ, încă în curs de validare. Între prima și ultima observație căldura poate să fi dispărut și revenit.', 'A demonstration product, still being validated. The heat may have gone and come back between the first and last observation.'],
  meteosatSite: ['Aproape de un loc cunoscut ca fierbinte, cum este o fabrică de ciment. Căldura poate veni de acolo.', 'Close to a place known to run hot, such as a cement plant. The heat may come from there.'],
  firstSeen: ['Văzută prima dată', 'First seen'],
  lastSeen: ['Văzută ultima dată', 'Last seen'],
  observations: ['Observații', 'Observations'],
  confidenceMax: ['Încredere maximă', 'Highest confidence'],
  powerMax: ['Putere maximă', 'Highest power'],
  powerLast: ['Ultima putere', 'Latest power'],

  darkMap: ['Hartă întunecată', 'Dark map'],
  standardMap: ['Hartă standard', 'Standard map'],
  imagery: ['Imagine din satelit, {day} (de la NASA)', 'Satellite image, {day} (from NASA)'],
  plainMap: ['Fără hartă de fundal', 'No background map'],
  overlay: ['Detecții din satelit', 'Satellite detections'],
  osmCredit: ['contribuitorii <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', '<a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'],
  firesCredit: ['Incendii', 'Fires'],
  boundariesCredit: ['Limite: OpenStreetMap', 'Boundaries: OpenStreetMap'],
  imageryCredit: ['Imagini', 'Imagery'],
  zoomIn: ['Mărește', 'Zoom in'],
  zoomOut: ['Micșorează', 'Zoom out'],
  close: ['Închide', 'Close'],
  layers: ['Straturi', 'Layers'],

  operator: ['FumAlert este administrat de {name}. Pentru întrebări, cereri privind datele tale sau eliminarea unei informații, scrie la ', 'FumAlert is run by {name}. For questions, requests about your data or to have something removed, write to '],
  operatorMissing: ['Numele și adresa de contact ale operatorului nu sunt completate încă. Site-ul nu trebuie publicat până atunci.', 'The operator’s name and contact address have not been filled in yet. The site must not be published until they are.'],
  privacy: ['Confidențialitate', 'Privacy'],

  askOutside: ['Nu este în lista noastră. Apasă Enter pentru a căuta în OpenStreetMap, care va primi textul scris.', 'Not in our list. Press Enter to search OpenStreetMap, which will receive the text you typed.'],
  searching: ['Se caută în OpenStreetMap', 'Searching OpenStreetMap'],
  nothing: ['Nu am găsit „{query}” în România. Verifică ortografia sau încearcă o localitate apropiată.', 'Nothing found in Romania for “{query}”. Check the spelling or try a nearby town.'],
  searchDown: ['Căutarea de adrese nu este disponibilă. Poți căuta în continuare orașe și sate.', 'Address search is unavailable. Town and village names still work.'],
};

const LANGUAGES = ['ro', 'en'];

/** The language in the address (?lang=en) wins, then the saved choice, then Romanian. */
export function pickLanguage(search, saved) {
  return [new URLSearchParams(search).get('lang'), saved].find((l) => LANGUAGES.includes(l)) ?? 'ro';
}

function saved() {
  try { return localStorage.getItem('lang'); } catch { return null; }
}

export const lang = typeof document === 'undefined' ? 'ro' : pickLanguage(location.search, saved());
export const locale = { ro: 'ro-RO', en: 'en-GB' }[lang];

/** Text for a key, with {placeholders} filled in. A number in `n` picks the plural form. */
export function translate(language, key, values = {}) {
  let text = STRINGS[key][LANGUAGES.indexOf(language)];
  const tag = { ro: 'ro-RO', en: 'en-GB' }[language];
  if (typeof text === 'object') text = text[new Intl.PluralRules(tag).select(values.n)];
  return text.replace(/\{(\w+)\}/g, (_, name) => (typeof values[name] === 'number' ? values[name].toLocaleString(tag) : values[name]));
}
export const t = (key, values) => translate(lang, key, values);
/** Pick the right text from a {ro, en} pair. */
export const pick = (pair) => pair[lang];
export const allStrings = STRINGS;

/** Apply the language to index.html and set up the switch. */
export function applyLanguage() {
  document.documentElement.lang = lang;
  document.querySelectorAll('article[lang]').forEach((a) => { a.hidden = a.lang !== lang; });
  if (lang === 'en') {
    document.querySelectorAll('[data-en]').forEach((n) => { n.textContent = n.dataset.en; });
    for (const name of ['placeholder', 'aria-label', 'content']) {
      document.querySelectorAll(`[data-en-${name}]`).forEach((n) => n.setAttribute(name, n.getAttribute(`data-en-${name}`)));
    }
  }
  document.querySelectorAll('[data-lang]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
    button.addEventListener('click', () => {
      if (button.dataset.lang === lang) return;
      try { localStorage.setItem('lang', button.dataset.lang); } catch { /* the address still carries it */ }
      const url = new URL(location.href);
      if (button.dataset.lang === 'ro') url.searchParams.delete('lang'); else url.searchParams.set('lang', button.dataset.lang);
      history.replaceState(null, '', url);
      location.reload(); // changing only the address would not reload when it has a #page
    });
  });
}
