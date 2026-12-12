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
    title: 'Så räknas värdet',
    paragraphs: [
      'Värdet bygger på verkliga sålda priser för just din pressning, inte på vad folk begär i annonser.',
      'Källorna är Discogs försäljningsstatistik och Traderas sålda slutpriser. eBay används bara om tillgången till eBays sålda priser har godkänts. Priser i andra valutor räknas om till kronor med ECB:s dagskurs.',
      'Resultatet är ett medianpris över tid, och perioden står alltid med. Tryck på i-ikonen vid värdet för att se hur det räknats fram.',
      'Först visas ett preliminärt värde direkt. Det byts automatiskt mot det fullständiga värdet när det är klart.',
      'Värdet uppdateras varje måndag. Ditt skick ändrar inte värdet automatiskt.',
    ],
  },
  {
    title: 'Prishistorik',
    paragraphs: [
      'Varje gång värdet uppdateras sparas en punkt i skivans prishistorik. Historiken blir alltså längre och säkrare med tiden.',
      'Ett helt år bakåt går oftast inte att få fram. Discogs ger inga datum för sina värden, och för en viss pressning finns ofta bara några få daterade försäljningar.',
      'Appen hittar aldrig på priser för att fylla ut historiken.',
    ],
  },
  {
    title: 'Skivmässor',
    paragraphs: [
      'Under Butiker finns en kalender med skivmässor. Du kan slå på en påminnelse för mässor i din region.',
      'Datum och tider kan ändras. Kontrollera alltid hos arrangören innan du reser.',
      'Ta med önskelistan. Appen visar vilka skivor du letar efter och vad de brukar säljas för.',
    ],
  },
  {
    title: 'Vänner och integritet',
    paragraphs: [
      'Appen har högst sex konton: administratören och upp till fem inbjudna vänner. Varje person har en egen samling och önskelista. Ingen kan ändra någon annans skivor.',
      'Under Min profil väljer du vad vänner ser. Ditt värde är dolt som standard. Dina foton är alltid privata. En enskild skiva kan döljas i Ändra uppgifter.',
      'Reglerna gäller i databasen, inte bara i appen. Ingen kan läsa dina dolda uppgifter, inte ens genom att anropa databasen direkt.',
    ],
  },
  {
    title: 'Vad appen sparar',
    paragraphs: [
      'Appen sparar ditt namn, din e-postadress för inloggning, din profil, dina skivor med pressningsuppgifter, skick och foton, samt värden och prishistorik för pressningarna.',
      'Uppgifterna ligger i en databas hos Supabase inom EU. Foton ligger i ett privat lagringsutrymme som bara du kommer åt.',
      'Appen hämtar uppgifter från Discogs, MusicBrainz, Tradera, Spotify, Google Maps och ECB. Foton läses av med Claude från Anthropic. Inget säljs vidare och appen har ingen reklam.',
      'Under Min profil kan du exportera all din data och radera ditt konto.',
    ],
  },
  {
    title: 'Om appen',
    paragraphs: [
      'Vinylsamling är en privat app för en liten grupp vänner. Den är inte kommersiell.',
      "This application uses Discogs' API but is not affiliated with, sponsored or endorsed by Discogs.",
      'Prisuppgifter från Tradera visas med länk till Tradera.',
    ],
  },
];
