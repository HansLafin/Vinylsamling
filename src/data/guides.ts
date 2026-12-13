// Guider: det enda stället i appen där längre hjälptext står synlig.
export interface Guide {
  title: string;
  paragraphs: string[];
}

export const GUIDES: Guide[] = [
  {
    title: 'Det här behövs för att värdera en skiva',
    paragraphs: [
      'Samma album finns ofta i många utgåvor: olika länder, år och skivbolag. Det är utgåvan och skicket som avgör värdet. De här uppgifterna räcker för att hitta exakt rätt utgåva:',
      '1. Artist och albumtitel. Grunden för att hitta rätt skiva.',
      '2. Katalognummer. Står oftast på omslagets rygg, baksidan och skivans mittetikett, till exempel SHVL 804 eller PCS 7067. Skiljer olika länders och årtals utgåvor åt.',
      '3. Matrisnummer (runout). Inristat eller stämplat i den blanka ytan mellan sista spåret och mittetiketten. Avslöjar om det är en åtråvärd förstautgåva eller en senare återpressning.',
      '4. Skivbolag och utgivningsland. Står på etiketten och baksidan, till exempel "Made in Sweden" eller "Printed in UK". "Printed in …" på omslaget gäller bara trycket av omslaget.',
      '5. Utgivningsår och streckkod, när de finns. Gör sökningen snabbare.',
      '6. Ditt bedömda skick.',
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
      'Fota streckkoden på baksidan, så letar appen upp skivan och fyller i uppgifterna. Kontrollera sedan katalognummer, skivbolag och land mot din skiva.',
      'Saknar skivan streckkod, skriv in uppgifterna manuellt. Under Fota skiva står var på skivan du hittar varje uppgift.',
      'Matrisnumret läser du lättast direkt på skivan i snett ljus, se guiden om deadwax.',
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
    title: 'Skaffa en Discogs-nyckel för priser',
    paragraphs: [
      'Nyckeln är gratis och behövs för att appen ska kunna hämta priser från Discogs. Den sparas bara i din telefon.',
      '1. Skapa ett gratis konto på discogs.com i Safari och bekräfta det via mejlet Discogs skickar.',
      '2. Gå till discogs.com/settings/developers (profilbilden, Settings, Developers).',
      '3. Tryck Generate new token. Kopiera den långa raden med bokstäver och siffror.',
      '4. Öppna Min profil i MyVinylWorld och klistra in nyckeln i fältet Discogs-nyckel. Tryck Testa nyckeln.',
      '5. Öppna en skiva, gå till Värde och tryck Hämta pris från Discogs. Välj utgåvan som stämmer med din skiva.',
      'Dela inte nyckeln med någon. Vill du stänga av den trycker du Revoke på samma Discogs-sida.',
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
