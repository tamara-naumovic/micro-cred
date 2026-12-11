# Evaluation v2 — automatsko ocenjivanje kroz hover i klik

## Predlog modela

Postojeći način evaluacije ostaje potpuno očuvan i podrazumevan za sve postojeće kampanje. Novi **Evaluation v2** biće poseban režim koji administrator eksplicitno bira pri kreiranju kampanje; standardna kampanja i Evaluation v2 kampanja moći će da rade nezavisno, sa odvojenim scenarijima, pravilima i izveštajima.

Postojeći modul već beleži posete stranicama, pokušaje, pomoć i stvarne promene u bazi, ali nema semantičko praćenje hovera i klikova na pojedinačne kontrole. Evaluation v2 zadržava iste E1–E11 teme, uvodi sopstvenu verziju uputstava `v2` i automatska pravila, bez menjanja starih kampanji, pokušaja i rezultata.

U Evaluation v2 svaki zadatak se ocenjuje automatski prema tri vrste dokaza:
1. **Hover/fokus:** da li je učesnik zadržao pažnju na traženom polju najmanje 800 ms.
2. **Klik:** da li je aktivirao određenu kontrolu, npr. „Detalji“, „Nastavi“ ili „Podeli“.
3. **Serverski dokaz:** za radnje koje menjaju podatke, da li je promena zaista nastala u bazi tokom tog pokušaja.

Hover dokazuje da je element bio pod pokazivačem, a ne da je korisnik pročitao ili razumeo sadržaj. Zato se rezultat u Evaluation v2 tumači kao **automatski potvrđeno izvršenje zadatka**, ne kao provera znanja. Samo u ovom režimu dugme „Završi scenario“ neće pitati korisnika da sam prijavi uspeh; ono samo završava pokušaj i pokreće serversko bodovanje. U postojećem režimu ostaje sadašnje samoprijavljivanje i sadašnja pravila.

## Kako bi praćenje izgledalo

Na značajne elemente dodaju se stabilne oznake, nezavisne od jezika i CSS-a, npr. `data-eval-target="credential.issuer"`. Tokom aktivnog pokušaja jedan centralni evaluator beleži samo:

```json
{
  "target_key": "credential.issuer",
  "interaction": "hover",
  "duration_ms": 1260,
  "route_key": "credential_detail"
}
```

- Hover se šalje tek kada pokazivač napusti element i ako je zadržavanje najmanje 800 ms; ne beleže se koordinate ni svaki pomeraј miša.
- Pojedinačni hover se ograničava na najviše 30 sekundi da mirovanje pokazivača ne naduva vreme.
- Klik se beleži odmah; dvoklik i ponovljeni isti događaji se objedinjuju.
- Za tastaturu, fokus od najmanje 800 ms je ekvivalent hoveru. Na dodirnom ekranu prihvata se dodir cilja i posebno se beleži način unosa, bez zahteva za neprirodnim dugim pritiskom.
- Ne beleže se tekst iz polja, lozinke, razlozi odbijanja, sadržaj obaveštenja, koordinate, snimci ekrana ni podaci o posetiocu javnog linka.
- Praćenje radi samo za odabrane Earner naloge, nakon pristanka i samo dok je scenario `in_progress`.

## Predlog uputstava i automatskih kriterijuma

