# Language learner (app name: Lughah)

An Android app for learning a language by reading it. Arabic now, Mandarin later.

## Goals
1. Understanding that carries over to any text, and vocabulary. Mostly text without vowel marks.
2. Then speaking: formal Arabic and spoken dialects.
3. Skip anything already known. No long onboarding. No strings of easy drills on one word.
4. Ask about any sentence's grammar where you are reading it.
5. No extra cost: no paid API keys. Claude runs on the user's own plan through `helper/`, or the question is shared to the Claude app.

## Rules
- Simple English in the app. Short, whole sentences.
- This repository is public. No secrets (tokens, API keys, keystore), no server addresses and nothing personal, in files or commit messages.
- Only commit data that may be republished. Anything else is downloaded on the phone (`src/lib/sources.ts`); `npm test` checks this.
- Quran quotes in lessons are checked by `npm test` against the verse they cite. Never write Quran or hadith text from memory into data files.
- A new language is a new folder under `public/content/` plus a line in `languages.json`.

## "Set up app signing"
Run `./scripts/setup-signing.sh`. It needs `gh` signed in. Never print the key or password.

## Commands
`npm test`, `ONLINE=1 npm test` (also checks the downloads), `npm run build`, `cd helper && npm test`.
