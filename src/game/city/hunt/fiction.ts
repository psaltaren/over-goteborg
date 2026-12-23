// What is made up in the hunt's Gothenburg. The streets, the squares, the stops and the public buildings are the
// city's own; the shops, the hotels, the trams' company and the police car are nobody's, since what happens in front of
// them never did. The map keeps the real names for the walk by day (`osm/signs.json`): this is what is painted instead.
// In-world, so Swedish.

import type { Livery } from '../tramModel';

/** Wine red under warm grey, and every line's number in the same amber: no company runs trams like these. */
export const LIVERY: Livery = { body: 0x7a2430, top: 0xcfc8ba, line: '#ffb02e' };

const SHOPS: Record<string, string> = {
  'Pressbyrån': 'Kvällskiosken', '7-Eleven': 'Nattluckan', 'Press Stop': 'Tidningshörnan',
  'Post Bar': 'Bar Frimärket', 'Bon Bon Bar': 'Bar Karamell', 'Espresso House': 'Kaffe & Regn', 'Zaffran': 'Gula Grytan', 'Zozaki': 'Risskålen',
  'Style': 'Klädhängaren', 'Moder Svea': 'Mormors Kjol', 'MK Design& Smycken': 'Silversmedjan', 'Warhammer': 'Spelgrottan',
  'The Right Cut': 'Saxen', 'Dönerbanken': 'Spettet', 'Endorfin Hårvård': 'Hårda Luggen', 'Fixiphone': 'Trasiga Skärmen',
  'Paragon Resort': 'Resebyrå Fjärran', 'Steinbrenner & Nyberg': 'Kostymkällaren', 'Noot': 'Nudelbruket', 'Yo-Yan': 'Wokhörnan',
  'Direkt Optik': 'Glasögonen', 'Yalla Habibi': 'Falafelvagnen', 'Angelini': 'Pastakällaren', 'Betjänten': 'Rockvaktmästaren',
  'Ditzinger': 'Tyglagret', 'Festkläder': 'Balgarderoben', 'Uyghut Mobil & Data Service': 'Mobil & Datahjälpen', 'Ching Palace': 'Röda Lyktan',
  'Bengans Göteborg City': 'Skivbacken', 'Pantbanken': 'Lånekontoret', 'Johanna': 'Linneskåpet', 'V.I.P Hair Design': 'Lockar & Slingor',
  'GANT': 'Skjortfabriken', 'Lundbergs': 'Väskmakaren', 'Jumper': 'Stickboden', 'Flower Bar': 'Buketten', 'Sephora': 'Parfymeriet', 'Togogo': 'Tebubblan',
  'KIKU KÖKET': 'Ångkorgen', 'Subway': 'Smörgåshörnan', 'Master Kebab': 'Grillmästarn', 'Nk Sushi Takame': 'Sushi vid Kanalen', 'MacForum': 'Datorverkstan',
  'Café green & rum': 'Café Gröna Rummet', 'Nordea': 'Kanalbanken', 'Nespresso': 'Kaffebönan', 'Candela Coffee': 'Ljusets Kaffe',
  'Bastard Burgers': 'Burgarbruket', 'Dahls Bageributik': 'Limpan Bageri', 'Klättermusen': 'Vinterboden', 'Essnce Carashmellow': 'Doftlådan',
  'Lighty': 'Lampaffären', 'Synoptik': 'Synskärpan', 'Klippotek Dandy': 'Herrfrisören', 'Naturkompaniet': 'Tält & Kängor', 'Mahogny': 'Möbelhallen',
  'Studio Headpoint': 'Studio Hjässan', 'The Golden Days': 'Den Gyllene Tunnan', 'Piada Mia': 'Brödrullen', 'Danske Bank': 'Sundsbanken',
  "Dinh's Lily Garden Spa": 'Näckrosens Spa', 'Swedbank': 'Ekbanken', 'Honō': 'Glödgrillen', 'Hasselsson': 'Nötskalet', 'Balders Hage': 'Asagården',
  'Ahlströms Konditori': 'Konditori Vetekransen', 'Gothia Antik': 'Antik & Kuriosa', 'Hairzone': 'Hårstudion', 'Koll': 'Brillhuset', 'Ikon': 'Ramverkstan',
  'Göteborgs Pantbank AB': 'Lånekontoret', 'Wolford': 'Strumphuset', 'JOS': 'Juicepressen', 'Moomin Arabia': 'Porslinsboden', 'Tor & Freja': 'Runstenen',
  'Frisör Center': 'Frisörhallen', 'Luigi': 'Pizzeria Roma Nord', 'Apotek Hjärtat': 'Stadsapoteket', 'Åhléns': 'Varuhuset',
  'Mart. Mattsson & Co Eftr. AB': 'Järnhandel & Verktyg', 'Lagerhaus': 'Koppar & Kuddar', 'Självfallet': 'Frisör Virveln', 'Klipphuset': 'Klippstugan',
  'Laila & Björn': 'Hattar & Handskar', 'Läs is more': 'Bokmalen', 'Specsavers': 'Linsen Optik', 'Lester': 'Herrekiperingen',
  'Moneta Mynt och Guld': 'Mynt & Medalj', 'Designtorget': 'Formboden', 'Victoria': 'Modehuset', 'Sporting Salong': 'Biljardsalongen',
  'KlippCenter': 'Snabbklippet', 'miksajo': 'Kryddfatet', 'Aspbäcks Vykort, Brev, Frimärken': 'Vykort, Brev & Lack', 'Gina Tricot': 'Trikåhuset',
  'Polarn O. Pyret': 'Småkläder', 'Smarteyes': 'Skarpa Ögat', 'Kjell & Company': 'Kablar & Kontakter', 'Latteria': 'Mjölkbaren',
  'Konditori Brogyllen': 'Konditori Brofästet', 'Vallgatan 12': 'Innergården', 'Ströms': 'Hörnans Herrmode', 'Akademibokhandeln': 'Stora Bokhandeln',
  'RedDevil': 'Röda Dörren', 'Engelska Tapetmagasinet': 'Tapethandeln', 'Condeco': 'Café Tidtabellen', 'Sorellina': 'Systrarnas Pasta',
  'Beauty Style': 'Skönhetssalongen', 'Bhoga': 'Bord Tretton', 'Fris:ör': 'Sax & Kam', 'The Bishops Arms': 'Puben Tre Ankare', 'Unity Jazz': 'Jazzkällaren',
  'Wrapped': 'Omslaget', 'Grothica': 'Serifen', 'Expilo': 'Utloppet', 'Sing Sing Karaoke': 'Falsksång Karaoke', 'Börjessons': 'Färg & Tapet',
  'Kopps': 'Muggen', 'Yomo': 'Frusen Yoghurt', 'Löfqvist': 'Urmakaren', 'Brand Island': 'Märkeslagret',
  'Champagnebaren Forssén & Öberg': 'Bubbelbaren', 'Discreet Music': 'Vinylkällaren', 'Tandoori kitchen': 'Lerugnen', 'Miya': 'Kimonon',
  'Bar Bruno': 'Bar Hörnlampan', 'Tatch': 'Klockstapeln', 'The BARN': 'Ladan', 'English Bookshop': 'Books & Rain', 'Science Fiction Bokhandeln': 'Rymdbokhandeln',
  'Pinchos': 'Småtallrikar', 'Targaz': 'Lädermakaren', 'Adlibris': 'Pappershandeln', 'Spice Room': 'Kryddrummet', 'Sushi Today': 'Dagens Sushi',
  'Berzelii Choklad': 'Kakaobönan', 'Haglöfs': 'Regnjackan', 'GOS': 'Mjukisdjuren',
};

