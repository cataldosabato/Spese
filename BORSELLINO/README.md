# Borsellino — PWA Locale per la Gestione delle Finanze Personali

Una Progressive Web App leggera, senza dipendenze esterne e **100% locale**: tutti i dati vengono salvati esclusivamente sul tuo dispositivo (`localStorage`) e non vengono mai inviati ad alcun server.

## Funzionalità incluse
- **Entrate, Spese Giornaliere e Giroconti** con inserimento rapido ottimizzato per smartphone (`+5/+10/+20/+50 €`, tastierino numerico, categorie personalizzabili).
- **Più conti / portafogli** (es. Carta/Banca, Contanti, Risparmi, o conti personalizzati) con saldo automatico.
- **Recap Mensile e Annuale** con grafici nativi offline (ciambella per categoria, andamento entrate/uscite a barre, spese giorno per giorno, media giornaliera, proiezione di fine mese, tasso di risparmio, confronto col periodo precedente).
- **Budget mensili** (globale + per categoria) con calcolo automatico di quanto puoi spendere al giorno da qui a fine mese.
- **Movimenti Ricorrenti / Abbonamenti** (stipendio, affitto, palestra, streaming) con promemoria e registrazione in 1 tap.
- **Obiettivi di Risparmio (Salvadanai)** con avanzamento visivo.
- **Privacy & Sicurezza**: modalità privacy (occhietto per oscurare gli importi) + blocco locale opzionale con **PIN a 4 cifre**.
- **Backup & Ripristino JSON + Esportazione CSV** (apribile in Excel/Numbers) per non perdere mai i dati se cambi telefono o svuoti la cache del browser.
- **Tema Chiaro / Scuro / Automatico** e funzionamento completo **offline**.

---

## Pubblicare la PWA con repository GitHub PRIVATO (gratuito)

> **Nota sulla privacy**: anche se pubblicassi su un repository pubblico, i tuoi dati finanziari **non** finiscono mai su GitHub perché restano solo nella memoria del telefono. Se però preferisci tenere privato anche il codice sorgente, segui uno di questi metodi gratuiti:

### Opzione consigliata: GitHub (Privato) + Cloudflare Pages / Vercel / Netlify
1. Crea un repository **Privato** su GitHub e fai `git push` di questa cartella.
2. Vai su **[Cloudflare Pages](https://pages.cloudflare.com/)**, **[Vercel](https://vercel.com/)** o **[Netlify](https://www.netlify.com/)** (tutti hanno un piano gratuito).
3. Collega il tuo account GitHub e seleziona il repository privato `BORSELLINO`.
4. Non serve alcun comando di build (lascia *Build command* vuoto e *Output directory* su `.` o root).
5. Otterrai subito un link HTTPS (es. `https://tuo-borsellino.pages.dev`) pronto per l'installazione sul telefono.

### Alternativa: GitHub Pages (gratuito solo con repo Pubblico)
Se usi il piano gratuito di GitHub, GitHub Pages richiede un repository **pubblico** (con GitHub Pro è supportato anche da repo privato). Vai in **Settings → Pages → Deploy from a branch → `main` / `/ (root)`**. Tutti i percorsi dell'app sono relativi (`./`), quindi funziona subito anche su `https://tuoutente.github.io/BORSELLINO/`.

---

## Installare sul telefono
- **iPhone (Safari)**: apri il link HTTPS → tocca **Condividi** → **Aggiungi alla schermata Home**.
- **Android (Chrome)**: apri il link HTTPS → menu **⋮** → **Installa app**.
