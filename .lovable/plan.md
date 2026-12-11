# Evaluation v2: označavanje ciljeva i automatski završetak

## Cilj
Unaprediti samo režim **Evaluation v2 — hover/click**. Polja zadržavaju uobičajen izgled pre radnje i dobijaju zelenu potvrdu samo nakon ispunjenja odgovarajućeg kriterijuma. Uputstva za svih 13 scenarija biće jasnija i usklađena sa serverskim kriterijumima. Kada server potvrdi sve kriterijume, scenario se završava bez klika na „Završi scenario“.

Standardna evaluacija, njena uputstva, ocene i postojeći rezultati ostaju nepromenjeni.

## Provereno trenutno stanje
- `EvaluationProvider.tsx` već beleži interakcije nad `data-eval-target` elementima preko posebne serverske funkcije.
- Zadržavanje pokazivača i fokus trenutno se šalju pri napuštanju elementa, ako traju najmanje 800 ms.
- Funkcija `complete` sada završava pokušaj na zahtev korisnika i potom pokreće serversko ocenjivanje.
- `EvaluationUI.tsx` prikazuje korake i ručne kontrole završetka, pauze, pomoći i preskakanja.
- `evaluation_attempts` već ima status, ishod, vreme završetka, aktivno vreme i `auto_score_details`; administratorski prikaz i XLSX već čitaju detalje provere.

## Ponašanje za korisnika
1. Pre uspešne radnje nema dodatne evaluacione boje, okvira ni oznake na poljima. Korisnik prati jasna uputstva u panelu scenarija.
2. Zadržavanje pokazivača priznaje se nakon 800 ms, bez potrebe za pomeranjem pokazivača. Nema prethodnog vizuelnog označavanja cilja; fokus tastaturom i dodir ostaju podržani.
3. Potvrđeni cilj dobija zelenu oznaku i kvačicu. Boja neće biti jedini pokazatelj uspeha.
4. Za radnje koje menjaju podatke, poput prijave ili prihvatanja kredencijala, klik je samo interakcija: zelena potvrda konačnog koraka čeka stvarnu serversku promenu.
5. Panel prikazuje broj ispunjenih kriterijuma i preostale korake.
6. Kada svi kriterijumi budu potvrđeni, pokušaj se automatski završava, tajmer staje i prikazuje se kratka potvrda sa ponovo otvorenom listom scenarija. Sledeći scenario se ne pokreće automatski.
7. E11 ostaje izuzetak za prikaz: završetak se beleži pre odjave, ali lista se ne otvara preko ekrana za prijavu.
8. Pauza, pomoć, preskakanje i završetak cele evaluacije ostaju dostupni. Preskakanje nije neuspeh. Komentar nakon uspeha ostaje opcion i ne produžava izmereno vreme.

## Redosled implementacije
### 1. Serverska provera napretka i završetka
- Izdvojiti zajedničko računanje postojećih v2 kriterijuma u jednu serversku logiku koju koriste provera napretka i završno ocenjivanje; ne održavati dve različite liste pravila.
- Vratiti provereni spisak kriterijuma, ispunjene korake i preostale zahteve za konkretan pokušaj.
- Automatski upisati `completed` i `verified_success` samo kada su svi kriterijumi potvrđeni, uz vreme završetka i zaštitu od ponovljenog završavanja.
- Ne završavati preskočene, napuštene ili već završene pokušaje. Izričita pauza/pomoć ne pokreće završetak; dokaz sa javne stranice se može sačuvati tokom pauze zbog promene taba i proveriti pri povratku.
- Zadržati postojeću zaštitu da učesnik ne može sam upisati serverski uspeh. Svaka provera mora potvrditi korisnika, pristanak, uključenu dodelu i aktivnu v2 kampanju.

### 2. Vizuelno označavanje i trenutna potvrda interakcija
- Dodati zajedničku mapu ciljeva po scenariju koja povezuje postojeće oznake elemenata sa serverskim kriterijumima.
- Zelenu oznaku i kvačicu primeniti samo na relevantne elemente nakon serverske potvrde; pre potvrde nema dodatnog označavanja. Ne menjati njihovu funkciju, raspored ili pristupačnost.
- Slati potvrdu zadržavanja odmah po dostizanju 800 ms, bez potrebe da korisnik pomeri pokazivač. Otkazati čekanje pri izlasku, promeni stranice, pauzi i pomoći; sprečiti duplikate.
- Posle uspešno sačuvane interakcije osvežiti serverski napredak. Klijentski timer ili klik sami ne određuju uspeh.

