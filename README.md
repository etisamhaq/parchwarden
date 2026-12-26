# Parchwarden

Private DORA contract checks for payment and e-money firms, and the consultants who advise them.

Upload an ICT vendor contract and its amendments. Get one finding for each DORA rule that applies, with quotes that really appear in the contract, draft wording for the gaps, and a Word report. The contract goes to a model on your own servers and nowhere else.

**Status: ready for a pilot with test contracts, not for real compliance decisions.** A lawyer has not approved the rules or the draft wording, and accuracy has not been measured on contracts labelled by a lawyer.

## What it does

- Reads PDF, Word and text files, and refuses damaged files and unresolved tracked changes.
- Reads scanned PDFs with text recognition on your own server, up to 60 scanned pages a file, and warns about pages that were hard to read.
- Checks 9 rules for ordinary services, 18 for critical ones and 32 for critical ones that may be subcontracted (DORA Article 30 and Delegated Regulation 2025/532).
- Shows each quote in place in the contract, with its page and clause.
- Lets a person accept or change every finding. The model's answer is kept beside theirs.
- Compares the DORA register with the signed contracts, using a CSV import.
- Keeps each client in a separate workspace, with owner, reviewer and viewer roles.

## What it guarantees

- **Private or nothing.** There is one model endpoint and no fallback. Cloud AI is off, unless you set `CLOUD_TEST_HOST` for a demo, which puts a warning on every page. Public internet addresses are refused unless you name them as trusted.
- **No silent gaps.** An unusable answer is asked again once, then marked "check by hand". It never counts towards the score.
- **Verified quotes.** An answer whose quote is not in the contract is discarded.
- **No cut-off contracts.** Contracts that are too long are refused. If the model server reports reading far less than it was sent, the review fails with an error.
- **Encrypted at rest.** Contract text, findings, decisions and register rows are encrypted in the database. Vendor names, contract titles, references, file names and user emails are not. Uploaded files are not kept.
- **Automatic deletion.** Each contract has a deletion date. Backups keep their own copies, so delete old backups too.

A verified quote proves the words are in the contract. It does not prove the model judged them correctly, so a person must review every finding.

## Install on a server

You need Docker with Compose, and a machine that can run a capable model.

```bash
scripts/setup.sh                      # creates .env with fresh secrets
scripts/get-model.sh <model name>     # downloads a model while online
# set PRIVATE_LLM_MODEL in .env, then:
docker compose --profile model up -d --build
```

Open http://localhost:8080 and create the first account straight away. The first account needs no invite, and every later one does.

- **Keep `DATA_ENCRYPTION_KEYS` safe**, away from the backups. Without it the contracts cannot be read.
- **Sharing it:** put your own HTTPS proxy in front, add your domain to `ALLOWED_HOSTS`, and set `NUM_PROXIES=2` in `.env`.
- **Graphics card:** the `model` service uses the processor unless you give it a GPU in a Compose override file.
- **Model on another server:** set `PRIVATE_LLM_BASE_URL` and use `compose.lan-model.yml`. Read the note in that file first.
- **Context window:** `MODEL_CONTEXT` must fit the whole contract. 200,000 characters is roughly 50,000 tokens.
- **Scans in other languages:** set `OCR_LANGUAGES` in `.env`, for example `eng+deu`. German, French, Italian, Dutch, Portuguese and Spanish are installed.
- **Backups:** `scripts/backup.sh` and `scripts/restore.sh`.
- **Changing a password:** use the Account page. It signs out every other device.
- **Forgotten password:** `docker compose exec backend python manage.py changepassword <email>`

## Host it on Railway and Vercel

This is handy for a demo. Contracts then sit on Railway's servers, so use your own server for real ones.

- **Railway:** Postgres plus two services from `backend/`. The web service runs `python manage.py migrate --noinput` before each deploy. The worker's start command is `python manage.py run_worker`.
- **Railway variables:** `SECRET_KEY`, `DATA_ENCRYPTION_KEYS`, `DATABASE_URL`, `ALLOWED_HOSTS` (with `healthcheck.railway.app`), `CORS_ALLOWED_ORIGINS`, `SETUP_CODE`, `PORT=8000` and `NUM_PROXIES=2`. The worker needs the first three, and both need the `PRIVATE_LLM_` settings to run reviews.
- **Messages:** the website's contact form saves to the database, encrypted, for 180 days. Whoever created the first account reads them under Messages.
- **Vercel:** root directory `frontend`. The backend address is in `frontend/vercel.json`, in two places.

`SETUP_CODE` stops a stranger from creating the first account. With any other proxy setup, check that the sign-in limit still works, because a wrong `NUM_PROXIES` turns it off.

## Measure accuracy

```bash
cd backend && .venv/bin/python manage.py evaluate path/to/cases --min-recall 0.9
```

Each case is a JSON file with the contract text and a label for every rule. `backend/eval/cases/` has two synthetic examples. They test the tool and say nothing about real contracts. Keep real contracts out of Git.

## Develop

For scanned PDFs, also install Tesseract (`sudo apt install tesseract-ocr`).

You need Python 3.12, Node 22 and an OpenAI-compatible model server such as Ollama or vLLM.

```bash
cd backend
uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python -r requirements.txt
cp .env.example .env                  # set PRIVATE_LLM_MODEL
.venv/bin/python manage.py migrate
.venv/bin/python manage.py runserver  # and, in another terminal: manage.py run_worker
.venv/bin/python -m pytest
```

```bash
cd frontend
npm install
npm run dev                           # http://localhost:5173
```

- `backend/reviews/`: the private model client, the review engine, quote checks and the rule pack
- `backend/contracts/`: storage, access, uploads, background jobs, reports and the register
- `backend/contact/`: messages from the website's contact form
- `frontend/src/app/`: the product, from sign-in onwards
- `frontend/src/site/`: the public website

The public website is only built when `VITE_SITE=1`, which `vercel.json` and `npm run dev` set. A Docker install opens straight into the app. The website shows a copy of the rules, so run `python3 scripts/sync-rules.py` after changing the rule pack. A test fails if you forget.

## Not built

Single sign-on, password reset by email, the official register file format, and the microenterprise exception in Article 30(3).
