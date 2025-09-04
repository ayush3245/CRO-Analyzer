## CRO Analyzer

Automated CRO analysis combining:
- Playwright screenshots (desktop/mobile)
- Lighthouse (mobile + desktop) technical signals
- Vision LLM (OpenAI) for actionable CRO findings

### Prereqs
- Node.js 18+
- OpenAI API key

### Setup
1. Create `.env` and set `OPENAI_API_KEY`. Example:
   ```bash
   OPENAI_API_KEY=...your_openai_key...
   ANTHROPIC_API_KEY=...your_anthropic_key...
   GOOGLE_API_KEY=...your_google_key...
   OPENAI_MODEL=gemini-2.5-flash
   LANGUAGE=en
   ```
2. Install deps:
   ```bash
   npm install
   npm run setup
   ```
3. Run tests:
   ```bash
   npm test
   ```

4. Optional security hardening:
   - Do not commit `.env` or report artifacts. Ensure `.gitignore` includes `.env` and `reports/`.
   - Scope your OpenAI key to least privilege and rotate periodically.
   - Avoid passing sensitive URLs or credentials; authenticated flows are not stored.

### Run an analysis
```bash
# Example
npx ts-node src/index.ts --url "https://example.com" --hideSelectors ".cookie-banner" --clickSelectors ".accept-cookies"
# or via script
npm run analyze -- --url "https://example.com"
```

Artifacts are written to `reports/<timestamp>/`:
- `desktop-*.png`, `mobile-*.png`
- `lighthouse-*.json`, `lighthouse-summary.json`
- `analysis.json`, `analysis.md`, `meta.json`

### View reports locally
Always kill previous servers and start a new one:
```bash
npm run serve
```
Open `http://localhost:4010/`.

### Options
- `--noMobile`, `--noDesktop` to control device screenshots
- `--hideSelectors`, `--clickSelectors` to handle overlays/banners
- `--waitAfterLoadMs` to stabilize dynamic pages

### Notes
- The LLM prompt asks for structured JSON; if parsing fails, raw text is saved in the summary.
- Lighthouse runs separately for mobile and desktop and saves raw reports.
- Only above-the-fold screenshots are sent to the LLM by default to keep payloads small and avoid API errors; full-page images are still saved locally.


---

### How to run (Windows PowerShell)
- Install and set up:
```powershell
npm install
npm run setup

# Create .env with your key
Set-Content -Path .env -Value "OPENAI_API_KEY=YOUR_KEY`nOPENAI_MODEL=gpt-4o-mini`nLANGUAGE=en"
```
- Run an analysis:
```powershell
npm run analyze -- --url "https://example.com"
```
- Start the local server (auto-kills any previous on 4010):
```powershell
npm run serve
```

### Model
Default model is `gemini-2.5-flash`. You can override via `OPENAI_MODEL`.

### Git workflow
- Initialize repo and make an initial commit:
  ```bash
  git init
  git add .
  git commit -m "feat: initial CRO Analyzer with screenshots, Lighthouse, and LLM report"
  ```
- Add GitHub remote and push:
  ```bash
  git branch -M main
  git remote add origin <YOUR_GITHUB_REPO_URL>
  git push -u origin main
  ```

### .gitignore (recommended)
```
.env
reports/
node_modules/
dist/
*.log
``` 