### 3. Sinhronizacija sa stvarnim radnjama i drugim tabovima
- Osvežavati napredak nakon završetka stvarnih radnji, ne samo nakon klika koji ih pokreće, kako se ne bi propustio kasnije sačuvan dokaz.
- Za E8/E9 proveriti stanje pri povratku na početni tab nakon posete javnom linku/provere. Ne otkrivati evaluacione oznake svim javnim posetiocima niti vraćati privatne podatke preko javnih funkcija.
- Koristiti događaje i postojeće osvežavanje pri povratku na tab, bez novog stalnog pozadinskog proveravanja.
- Sačuvati napredak posle osvežavanja stranice i sprečiti da završetak starog pokušaja promeni novi aktivni scenario.

### 4. Panel, uputstva, prevodi i izvoz
- Unaprediti uputstva svih interaction-v2 scenarija na srpskom i engleskom prema predlogu ispod; navesti početnu stranicu, konkretne kontrole, potrebne uslove i očekivanu potvrdu. Ne menjati uputstva standardne evaluacije.
- Dodati pregled serverski potvrđenih kriterijuma, potvrdu automatskog završetka i opcioni komentar na srpskom i engleskom.
- Zadržati ručni izlaz iz nepotpunog zadatka bez lažnog uspeha; uspešan v2 scenario ne zahteva ručno završavanje.
- Administratorski prikaz i XLSX nastavljaju da koriste iste sačuvane ishode i vreme. Nema posebnog klijentskog rezultata koji bi mogao odstupati od izvoza.

### 5. Provera
- Proveriti da pre uspeha nema dodatne boje, a nakon serverske potvrde postoji zelena oznaka i tekstualna potvrda.
- Testirati da kratko zadržavanje ne važi, da 800 ms važi bez pomeranja pokazivača, da tastatura/dodir rade i da se potvrda ne duplira.
- Testirati da klik bez stvarne prijave/prihvatanja ne završava scenario; svi potvrđeni kriterijumi završavaju tačno jednom.
- Proveriti pauzu, pomoć, preskakanje, osvežavanje, promenu taba i odjavu; standardna evaluacija ne dobija ni oznake ni automatski završetak.
- U pregledniku proveriti E1 označavanje i automatski završetak, E3 čekanje na stvarnu prijavu i E8/E9 povratak iz javnog taba sa pripremljenim test podacima.
- Uporediti status, aktivno vreme i kriterijume u panelu, administratorskom prikazu i XLSX.

## Predlog poboljšanih uputstava po scenariju
Za svaki scenario prikazati kratku situaciju, numerisane korake i uslov automatskog završetka. „Zadržite pokazivač“ uvek znači najmanje 800 ms; dodati opštu napomenu o tastaturi i dodiru. Nazive dugmadi uskladiti sa stvarnim prevodima tokom implementacije.

