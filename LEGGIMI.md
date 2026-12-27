# Budget

## 1. Provala sul computer
Apri la cartella in VS Code, installa l'estensione **Live Server** e premi **Go Live**.
(Aprire index.html con un doppio clic non funziona.)

## 2. Firebase (sincronizzazione)
1. Vai su https://console.firebase.google.com e crea un progetto (Analytics non serve). Resta sul piano gratuito Spark.
2. **Authentication** → Inizia → Metodo di accesso → **Google** → Abilita.
3. **Firestore Database** → Crea database → modalità produzione → una regione europea.
4. In **Regole** incolla il contenuto di `firestore.rules` e premi **Pubblica**.
5. **Impostazioni progetto** → Le tue app → icona web `</>` → registra l'app e copia `firebaseConfig`.
6. In `firebase-config.js` sostituisci `null` con quell'oggetto:

       export const firebaseConfig = { apiKey: "...", authDomain: "...", projectId: "...", appId: "..." };

## 3. Pubblicala con GitHub Pages
1. Crea un repository su GitHub e carica i file di questa cartella (da VS Code: Controllo del codice sorgente → Publish to GitHub).
2. Sul repository: **Settings → Pages → Deploy from a branch → main / (root)**.
3. In Firebase: **Authentication → Impostazioni → Domini autorizzati** → aggiungi `TUONOME.github.io`.

Il codice è pubblico, i tuoi dati no: li proteggono le regole del punto 2.4.
Non scrivere saldi o dati personali nei file.

## 4. Installala
- **S24 (Firefox):** apri l'indirizzo → menu ⋮ → Installa (o "Aggiungi a schermata Home").
- **Windows (Firefox 143+):** apri l'indirizzo e usa l'icona per le app web nella barra degli indirizzi.

## Primo avvio
Accedi con Google, poi inserisci i saldi di partenza.
Se il login non si apre nell'app installata, fallo dalla scheda di Firefox e controlla che i popup siano consentiti.
