// Interaction-mode instructions only; standard scenario content remains untouched.
export const INTERACTION_INSTRUCTIONS: Record<string, { steps_sr: string[]; steps_en: string[] }> = {
  "E1": {
    "steps_sr": [
      "Na početnoj stranici zadržite pokazivač nad „Aktivni kredencijali“ najmanje 800 ms.",
      "U levom meniju kliknite „Moji kredencijali“, zatim „Prijave“, pa „Javni profil“.",
      "Scenario se završava kada server potvrdi pregled metrike i sva tri klika."
    ],
    "steps_en": [
      "On the dashboard, keep the pointer over Active credentials for at least 800 ms.",
      "In the left menu, click My Credentials, then Applications, then Public Profile.",
      "The scenario ends after the metric engagement and all three clicks are confirmed."
    ]
  },
  "E2": {
    "steps_sr": [
      "Otvorite „Prijavi se za kredencijal“ i na dostupnom šablonu kliknite dugme za više detalja.",
      "U detaljima zadržite pokazivač nad izdavaocem i preduslovima, po najmanje 800 ms.",
      "Ako nema dostupnog šablona, preskočite zadatak i obratite se nastavniku."
    ],
    "steps_en": [
      "Open Apply for Credential and use the details button on an available template.",
      "Inspect the issuer and prerequisites fields by keeping the pointer over each for at least 800 ms.",
      "If no template is available, skip this task and contact your instructor."
    ]
  },
  "E3": {
    "steps_sr": [
      "Otvorite „Prijavi se za kredencijal“ i izaberite dostupan testni šablon.",
      "Kliknite „Nastavi“, pregledajte izbor i kliknite dugme za podnošenje prijave.",
      "Sačekajte čuvanje prijave za isti šablon. Sam klik bez sačuvane prijave ne završava zadatak."
    ],
    "steps_en": [
      "Open Apply for Credential and choose an available test template.",
      "Click Continue, review the selection and submit the application.",
      "Wait for an application for that template to be saved. A click alone is not enough."
    ]
  },
  "E4": {
    "steps_sr": [
      "Otvorite „Prijave“ i kliknite jednu prijavu.",
      "Zadržite pokazivač nad statusom, zatim nad vremenskom linijom, po najmanje 800 ms.",
      "Ako nemate prijavu, prethodno izvršite E3 ili preskočite zadatak."
    ],
    "steps_en": [
      "Open Applications and select one application.",
      "Keep the pointer over its status and then its timeline for at least 800 ms each.",
      "If you have no application, complete E3 first or skip this task."
    ]
  },
  "E5": {
    "steps_sr": [
      "Otvorite „Moji kredencijali“ i kliknite „Detalji“ na kredencijalu.",
      "Zadržite pokazivač nad izdavaocem i statusom, po najmanje 800 ms.",
      "Ako nemate kredencijal, preskočite zadatak ili zatražite pripremljen testni primer."
    ],
    "steps_en": [
      "Open My Credentials and click Details on a credential.",
      "Keep the pointer over Issuer and Status for at least 800 ms each.",
      "If you have no credential, skip this task or ask for a prepared test example."
    ]
  },
  "E6A": {
    "steps_sr": [
      "U „Mojim kredencijalima“ otvorite ponude na čekanju.",
      "Pronađite testnu ponudu i kliknite „Prihvati“.",
      "Sačekajte serversku potvrdu prihvatanja; sam klik nije dovoljan. Ako nema ponude, preskočite zadatak."
    ],
    "steps_en": [
      "Open pending offers in My Credentials.",
      "Find a test offer and click Accept.",
      "Wait for saved acceptance; clicking alone is not enough. Skip if no offer is available."
    ]
  },
  "E6B": {
    "steps_sr": [
      "Pronađite drugu testnu ponudu, različitu od prihvaćene u E6A.",
      "Kliknite „Odbij“, unesite razlog i potvrdite odbijanje.",
      "Sačekajte da se odbijanje i razlog sačuvaju. Ako nema druge ponude, preskočite zadatak."
    ],
    "steps_en": [
      "Find a different test offer from the one accepted in E6A.",
      "Click Reject, enter a reason and confirm rejection.",
      "Wait for the rejection and reason to be saved. Skip if no different offer is available."
    ]
  },
  "E7A": {
    "steps_sr": [
      "Otvorite detalje javnog testnog kredencijala sa uključenim prikazom ocene.",
      "Isključite prikaz ocene, sačekajte čuvanje i otvorite javni prikaz.",
      "Vratite se i ponovo uključite prikaz ocene na istom kredencijalu. Sačekajte čuvanje."
    ],
    "steps_en": [
      "Open a public test credential with Grade visibility enabled.",
      "Disable Grade visibility, wait for saving and open its public view.",
      "Return and restore Grade visibility on the same credential. Wait for saving."
    ]
  },
  "E7B": {
    "steps_sr": [
      "Otvorite detalje javnog testnog kredencijala i isključite javnu vidljivost.",
      "Sačekajte čuvanje i otvorite javni link. Nedostupan prikaz je očekivan deo ovog zadatka.",
      "Vratite se, ponovo uključite javnu vidljivost istog kredencijala i sačekajte čuvanje."
    ],
    "steps_en": [
      "Open a public test credential and disable Public visibility.",
      "Wait for saving and open its public link. An unavailable view is expected in this task.",
      "Return, restore Public visibility on the same credential and wait for saving."
    ]
  },
  "E8": {
    "steps_sr": [
      "Na detaljima javnog testnog kredencijala otvorite „Podeli“ i kopirajte link.",
      "Otvorite kopirani link u novom tabu; potrebna je najmanje jedna poseta.",
      "Pokrenite blockchain proveru, sačekajte odgovor i vratite se na tab evaluacije. Potrebna je izvršena provera, ne nužno pozitivan blockchain rezultat."
    ],
    "steps_en": [
      "Open Share on a public test credential and copy its link.",
      "Visit the copied link in a new tab at least once.",
      "Run blockchain verification, wait for the response and return to the evaluation tab. The check must execute; a positive blockchain result is not required."
    ]
  },
  "E9": {
    "steps_sr": [
      "Otvorite „Javni profil“, pokrenite deljenje i kopirajte link.",
      "Otvorite link u novom tabu; potrebna je najmanje jedna poseta.",
      "Zadržite pokazivač nad brojem javnih kredencijala najmanje 800 ms i vratite se na tab evaluacije."
    ],
    "steps_en": [
      "Open Public Profile, open Share and copy the link.",
      "Visit the link in a new tab at least once.",
      "Keep the pointer over the public credential count for at least 800 ms and return to the evaluation tab."
    ]
  },
  "E10": {
    "steps_sr": [
      "Otvorite obaveštenja i kliknite jedno nepročitano obaveštenje. Ako ga nema, preskočite zadatak.",
      "Otvorite podešavanja i birač jezika. Promenite jezik i sačekajte čuvanje.",
      "Vratite prvobitni jezik i sačekajte čuvanje. Potrebni su pročitano obaveštenje i obe promene jezika."
    ],
    "steps_en": [
      "Open Notifications and click one unread notification. Skip if none is available.",
      "Open Settings and its language selector. Change the language and wait for saving.",
      "Restore the original language and wait for saving. Both language changes and the read notification are required."
    ]
  },
  "E11": {
    "steps_sr": [
      "Kliknite svoje ime u gornjem desnom uglu.",
      "Zadržite pokazivač nad opcijom odjave najmanje 800 ms, zatim kliknite odjavu.",
      "Završetak se beleži pre odjave. Nakon toga očekujte ekran za prijavu, ne listu scenarija."
    ],
    "steps_en": [
      "Click your name in the top-right corner.",
      "Keep the pointer over Sign out for at least 800 ms, then click it.",
      "Completion is recorded before sign-out. The next screen is login, not the scenario list."
    ]
  }
};
