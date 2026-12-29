# Lughah

An Android app for learning a language by reading it. Arabic first: from basic words to reading tafsir and classical books without vowel marks, then speaking.

## Set up once, on the computer

### 1. Signing key and first release

```bash
git clone <this repository> && cd language-learner
./scripts/setup-signing.sh
```

It needs `openssl` and [`gh`](https://cli.github.com) (run `gh auth login` first).

About five minutes later the release appears under **Releases**.

### 2. Install on the phone with Obtainium

Obtainium → **Add app** → paste this repository's address → **Add**.

### 3. Answers inside the app (optional)

Without this, **Ask** opens your question in the Claude app, which also costs nothing extra.

With this, answers show inside the app. A small program on your computer asks Claude with your Claude Code sign-in. It counts against your Claude plan limits. There is no API bill.

```bash
claude            # once, to check you are signed in
cd helper && npm ci && npm start     # prints the code for the app
tailscale serve --bg --https=8799 8799
```

`tailscale serve status` shows the address (`https://<computer>.<network>.ts.net:8799`). Install Tailscale on the phone with the same account. In the app: **Settings** → type the address and the code → **Test the connection**.

Only your own devices can reach this address. Keep it that way: do not use `tailscale funnel` for the helper. (Port 8799 is not one that Funnel can listen on, and the helper still refuses any request without your code.) The helper is for your own use: Anthropic does not allow offering your Claude plan to other people, so do not share this setup with anyone.

## Working on it

```bash
npm ci
npm run dev       # the app in a browser
npm test          # lessons, verse quotes, word reading, grammar notes
npm run content   # rebuild the Arabic data from the open sources
```

Every push to `main` builds and releases a new version.

| folder | what |
|---|---|
| `public/content/ar/` | Arabic: lessons (`course*.md`), word list, texts, Quran word tags, verb tables |
| `public/content/languages.json` | the list of languages |
| `src/` | the app (React) |
| `android/` | the Android shell (Capacitor) |
| `helper/` | the program for the computer |

## Sources and terms

Bundled (details in `public/content/ar/NOTICE.txt`):

- Word tags: [Quranic Arabic Corpus](http://corpus.quran.com) (GPL). Quran text: [Tanzil](https://tanzil.net)
- Verb tables: [Qutrub](https://github.com/linuxscout/qutrub) (GPL)
- Font: Amiri (SIL Open Font License, `public/licenses/`)

Not in this repository or in the APK. The app downloads these on your phone and keeps a copy:

- Word meanings (Quran.com data) and the Saheeh International verse translation (`quran-json`)
- al-Tafsir al-Muyassar and Tafsir al-Jalalayn (spa5k/tafsir_api)
- Hadith collections (fawazahmed0/hadith-api)
- al-Ajurrumiyya and Riyad al-Salihin ([OpenITI](https://openiti.org), CC BY-NC-SA 4.0)