| Scenario | Korisničko uputstvo u novoj verziji | Uslov za `verified_success` |
|---|---|---|
| **E1 Početna strana** | „Na početnoj strani zadržite pokazivač nad karticom **Aktivni kredencijali**. Zatim u levom meniju kliknite **Moji kredencijali**, **Prijave** i **Javni profil**.“ | Hover na metriku + klikovi na sva tri imenovana navigaciona cilja. |
| **E2 Pregled mikrokredencijala** | „Otvorite **Nova prijava**, na jednoj dostupnoj kartici kliknite **Više**, pa zadržite pokazivač nad podacima **Izdavalac** i **Uslovi**.“ | Klik na detalje dostupnog šablona + obavezni hover/fokus na oba polja. Delimično: otvoren detalj bez oba polja. |
| **E3 Podnošenje prijave** | „Otvorite **Nova prijava**, izaberite dostupan šablon, kliknite **Nastavi**, pregledajte podatke i kliknite **Prijavi se**.“ | Klikovi na izbor/nastavak/slanje + nova prijava tog korisnika za izabrani šablon u bazi tokom pokušaja. |
| **E4 Status prijave** | „Otvorite **Prijave**, kliknite jednu svoju prijavu i zadržite pokazivač nad njenim **statusom** i **vremenskom linijom**.“ | Klik na postojeću sopstvenu prijavu + hover/fokus na status i vremensku liniju. |
| **E5 Pregled kredencijala** | „Otvorite **Moji kredencijali**, kliknite **Detalji** na jednom kredencijalu, pa zadržite pokazivač nad poljima **Izdavalac** i **Status**.“ | Otvoren detalj sopstvenog kredencijala + hover/fokus na oba tražena polja. |
| **E6A Prihvatanje ponude** | „Otvorite karticu **Na čekanju**, izaberite ponuđeni kredencijal i kliknite **Prihvati**.“ | Klik na ponudu/prihvatanje + serverski potvrđen prelazak ponude u prihvaćeno stanje tokom pokušaja. |
| **E6B Odbijanje ponude** | „Otvorite drugu ponudu, kliknite **Odbij**, unesite razlog i potvrdite.“ | Odbijena druga ponuda uz sačuvan neprazan razlog; server proverava da nije ista ponuda kao u E6A. Sadržaj razloga ne ulazi u interakcione događaje. |
| **E7A Vidljivost atributa** | „Otvorite detalje kredencijala, isključite prikaz **ocene**, otvorite javni prikaz, vratite se i ponovo uključite ocenu.“ | Na istom kredencijalu i istom atributu server registruje redosled `true → false → true`; klik na javni prikaz je dodatni dokaz koraka. |
| **E7B Vidljivost kredencijala** | „Isključite **Javnu vidljivost**, otvorite javni link, vratite se i ponovo uključite vidljivost.“ | Na istom kredencijalu server registruje redosled `public → private → public`. Samo isključivanje je `partial`. |
| **E8 Deljenje i provera** | „Otvorite kredencijal, kliknite **Podeli**, kopirajte link, otvorite ga u novom tabu i kliknite **Proveri na blockchainu**. Sačekajte rezultat i vratite se.“ | Kopiran link + najmanje jedna serverski zabeležena poseta linku + izvršena javna provera. Rezultat „valid“, „revoked“, „expired“ ili „superseded“ može biti uspešan zadatak; korisnik se ne kažnjava zbog stvarnog stanja kredencijala. |
| **E9 Javni profil** | „Otvorite **Javni profil**, kliknite **Podeli**, kopirajte i otvorite link. Na javnoj strani zadržite pokazivač nad podatkom o broju javno vidljivih kredencijala.“ | Kopiran link + serverski zabeležena poseta profilu + hover/fokus na javni brojač. |
| **E10 Obaveštenja i podešavanja** | „Otvorite **Obaveštenja** i kliknite jedno nepročitano obaveštenje. Otvorite **Podešavanja**, promenite jezik, sačekajte potvrdu, pa vratite početni jezik.“ | Server potvrđuje označavanje obaveštenja pročitanim i promenu jezika; vraćanje jezika ostavlja početnu korisničku preferencu netaknutom. |
| **E11 Odjava** | „Kliknite svoje ime u gornjem desnom uglu, zadržite pokazivač nad **Odjava**, a zatim kliknite **Odjava**.“ | Klik na korisnički meni i odjavu + server zabeleži odjavu pre uklanjanja sesije. |

Za sve scenarije važi: preskočen i nezapočet zadatak nije neuspeh; nedostatak testne prijave, ponude ili obaveštenja označava se kao nedostajući preduslov. `partial` znači da je zabeležen deo obaveznih koraka, a `failed` samo eksplicitna relevantna greška pri izvršenju, ne bilo koji dodatni ili „pogrešan“ klik.

## Ocena i metrike

Server pri završetku čuva verziju pravila i ček-listu ispunjenih/nedostajućih uslova, npr. `E5:details+issuer+status`, da administrator može da objasni svaku ocenu. Klijent ne može direktnim upisom događaja da sebi dodeli uspeh.

