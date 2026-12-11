# Evaluation v2: označavanje ciljeva i automatski završetak

## Cilj
Unaprediti samo režim **Evaluation v2 — hover/click**. Polja potrebna za aktivni scenario biće označena pre radnje i dobiće zelenu potvrdu nakon ispunjenja odgovarajućeg kriterijuma. Kada server potvrdi sve kriterijume, scenario se završava bez klika na „Završi scenario“.

Standardna evaluacija, njena uputstva, ocene i postojeći rezultati ostaju nepromenjeni.

## Provereno trenutno stanje
- `EvaluationProvider.tsx` već beleži interakcije nad `data-eval-target` elementima preko posebne serverske funkcije.
- Zadržavanje pokazivača i fokus trenutno se šalju pri napuštanju elementa, ako traju najmanje 800 ms.
- Funkcija `complete` sada završava pokušaj na zahtev korisnika i potom pokreće serversko ocenjivanje.
- `EvaluationUI.tsx` prikazuje korake i ručne kontrole završetka, pauze, pomoći i preskakanja.
- `evaluation_attempts` već ima status, ishod, vreme završetka, aktivno vreme i `auto_score_details`; administratorski prikaz i XLSX već čitaju detalje provere.

## Ponašanje za korisnika
1. Nakon pokretanja scenarija, samo njegovi traženi elementi na trenutnoj stranici dobijaju diskretnu oznaku bojom i objašnjenje „Kliknite“ ili „Zadržite pokazivač“.
2. Dok se pokazivač zadržava, prikazuje se napredak do 800 ms. Isto važi za fokus tastaturom; dodir ostaje podržan.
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
- Obeležavati samo relevantne elemente, bez promene njihove funkcije, rasporeda ili pristupačnosti.
- Slati potvrdu zadržavanja odmah po dostizanju 800 ms, bez potrebe da korisnik pomeri pokazivač. Otkazati čekanje pri izlasku, promeni stranice, pauzi i pomoći; sprečiti duplikate.
- Posle uspešno sačuvane interakcije osvežiti serverski napredak. Klijentski timer ili klik sami ne određuju uspeh.

### 3. Sinhronizacija sa stvarnim radnjama i drugim tabovima
- Osvežavati napredak nakon završetka stvarnih radnji, ne samo nakon klika koji ih pokreće, kako se ne bi propustio kasnije sačuvan dokaz.
- Za E8/E9 proveriti stanje pri povratku na početni tab nakon posete javnom linku/provere. Ne otkrivati evaluacione oznake svim javnim posetiocima niti vraćati privatne podatke preko javnih funkcija.
- Koristiti događaje i postojeće osvežavanje pri povratku na tab, bez novog stalnog pozadinskog proveravanja.
- Sačuvati napredak posle osvežavanja stranice i sprečiti da završetak starog pokušaja promeni novi aktivni scenario.

### 4. Panel, prevodi i izvoz
- Dodati pregled serverski potvrđenih kriterijuma, potvrdu automatskog završetka i opcioni komentar na srpskom i engleskom.
- Zadržati ručni izlaz iz nepotpunog zadatka bez lažnog uspeha; uspešan v2 scenario ne zahteva ručno završavanje.
- Administratorski prikaz i XLSX nastavljaju da koriste iste sačuvane ishode i vreme. Nema posebnog klijentskog rezultata koji bi mogao odstupati od izvoza.

### 5. Provera
- Testirati da kratko zadržavanje ne važi, da 800 ms važi bez pomeranja pokazivača, da tastatura/dodir rade i da se potvrda ne duplira.
- Testirati da klik bez stvarne prijave/prihvatanja ne završava scenario; svi potvrđeni kriterijumi završavaju tačno jednom.
- Proveriti pauzu, pomoć, preskakanje, osvežavanje, promenu taba i odjavu; standardna evaluacija ne dobija ni oznake ni automatski završetak.
- U pregledniku proveriti E1 označavanje i automatski završetak, E3 čekanje na stvarnu prijavu i E8/E9 povratak iz javnog taba sa pripremljenim test podacima.
- Uporediti status, aktivno vreme i kriterijume u panelu, administratorskom prikazu i XLSX.

## Tehnički obuhvat
- `src/lib/evaluation/EvaluationProvider.tsx`: napredak, čekanje interakcija i bezbedno otvaranje liste posle automatskog završetka.
- `src/components/evaluation/EvaluationUI.tsx`: prikaz koraka, oznaka uspeha i opcioni komentar.
- Novi mali zajednički modul u `src/lib/evaluation` za mapu ciljeva i vizuelna stanja; `src/styles.css` za ograničene stilove evaluacije.
- Postojeći elementi sa `data-eval-target` i javne stranice menjaju se samo gde je potrebno za povezivanje napretka; nema redizajna osnovnih stranica.
- Funkcije `eval_finalize_attempt_v2` i povezane v2 funkcije menjaju se migracijom u Lovable Cloud; koristiti postojeće evaluacione tabele i kolone. Nisu potrebne nove osnovne poslovne tabele.
- Dodati regresione testove uz postojeće evaluacione testove.

## Istraživačko ograničenje
Unapred označeni ciljevi usmeravaju učesnika. Ovaj režim predstavlja vođeno izvršavanje zadataka; njegovo vreme i uspešnost ne treba tumačiti kao meru samostalnog pronalaženja funkcija. Zadržavanje pokazivača potvrđuje interakciju, ne dokazuje razumevanje pročitanog sadržaja.