/** The big letters on the roofs. The station and the museum are the city's, and stay. */
const LETTERS: Record<string, string> = {
  'CENTRALSTATION': 'CENTRALSTATION', 'GÖTEBORGS MUSEUM': 'MUSEUM',
  'HOTEL EGGERS': 'HOTEL ÅSKAN', 'RADISSON BLU': 'HOTEL NORDAN', 'GRAND HOTEL OPERA': 'HOTEL RIDÅN', 'CLARION HOTEL POST': 'HOTEL BREVDUVAN', 'HYATT PLACE': 'HOTEL HAMNEN',
  'NORDSTAN': 'KÖPSTADEN', 'HUFVUDSTADEN': 'KONTORSHUSET', 'ARKADEN': 'PASSAGEN', 'GÖTEBORGS PANTBANK': 'LÅNEKONTORET', 'SKANDIA': 'BRANDSTODEN',
  'STRÖMS': 'HERRMODE', 'ELITE PLAZA HOTEL': 'HOTEL PALATSET',
};

/** The made-up name for a real one; null for one that has none yet (`tests/huntFiction.test.ts` finds those). */
export const madeUp = (name: string): string | null => SHOPS[name] ?? LETTERS[name] ?? null;
/** What to paint: never the real name, even if the map has learnt of a new shop. */
export const naming = (name: string): string => madeUp(name) ?? 'Butik';

/** What the stops' displays say between the trams, as the story goes. */
export const NOTICES = {
  missing: 'Ett paket saknas. Har du sett budet? Ring Växeln.',
  called: 'Samtal till alla bud. Alla bud tillbaka.',
  waiting: 'Elias. Vi väntar på dig i Grand Central.',
};