Pored ishoda, dashboard i XLSX dobijaju zajedničke metrike:
- broj i ukupno trajanje kvalifikovanih hovera po cilju;
- vreme do prvog klika i do završetka zadatka;
- broj klikova, ponovnih pokušaja i relevantnih serverskih grešaka;
- procenat automatski ocenjenih, potvrđenih, delimičnih i neprocenjenih pokušaja;
- postojeće aktivno vreme, pomoć i pomoć nastavnika ostaju nepromenjeni.

Dodatni klikovi i duži hoveri su pokazatelji snalaženja, ne automatski razlog za neuspeh.

## Redosled implementacije

1. **Izbor režima kampanje:** pri kreiranju administrator bira „Standardna evaluacija“ ili „Evaluation v2 — hover/click“. Standardna ostaje podrazumevana; izbor režima se ne menja nakon prvog pokušaja. Lista kampanja jasno prikazuje režim.
2. **Semantički događaji:** centralni hover/click/focus evaluator u `EvaluationProvider`, oznake na postojećim Earner kontrolama, ograničavanje i deduplikacija događaja. Listeneri i dodatni događaji aktiviraju se isključivo za Evaluation v2.
3. **Bezbedno upisivanje:** RPC za interakcije koji proverava pristanak, aktivan Evaluation v2 pokušaj, dozvoljeni cilj, rutu i vlasništvo nad entitetom. Automatsko bodovanje prihvata samo RPC/server događaje; običan klijentski insert ne može da ih falsifikuje.
4. **Nova pravila:** serversko bodovanje svih 13 v2 scenarija, čuvanje detalja ocene i provera identiteta entiteta i redosleda promena za E3, E6A/B i E7A/B. Postojeći finalizer za stare kampanje ostaje na starim pravilima.
5. **Nova uputstva:** svih 13 tekstova na engleskom i srpskom u zasebnom skupu `v2`; stari scenariji i kampanje ostaju neizmenjeni. Samoprijava uspeha uklanja se samo u Evaluation v2.
6. **Izveštaji:** postojeći prikaz i XLSX ostaju za standardne kampanje; Evaluation v2 dobija dodatne interakcione kolone i detalje automatike, sa istim formulama na dashboardu i u izvozu.
7. **Provera:** test za svaki v2 scenario i pravila hover/focus/touch, privatnosti, preskakanja, preduslova i zaštite od klijentskog falsifikovanja; regresioni testovi dokazuju da standardna evaluacija radi nepromenjeno. Zatim ručni prolaz oba režima sa najmanje dva Earner test naloga.

## Tehnički detalji

- `evaluation_campaigns`: dodaje se `evaluation_mode` sa podrazumevanom vrednošću `standard`; svi postojeći redovi ostaju standardni. Evaluation v2 koristi zasebne scenario ID-jeve u verziji `v2`, pa se rezultati ne mešaju.
- `evaluation_events`: proširena dozvoljena metadata polja (`target_key`, `interaction`, `duration_ms`, `route_key`, `input_modality`); izvoz i dalje koristi strogi allowlist.
- `evaluation_attempts`: dodati strukturisane detalje automatske ocene i verziju pravila; postojeća zaštita ishoda ostaje.
- `EvaluationProvider.tsx`: učitava režim kampanje; postojeći tok ostaje nepromenjen za `standard`, a v2 posebno uključuje praćenje i automatsko završavanje. Odgovarajuće Earner rute, `ShareDialog`, javna provera i `NotificationsList` dobijaju samo oznake i prijavu događaja, bez izmene poslovnih operacija.
- Zaseban v2 serverski finalizer i postojeći fail-safe okidači: nova deterministička pravila važe samo za v2 scenario ID-jeve; greška evaluacije nikada ne sme blokirati prijavu, deljenje, prihvatanje kredencijala, odjavu ili blockchain tok.
- `admin.evaluation.tsx`, `workbook.ts`, `logic.test.ts` i `workbook.test.ts`: izbor i prikaz režima, v2 agregacije i regresione provere standardnog režima.
