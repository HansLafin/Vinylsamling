// Guider: det enda stället i appen där längre hjälptext står synlig.
export interface Guide {
  title: string;
  /** Film som visas överst i guiden (filnamn i public/film, utan .mp4) */
  video?: string;
  paragraphs: string[];
}

export const GUIDES: Guide[] = [
  {
    title: 'Så fungerar appen',
    paragraphs: [
      'Samlingen: dina skivor. Överst väljer du Äger, Önskelista eller Tips. Tryck på ett omslag för att öppna skivan. Du kan sortera, filtrera och söka. Sorterar du på artist, betyg eller skick delas skivorna in under gröna rubriker. Äger, Önskelista, Tips, sökrutan och sorteringen stannar kvar överst när du scrollar, och gruppens rubrik stannar under dem. Sorterar du på artist och har minst 20 skivor dyker en bokstavslist upp längs högerkanten när du scrollat ner en bit. Tryck på en bokstav, eller dra fingret längs listen, för att hoppa dit.',
      'Fota skiva: lägg in en ny skiva. Appen guidar dig foto för foto.',
      'Sök: leta upp en artist eller ett album, se artistens bästa album, priser och var du kan köpa skivan.',
      'Butiker: skivbutiker nära dig på en karta, med adress, öppettider och vägbeskrivning. Saknas något kan du fylla i det med Rätta uppgifterna, och med Lägg till butik lägger du till en butik som fattas. Det du sparar syns för alla. Du behöver vara inloggad under Min profil (Automatisk säkerhetskopia).',
      'Guider: den här sidan.',
      'Min profil: tryck på din bild uppe till vänster. Där finns ditt namn, din bild, färgtemat, den automatiska säkerhetskopian och Discogs-nyckeln för priser. Under Färgtema väljer du färg på knappar, sken och skivan som snurrar, och om menyerna överst ska vara av glas (Av, Mild eller Stark). Grön med Glaseffekt Av ser ut som appen gjorde innan glaset kom, och Klassisk grön är den allra första versionen.',
    ],
  },
  {
    title: 'Mitt betyg och Tips för dig',
    paragraphs: [
      'Öppna en skiva i samlingen eller på önskelistan. Under Mitt betyg trycker du Mycket bra, Bra eller Dålig. Det är ditt eget betyg av musiken.',
      'Under Tips i Samlingen får du förslag på skivor du kan gilla, utifrån ditt betyg. Det är fler album av artister du gillar, där kritikernas bästa kommer först, och album av liknande artister.',
      'Tryck på ett tips. Då kan du lägga det på önskelistan, lyssna i Spotify eller leta efter skivan att köpa. När du lagt det på önskelistan kan du sätta ditt betyg direkt, eller hoppa över.',
      'Vill du inte ha ett tips trycker du Inte intresserad. Har du redan skivan men inte lagt in den, trycker du Har den redan. I båda fallen försvinner tipset för alltid och ett nytt kommer i stället. Skivan läggs inte in i samlingen, den fotar du själv.',
      'Skivor du redan har och artister du gett Dålig visas aldrig som tips.',
      'Hitta liknande: överst i Tips kan du skriva en artist eller ett album, till exempel Pet Shop Boys eller Introspective, och trycka Sök. Då får du det bästa albumet från tolv artister som liknar den. Felstavning går bra. Tryck på ett förslag för samma knappar som för tipsen. Tryck Rensa, visa mina tips för att komma tillbaka.',
      'Önskelistan är sorterad efter ditt betyg, bäst först. Du kan sortera Äger på samma sätt: tryck på rutan under sökrutan, där det står Sortera, och välj Sortera: Mitt betyg. Appen kommer ihåg vad du valt. På önskelistan står betyget alltid på omslagen. I Äger ser du betyget när du öppnar skivan. Delar du listan via SMS kommer skivorna i samma ordning.',
    ],
  },
  {
    title: 'Filtrera samlingen och önskelistan',
    paragraphs: [
      'Tryck Filtrera i Äger eller Önskelista. Du kan välja Artist, Betyg, Skick, Genre och Pressningsland. Siffran visar hur många skivor som passar.',
      'Valda filter syns som gröna knappar ovanför skivorna. Tryck på en för att ta bort den.',
      'Genre hämtas automatiskt för dina skivor, en i taget medan appen är öppen. Du kan ändra genren under Om skivan på skivans sida. Pressningsland fyller du i där också.',
    ],
  },
  {
    title: 'Skivans sida',
    paragraphs: [
      'Tryck på ett omslag för att öppna skivan. Överst finns omslaget, Mitt betyg och Lyssna på Spotify. Stäng följer med när du scrollar.',
      'Om skivan, Om albumet och Värde & pris är hopfällda från början. Tryck på rubriken eller på plus för att fälla ut dem, och på minus för att fälla ihop.',
      'Om albumet visar text från Wikipedia: inledningen och, när de finns, avsnitten om hur albumet spelades in och hur det togs emot. Svensk text visas när den finns, annars engelsk. Källan står längst ner med en länk. Finns ingen artikel står det det.',
    ],
  },
  {
    title: 'Sök efter skivor',
    paragraphs: [
      'Skriv en artist, ett album eller båda. Appen klarar felstavningar, till exempel Kizz blir KISS.',
      'Söker du på en artist visas artistens bästa album först. Kritikernas betyg visas med en stjärna när det finns.',
      'Tryck på ett album för att se pris och var du kan köpa det. Där finns också Jag äger den och Lägg till i önskelistan.',
      'Tryck ▶ för att öppna albumet i Spotify.',
      'Vill du börja om trycker du den gröna knappen Rensa sökning högst upp till höger. Den följer med när du scrollar.',
    ],
  },
  {
    title: 'Lyssna i Spotify',
    paragraphs: [
      'I samlingen kan du spela en skiva direkt på skivans sida.',
      'I Sök och Tips öppnar ▶ albumet i Spotify-appen. Första gången för ett album letar appen upp det, det kan ta några sekunder.',
      'Appen letar alltid efter exakt rätt album. Hittar den inte albumet öppnas en sökning i Spotify i stället, och då väljer du albumet där.',
    ],
  },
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
    title: 'Att tänka på när du köper en skiva',
    paragraphs: [
      'Två saker avgör hur en skiva låter: vilken pressning det är och vilket skick den är i. Här är vad du kan kontrollera i butiken eller på loppis. Det finns inga regler som alltid stämmer, men tumreglerna nedan gäller ofta.',
      '## Original eller nyutgåva',
      'Förstapressningen är den första upplagan, från året albumet kom. Den är oftast mest eftertraktad och ofta gjord direkt från de ursprungliga masterbanden.',
      'Tidiga pressningar låter ofta bättre än senare från samma land, eftersom pressformarna slits ju fler skivor som pressas.',
      'Nyutgåvor kan vara mycket bra, särskilt dyrare utgåvor från de ursprungliga banden. Billiga nyutgåvor och lågprisserier kan däremot vara gjorda från sämre kopior av banden eller från digitala filer.',
      'Piratkopior och inofficiella utgåvor låter ofta sämre och har lågt värde. Varningstecken är suddigt tryck på omslag och etikett och ett okänt skivbolag.',
      '## Så känner du igen pressningen',
      'Titta på katalognumret, skivbolaget och landet på etiketten och omslagets baksida.',
      'Läs matrisnumret i den blanka ringen närmast etiketten, se guiden Deadwax och matrisnummer. Låga siffror i slutet, till exempel -1 eller A1, betyder ofta en tidig pressning.',
      'Jämför med Discogs. På sidan för varje utgåva står matrisnumren under Barcode and Other Identifiers. Stämmer allt är det rätt utgåva. Du kan också söka upp skivan i appens Sök och se pris och utgåvor.',
      '## Länder',
      'Pressningar från artistens hemland är oftast mest eftertraktade, till exempel brittiska pressningar av brittiska band och amerikanska av amerikanska artister.',
      'Japanska pressningar är kända för tyst vinyl och noggrann kontroll. De har ofta ett band, obi, runt omslaget. Med obi kvar är de värda mer.',
      'Tyska pressningar brukar hålla jämn och god kvalitet.',
      'Amerikanska pressningar varierar mycket. Under 1970-talet pressades en del tunna skivor av återvunnen vinyl, som kan låta brusigare.',
      'Svenska pressningar av utländska artister är oftast gjorda från kopior av banden eller med pressformar från utlandet. De räknas inte som originalet, men kan vara fina och prisvärda. Svenska artisters svenska förstapressningar är originalen.',
      '"Made in EEC" betyder bara att skivan pressades någonstans i Europa, se guiden om det.',
      '## Granska skivan',
      'Ta ut skivan och håll den snett under en stark lampa eller telefonens ficklampa. Vrid den långsamt så ljuset faller över hela ytan.',
      'Ytliga märken är fina, ljusa streck som bara syns i ljuset. De hörs oftast inte.',
      'Repor är djupare. Dra försiktigt en nagel tvärs över. Fastnar nageln hörs repan nästan alltid som ett klick eller hack.',
      'Slitna spår ser gråvita och matta ut i stället för blanka, oftast på de starka partierna och nära etiketten. Det ger sprakigt och grumligt ljud, särskilt på s-ljud, och går inte att tvätta bort.',
      'Smuts och damm går ofta att tvätta bort, men fett och mögel är svårare. Lukta på skivan: mögellukt är ett varningstecken.',
      'Kolla att skivan är plan. Håll den i ögonhöjd och titta längs kanten, eller lägg den på ett bord. En buktig skiva kan få nålen att hoppa. En skiva som är skålformad från mitten och ut kallas disk.',
      'Kolla mitthålet. Många små streck runt hålet betyder att skivan spelats mycket. Ett hål som inte sitter i mitten ger svajigt ljud.',
      'Kolla att det är rätt skiva i omslaget, och att sida A och B är samma album.',
      '## Omslag och innerpåse',
      'Titta efter vattenskador, söndriga sömmar i kanterna, skrivna namn, klistermärken och nötta ringar efter skivan.',
      'Kolla innerpåsen. En papperspåse kan ha repat skivan. Originalets tryckta innerpåse, texthäfte eller affisch höjer värdet om de finns kvar.',
      '## Skickskalan',
      'Butiker och Discogs anger skick med en skala, skivan och omslaget var för sig:',
      'M (Mint): ny och oöppnad.',
      'NM eller M- (Near Mint): nästan som ny, inga synliga märken.',
      'VG+ (Very Good Plus): några lätta märken, spelar nästan helt utan störningar. Det vanligaste bra skicket på begagnat.',
      'VG (Very Good): tydliga märken, hörbart knaster i tysta partier men spelbar.',
      'G och G+ (Good): mycket knaster och brus. Köp bara om skivan är sällsynt.',
      'F och P (Fair och Poor): hoppar eller är sprucken. Undvik.',
      'Olika säljare bedömer olika strängt, så titta alltid själv.',
      '## Lyssna innan du köper',
      'Fråga om du får spela skivan. Många skivbutiker har en spelare med hörlurar.',
      'Lyssna på de tysta partierna, början på en sida och sista spåret närmast etiketten. Där hörs knaster och slitage först.',
      'Lyssna extra på ställen där du såg märken.',
      '## Checklista',
      '✓ Rätt pressning: katalognummer, land och matrisnummer stämmer med Discogs.',
      '✓ Vinylen blank, inga repor som fastnar med nageln, inga gråa slitna spår.',
      '✓ Skivan plan, mitthålet i mitten.',
      '✓ Rätt skiva i omslaget, innerpåse och eventuellt häfte med.',
      '✓ Omslaget utan vattenskador och söndriga sömmar.',
      '✓ Provlyssnad på tysta partier och sista spåret.',
      '✓ Priset kollat i appens Sök eller på Discogs och Tradera.',
    ],
  },
  {
    title: 'Fotografera en skiva',
    video: 'fota-skiva',
    paragraphs: [
      'Tryck Fota skiva. Appen guidar dig ett foto i taget. Den börjar med streckkoden och ber bara om fler foton, som etiketten, matrisnumret eller omslaget, när den behöver dem. Du kan hoppa över ett foto.',
      'Med streckkoden letar appen upp skivan och fyller i uppgifterna. Kontrollera sedan katalognummer, skivbolag och land mot din skiva.',
      'Saknar skivan streckkod trycker du Skivan har ingen streckkod. Då fotar du etiketten i stället, eller skriver in uppgifterna själv.',
      'Under Skick kan du skriva en kommentar, till exempel lite knaster på sida A. Den syns som Anteckning på skivans sida och kan ändras där.',
      'Matrisnumret läser du lättast direkt på skivan i snett ljus, se guiden om deadwax.',
    ],
  },
  {
    title: 'Omslag',
    paragraphs: [
      'Appen hämtar alltid ett riktigt omslag när det går, även om du fotat skivan själv. Ditt eget foto används bara om inget omslag hittas.',
      'Saknas omslaget, öppna skivan och tryck den gröna knappen Hämta omslag. Appen säger om den hittade något.',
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
      'Samlingen sparas i telefonen. Med den automatiska säkerhetskopian finns den också sparad på ett säkert ställe på nätet, så att du inte förlorar den om telefonen går sönder eller byts.',
      '## Kom igång, en gång',
      'Tryck på din bild uppe till vänster för att öppna Min profil. Under Automatisk säkerhetskopia skriver du din e-post och ditt lösenord och trycker Logga in. Den första kopian görs direkt.',
      'Har du glömt lösenordet: skriv din e-post och tryck Glömt lösenordet? under Logga in. Du får ett mejl. Tryck på länken i mejlet, välj ett nytt lösenord och tryck Spara nytt lösenord. Öppna sedan appen från hemskärmen och logga in med det nya lösenordet.',
      '## Så fungerar den',
      'När du öppnar appen och det har gått ett dygn sedan förra kopian, görs en ny kopia av sig själv. Den nya kopian ersätter den förra, så det finns alltid bara en, den senaste.',
      'Under Min profil står när den senaste kopian gjordes och hur många skivor den har. Vill du göra en kopia direkt, till exempel efter att du lagt in många skivor, tryck Säkerhetskopiera nu.',
      'Har kopian klart fler skivor än telefonen, till exempel på en ny tom telefon, skrivs den inte över av sig själv. Då står det i Min profil och du väljer själv.',
      'Din Discogs-nyckel sparas aldrig i kopian. Bara du kan läsa din kopia.',
      '## Återställ',
      'På en ny telefon: öppna appen, gå till Min profil och logga in. Tryck Återställ från säkerhetskopian och sedan Ersätt. Samlingen i telefonen byts då mot kopian.',
      '## Säkerhetskopia som fil',
      'Vill du ha en extra kopia kan du också trycka Spara som fil och spara filen i Filer eller iCloud Drive. Den läser du in med Återställ från fil.',
    ],
  },
  {
    title: 'Dela samlingen och önskelistan',
    paragraphs: [
      'Både under Äger och under Önskelista finns knappen Dela. Den öppnar telefonens delningsmeny, så att du kan skicka listan som SMS, mejl eller på annat sätt. Du skickar en länk till en enkel sida med omslag, album och artist för hela listan, i samma ordning som du sorterat. Det står i meddelandet hur listan är sorterad. Värden och anteckningar skickas aldrig.',
      'Den som får länken kan trycka på ett omslag för att leta upp albumet i Spotify.',
      'En kompis kan öppna samma webbadress och få en helt egen, tom samling. Era samlingar är helt oberoende av varandra.',
    ],
  },
  {
    title: 'Vad appen sparar',
    paragraphs: [
      'Allt du skriver in sparas i telefonen: ditt namn, din bild, dina skivor, skick, anteckningar, ditt betyg, värden och prishistorik, tips du tagit bort, och din Discogs-nyckel om du lagt in en. Är du inloggad på den automatiska säkerhetskopian sparas en kopia av samlingen, utan Discogs-nyckeln, på ett säkert ställe på nätet som bara du kommer åt.',
      'Appen hämtar uppgifter från MusicBrainz (sökning och streckkoder), Wikidata (kritikernas betyg och Spotify-album), Apple och Deezer (omslag och album), Spotify (spelaren), OpenStreetMap och skivkartan.se (butiker och karta), Discogs (priser, med din nyckel) och ECB (växelkurser). Inget säljs vidare och appen har ingen reklam.',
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
