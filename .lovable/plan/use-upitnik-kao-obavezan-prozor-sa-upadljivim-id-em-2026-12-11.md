# USE upitnik kao obavezan prozor sa upadljivim ID-em

## Šta se menja za učesnika

Kada učesnik potvrdi „Završi učešće“, umesto malog bloka na dnu liste scenarija otvara se prozor preko cele stranice:

```text
+--------------------------------------------------+
|  Još jedan korak: USE upitnik                (X)*|
|                                                  |
|  Vaš ID učesnika evaluacije                      |
|                                                  |
|            P-DE0BED2A                            |
|   (veoma krupno, podebljano, u istaknutom okviru)|
|                                                  |
|        [  Kopiraj ID  ]                          |
|        [  Otvori USE upitnik  ]                  |
|                                                  |
|  1. Kopirajte ID   ✓                             |
|  2. Otvorite upitnik   ✓                         |
+--------------------------------------------------+
* X se pojavljuje tek kada su oba koraka urađena
```

- Prozor se ne može zatvoriti klikom sa strane, tasterom Esc niti dugmetom X dok učesnik ne klikne i na „Kopiraj ID“ i na „Otvori USE upitnik“.
- Posle oba klika pojavljuje se X; do tada prozor prikazuje koji korak još nedostaje.
- ID je prikazan znatno krupnije, podebljano, u obojenom okviru sa razmakom između znakova, tako da se lako prepiše i ako kopiranje ne uspe.
- „Kopiraj ID“ je glavno, veliko dugme; posle klika prikazuje potvrdu „ID je kopiran“.
- Ako učesnik osveži stranicu ili se ponovo prijavi pre nego što završi oba koraka, prozor se ponovo otvara.
- Posle zatvaranja prozor se više ne pojavljuje; ID ostaje dostupan u Podešavanjima, kao i do sada.
- Stari mali blok sa ID-em i linkom uklanja se sa dna liste scenarija, da isti sadržaj ne stoji na dva mesta.
- Ako kampanja nema unet link ka USE upitniku, prozor se ne prikazuje i završetak radi kao do sada.
- Važi za oba režima evaluacije (standardni i v2); tekstovi na srpskom i engleskom.

## Šta se ne menja

- Način završetka učešća, merenje vremena, ishodi, izveštaji i izvoz.
- Prikaz ID-eva u Podešavanjima.

## Tehnički detalji

- `src/lib/evaluation/EvaluationProvider.tsx`: posle `finishParticipation` zadatak (`assignment`) se više ne učitava, jer `load()` čita samo `invited`/`accepted`. Zato se pre poziva `consent("finish")` čuvaju `participantId`, `questionnaireUrl` i `assignment.id` u zasebnom stanju `useGate` i u `localStorage` (`iskra:evalUseGate:<userId>`), sa zastavicama `copied` i `opened`. Stanje se vraća iz `localStorage` pri pokretanju, nezavisno od `assignment`, i briše pri zatvaranju. Kontekst izlaže `useGate`, `markUseGateCopied`, `markUseGateOpened`, `closeUseGate`.
- Proveriti da provider renderuje UI i kada je `assignment` null a `useGate` postoji (trenutno kontekst zavisi od `assignment`).
- `src/components/evaluation/EvaluationUI.tsx`: nova komponenta `EvaluationUseGateDialog` na postojećem `Dialog`-u; `onOpenChange`, `onEscapeKeyDown`, `onPointerDownOutside` i `onInteractOutside` blokirani dok nisu oba koraka gotova; ugrađeno X dugme sakriveno do tada. Uklanja se blok sa linija 144–152.
- `copied` se postavlja na klik dugmeta i kada upis u clipboard ne uspe (uz poruku da se ID prepiše ručno), da učesnik ne ostane zaključan.
- Komponenta se montira tamo gde i ostali evaluacioni UI (`AppSidebarLayout`).
- Prevodi: novi ključevi `finish.gate*` u `src/i18n/locales/{en,sr}/evaluation.json`.
- Bez izmena baze. Opcioni događaji `use_id_copied` / `use_questionnaire_opened` se ne dodaju, jer je učešće u tom trenutku već završeno i praćenje je zaustavljeno.

## Provera

- Test za čistu logiku prozora (X dozvoljen samo kada su `copied` i `opened` tačni; stanje preživljava ponovno učitavanje).
- U pregledniku kao nosilac: završetak učešća otvara prozor, Esc i klik sa strane ne zatvaraju, X se pojavljuje posle oba klika, osvežavanje pre toga vraća prozor.