| Scenario | Koraci i očekivana potvrda |
|---|---|
| E1 — Snalaženje na početnoj stranici | Otvorite početnu stranicu. Zadržite pokazivač nad „Aktivni kredencijali“. U levom meniju kliknite „Moji kredencijali“, zatim „Prijave“, pa „Javni profil“. Sva četiri kriterijuma moraju biti potvrđena. |
| E2 — Pregled šablona | Otvorite stranicu za prijavu za kredencijal. Na dostupnom šablonu otvorite detalje. Zadržite pokazivač nad poljima izdavaoca i preduslova. Ako nema dostupnog šablona, preskočite scenario i obavestite nastavnika. |
| E3 — Podnošenje prijave | Na stranici za prijavu izaberite dostupan testni šablon, kliknite nastavak, pregledajte izbor i podnesite prijavu. Sačekajte da se prijava sačuva. Klik bez sačuvane prijave za odgovarajući šablon ne završava scenario. |
| E4 — Praćenje prijave | Otvorite „Prijave“ i izaberite jednu prijavu. Zadržite pokazivač nad njenim statusom, pa nad vremenskom linijom. Ako nemate prijavu, prethodno izvršite E3 ili preskočite ovaj zadatak. |
| E5 — Pregled kredencijala | Otvorite „Moji kredencijali“, kliknite „Detalji“ na kredencijalu i zadržite pokazivač nad izdavaocem i statusom. Ako nemate kredencijal, preskočite zadatak ili zatražite pripremljen testni primer. |
| E6A — Prihvatanje ponude | U „Mojim kredencijalima“ otvorite ponude na čekanju, pronađite testnu ponudu i kliknite „Prihvati“. Sačekajte serversku potvrdu prihvatanja; sam klik nije dovoljan. |
| E6B — Odbijanje ponude | Pronađite drugu testnu ponudu, različitu od prihvaćene u E6A. Kliknite „Odbij“, unesite razlog i potvrdite. Sačekajte da se odbijanje i razlog sačuvaju. Ako nemate drugu ponudu, preskočite scenario. |
| E7A — Vidljivost ocene | Otvorite detalje javno dostupnog testnog kredencijala sa uključenom vidljivošću ocene. Isključite prikaz ocene, otvorite javni prikaz, vratite se i ponovo uključite prikaz ocene na istom kredencijalu. Sačekajte čuvanje svake promene. |
| E7B — Vidljivost kredencijala | Na javnom testnom kredencijalu isključite javnu vidljivost, otvorite njegov javni link, vratite se i ponovo uključite javnu vidljivost istog kredencijala. Sačekajte čuvanje promena. Privremen nedostupan javni prikaz deo je zadatka. |
| E8 — Deljenje i javna provera | Na detaljima javnog testnog kredencijala otvorite deljenje i kopirajte link. Otvorite kopirani link u novom tabu — potrebna je najmanje jedna poseta. Pokrenite blockchain proveru i sačekajte njen odgovor, pa se vratite na tab evaluacije. Uspeh zadatka znači izvršenu proveru, ne nužno pozitivan blockchain rezultat. |
| E9 — Deljenje profila | Otvorite svoj profil, pokrenite deljenje i kopirajte link. Otvorite ga u novom tabu — potrebna je najmanje jedna poseta. Zadržite pokazivač nad brojem javnih kredencijala, zatim se vratite na tab evaluacije. |
| E10 — Obaveštenja i jezik | Otvorite obaveštenja i kliknite jedno nepročitano obaveštenje. Otvorite podešavanja i birač jezika, promenite jezik i sačekajte čuvanje. Vratite prvobitni jezik i sačekajte čuvanje. Ako nema nepročitanih obaveštenja, zadatak nije spreman za potpunu proveru; preskočite ga. |
| E11 — Odjava | Kliknite svoje ime u gornjem desnom uglu. Zadržite pokazivač nad opcijom odjave, zatim kliknite odjavu. Završetak se beleži pre završetka sesije; očekivani ekran nakon toga je prijava, ne lista scenarija. |

Uputstva ne stvaraju testne prijave, ponude ili kredencijale automatski. Nedostatak testnog sadržaja nije neuspeh korisnika. Zadržati postojeća pravila alternativnih grana i mogućnost preskakanja.

## Tehnički obuhvat
- `src/lib/evaluation/EvaluationProvider.tsx`: napredak, čekanje interakcija i bezbedno otvaranje liste posle automatskog završetka.
- `src/components/evaluation/EvaluationUI.tsx`: prikaz koraka, oznaka uspeha i opcioni komentar.
- Novi mali zajednički modul u `src/lib/evaluation` za mapu ciljeva i vizuelna stanja; `src/styles.css` za ograničene stilove evaluacije.
- Postojeći elementi sa `data-eval-target` i javne stranice menjaju se samo gde je potrebno za povezivanje napretka; nema redizajna osnovnih stranica.
- Funkcije `eval_finalize_attempt_v2` i povezane v2 funkcije menjaju se migracijom u Lovable Cloud; koristiti postojeće evaluacione tabele i kolone. Nisu potrebne nove osnovne poslovne tabele.
- Dodati regresione testove uz postojeće evaluacione testove.

## Istraživačko ograničenje
Ciljevi se ne otkrivaju unapred bojom, ali konkretna uputstva i potvrde i dalje utiču na ponašanje učesnika. Zadržavanje pokazivača potvrđuje interakciju, ne dokazuje razumevanje pročitanog sadržaja.
