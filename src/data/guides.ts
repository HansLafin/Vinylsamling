// Guider: det enda stället i appen där längre hjälptext står synlig.
export interface Guide {
  title: string;
  paragraphs: string[];
}

export const GUIDES: Guide[] = [
  {
    title: 'Så identifierar du en pressning',
    paragraphs: [
      'Samma album finns ofta i många pressningar: olika länder, år och skivbolag. Det är pressningen som avgör värdet och ofta också ljudet.',
      '1. Katalognumret. Står på etiketten, ryggen eller baksidan, till exempel CBS 25100. Det är ofta det snabbaste sättet att hitta rätt utgåva.',
      '2. Land. Leta efter "Made in …" på etiketten. "Printed in …" på omslaget gäller bara trycket av omslaget.',
      '3. År. Står ofta som ℗ eller © på etiketten. Det året kan vara albumets första utgivning, inte just din pressning.',
      '4. Etiketten. Färger, logga och text längs kanten skiljer pressningar åt och kan datera dem.',
      '5. Matrisnumret i deadwax. Den säkraste identifieraren när två pressningar ser exakt likadana ut.',
    ],
  },
  {
    title: 'Deadwax och matrisnummer',
    paragraphs: [
      'Deadwax, eller runout, är den blanka ringen mellan sista spåret och etiketten. Där har fabriken ristat eller stämplat in ett matrisnummer för varje sida, ibland också initialer och andra tecken.',
      'Skriv av allt som står, i samma ordning, för sida A och sida B. Även små tecken kan skilja två pressningar åt.',
      'Fotografera i vinklat ljus. Håll telefonen rakt ovanför skivan och lys med en ficklampa från sidan, så syns gravyren. Rakt ljus ovanifrån ger bara reflexer.',
      'Går det inte att läsa på fotot, skriv in numret för hand. Det går ofta lättare att läsa direkt på skivan med lite lutning.',
    ],
  },
  {
    title: '"Made in EEC" betyder Europa',
    paragraphs: [
      'Under 1980- och 90-talen märktes många skivor "Made in EEC" i stället för ett land. Det betyder att skivan pressades någonstans i dåvarande EG, men inte var.',
      'Discogs listar sådana pressningar som Europa, och det gör appen också. Fyll aldrig i ett visst land bara utifrån EEC-märkningen.',
      'Vill du veta exakt fabrik avslöjar matrisnumret ofta det, till exempel genom fabrikens kod i deadwax.',
    ],
  },
  {
    title: 'Vilka pressningar låter bäst?',
    paragraphs: [
      'Det finns inga regler som alltid stämmer, men några tumregler gäller ofta.',
      'Originalpressningar från artistens hemland är oftast mest eftertraktade. De är ofta gjorda från de ursprungliga masterbanden.',
      'Tidiga pressningar från samma land låter ofta bättre än senare, eftersom pressformarna slits med tiden.',
      'Var försiktig med billiga nyutgåvor och lågprisserier. De kan vara gjorda från sämre kopior av banden eller från digitala källor.',
      'Piratkopior och inofficiella utgåvor låter ofta sämre och har lågt värde.',
      'Skicket betyder minst lika mycket som pressningen. En välbevarad senare pressning låter ofta bättre än en sliten original.',
    ],
  },
  {
    title: 'Fotografera en skiva',
    paragraphs: [
      'Börja med ett foto. Appen säger vad som saknas och föreslår nästa foto, men tvingar inte fram fler än som behövs.',
      'Etiketten (sida A) ger mest: artist, titel, katalognummer, skivbolag, land och år.',
      'Baksidan, särskilt nederkanten, ger ofta katalognummer, år och "Printed in …".',
      'Streckkoden hittar albumet snabbt, men samma kod kan finnas på pressningar från flera länder.',
      'Deadwax behövs bara när pressningar ser likadana ut. Använd vinklat ljus, se guiden om deadwax.',
      'Undvik reflexer: vinkla skivan lätt bort från lampan och fotografera i dagsljus om det går.',
    ],
  },
  {
    title: 'Så sätts värdet',
    paragraphs: [
      'Appen hittar aldrig på priser. Under Värde & pris på varje skiva skriver du in värdet själv, eller hämtar ett prisförslag från Discogs.',
      'Discogs prisförslag bygger på Discogs försäljningar för just den pressningen och det skicket. Det kräver en egen gratis Discogs-nyckel under Min profil. Priser i andra valutor räknas om till kronor med ECB:s referenskurs.',
      'Discogs priser visas bara nyhämtade och sparas inte. Väljer du att använda prisförslaget sparas det som ditt eget värde med datum.',
      'Vill du se sålda priser på Tradera finns en länk under Värde & pris.',
    ],
  },
  {
    title: 'Prishistorik',
    paragraphs: [
      'Varje gång du ändrar värdet på en skiva sparas en punkt i skivans prishistorik, högst en per dag. Historiken blir längre med tiden.',
      'Appen hittar aldrig på priser för att fylla ut historiken.',
    ],
  },
  {
    title: 'Säkerhetskopia',
    paragraphs: [
      'Samlingen sparas bara i den här telefonen. Det finns inget konto och ingen inloggning.',
      'Gör en säkerhetskopia ibland under Min profil, och spara filen i iCloud Drive eller Filer. Byter du telefon öppnar du appen där och väljer Återställ från fil.',
      'Tar du bort appen eller rensar Safaris webbplatsdata försvinner samlingen, om du inte har en säkerhetskopia.',
    ],
  },
  {
    title: 'Dela samlingen och önskelistan',
    paragraphs: [
      'Både under Samling och under Önskelista finns Dela via SMS. Den skickar artist, titel och år för hela listan, aldrig värden eller anteckningar.',
      'En kompis kan öppna samma webbadress och få en helt egen, tom samling. Era samlingar är helt oberoende av varandra.',
    ],
  },
  {
    title: 'Vad appen sparar',
    paragraphs: [
      'Allt du skriver in sparas bara i telefonen: ditt namn, din hemort, dina skivor, skick, värden och prishistorik, och din Discogs-nyckel om du lagt in en.',
      'Appen hämtar uppgifter från MusicBrainz (sökning och streckkoder), Apple (omslag), Spotify (spelaren), Odesli (Spotify-länkar), OpenStreetMap (butiker och karta), Discogs (priser, med din nyckel) och ECB (växelkurser). Inget säljs vidare och appen har ingen reklam.',
    ],
  },
  {
    title: 'Om appen',
    paragraphs: [
      'MyVinylWorld är en privat app. Den är inte kommersiell.',
      "This application uses Discogs' API but is not affiliated with, sponsored or endorsed by Discogs.",
    ],
  },
];
