# Swiggy Campus

**Eat Smart. Spend Less. Together.**

Unofficial hackathon concept — not affiliated with Swiggy.

A runnable college ordering demo. Restaurant names, offers, pickup locations, seeded people and their activity are fictional. No money moves. Nothing is dispatched. The product hypothesis is that a predictable campus handoff and a short ordering window can reduce the fee burden on small meals. There are **no verified campus findings** in this project.

## Campus directory and menu

A fresh private demo has 53 institutions, 32 fictional restaurants, 266 distinct menu names, 43 categories and 44 local representative images. Menu prices, discounts, ingredient descriptions, dietary labels, preparation times, ratings, pickup locations and campus coverage are illustrative. Do not use these tags for allergy decisions. GL Bajaj retains its original ID and email suffix. Legacy campus domain fields do not restrict sign-up. They do not imply affiliation or verified institutional email ownership.

The directory uses city or locality labels, including ITS Engineering College in Greater Noida, IIT (BHU) in Varanasi, MNNIT Allahabad in Prayagraj and Chandigarh University in Gharuan, Punjab. Reference material includes [NIRF engineering](https://www.nirfindia.org/Rankings/2025/EngineeringRanking.html), [universities](https://www.nirfindia.org/Rankings/2025/UniversityRanking.html), [colleges](https://www.nirfindia.org/Rankings/2025/CollegeRanking.html), [Delhi technical education](https://tte.delhi.gov.in/tte/government-degree-level-institutions) and the [NIT Act](https://www.nitcouncil.org.in/otherdocs/Act_2007.pdf). Recheck names and campus locations with the institutions before onboarding.

Select the location in the header to search, filter or request a campus. Guests can switch campuses. Students remain scoped to their selected college. Admins can select a college in the dashboard, edit the record, toggle Active and configure pickup points. Deactivation preserves historical records.

## Run the audited demo

Use two terminals. If the services are already listening, open [the optimized app](http://127.0.0.1:3001) and [the API docs](http://127.0.0.1:8000/docs) directly. The commands below assume the dependencies in Local installation are present.

Terminal 1, persistent SQLite and the offline recommendation engine

```sh
cd "/Users/harsh/Swiggy Campus"
export DATABASE_URL=sqlite:///campus.db DEMO=1 SECURE=0
.venv/bin/python api.py
.venv/bin/uvicorn api:app --host 127.0.0.1 --port 8000
```

Terminal 2, optimized Next.js frontend

```sh
cd "/Users/harsh/Swiggy Campus"
export API_URL=http://127.0.0.1:8000
npm run build
npm start -- --hostname 127.0.0.1 --port 3001
```

Use Ctrl+C to stop each process. Keep the working directory consistent. Avoid the API file watcher during browser tests because Playwright replaces its output directory. To rehearse without changing existing records use a separate SQLite filename in terminal 1 before initialization. The application has no database reset capability.

### Safe rehearsal

To demonstrate all eight original pools without modifying a used database, stop the backend and run the following in its place from the project root. This creates a separate database in a new private directory.

```sh
export DEMO=1 SECURE=0 OPENAI_API_KEY=""
export DATABASE_URL="sqlite:///$(mktemp -d)/judges.db"
.venv/bin/python api.py
.venv/bin/uvicorn api:app --host 127.0.0.1 --port 8000
```

Restart with the persistent commands above to return to campus.db. Stop Next before rebuilding its optimized assets.

## Local installation

Use Python 3.10 or 3.11 and Node 22+ with npm. The commands below use a POSIX shell. Run them in the repository root. Installation needs network access. Food images, fonts, simulated dispatch and the rule engine work locally afterward.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm ci
.venv/bin/python api.py
.venv/bin/uvicorn api:app --host 127.0.0.1 --port 8000
```

In a second terminal run `export API_URL=http://127.0.0.1:8000` then `npm run dev -- --hostname 127.0.0.1`. Open [Campus](http://127.0.0.1:3000) and [Swagger](http://127.0.0.1:8000/docs). The first Python command after installation creates any missing tables and seeds an empty demo database. Rerunning it preserves orders. For an optimized frontend use `npm run build` followed by `npm start -- --hostname 127.0.0.1 --port 3001`.

The API reads exported environment variables. To customize it, copy `.env.example` to `.env`, edit the copy, then run `set -a; . ./.env; set +a` before Python commands. Next reads API_URL at runtime. Relative SQLite filenames resolve from the directory containing api.py. A leading fourth slash selects an absolute path.

### Local account access

After installing dependencies, registration and sign-in work offline without external credentials. Choose **Sign in → Create account**, select a college, enter your full name, any valid personal or institutional email, a password of at least eight characters and its confirmation. A numeric referral code is optional. Registration commits the student and creates the session before returning the dashboard. Email ownership and college affiliation are self-declared and unverified.

Email addresses are trimmed and normalized to lowercase. Passwords preserve case and spaces. Sign in with the original password to resume an incomplete student registration. Registering again never replaces an account. Successful login upgrades compatible older scrypt hashes. The legacy verified column tracks activation only. Revision 5 clears obsolete pending proofs and disabled fixture sessions while keeping user IDs, password hashes and order history.

HTTP-only SameSite cookies identify sessions. A session expires after 24 hours, or 30 days when Remember me is checked. Set SECURE=1 on HTTPS deployments. A new login, password change or logout revokes the previous session. Change password under Profile requires the current password. Shared fixture identities cannot sign in. DEMO=1 enables simulated food and delivery data only.

### Local administrator password reset

Only a trusted operator with database access should run this command. Independently verify the identity and authority of the person requesting the reset first. The email is only a record lookup. Use the same DATABASE_URL as the backend. The command prompts twice for a new password of at least 12 characters and invalidates existing sessions. Have the student change it immediately after signing in.

```sh
.venv/bin/python provision.py reset-password student@example.org
```

### Provision privileged accounts

Only a trusted operator with direct database access should run these commands. Verify the person's identity and address first. Replace the example addresses with real, unused addresses. Use the same exported environment as the API. A hidden prompt requires a new password of at least 12 characters twice.

```sh
.venv/bin/python provision.py admin operator@example.org --name "Campus operator" --college 1
.venv/bin/python provision.py partner manager@example.org --name "Restaurant manager" --college 1 --restaurant 1
```

Existing accounts cannot be promoted through this command. An already assigned real restaurant owner cannot be replaced. Public signup always creates a student. Use independent browser profiles for the student, partner and admin presentations.


## Three-minute demo

Before presenting, use a fresh demo database. Verify that the Biryani Junction pool is visible. The demo charges ₹60 per trip, ₹4 per person and 5% tax on food, with a ₹30 minimum. These are editable assumptions.

1. **0:00–0:25** Sign in as Student. Show the campus and pickup schematic. Open My budget, set ₹3,000 monthly and ₹200 daily and save. New accounts start with unset limits.
2. **0:25–0:55** Open Campus AI and choose Lunch under ₹150. Compare Chicken Dum Biryani at ₹99 plus fees. Solo costs ₹168. With four peers and you, delivery falls to ₹12 and the total to ₹120. Choose Join Campus Pool on that dish.
3. **0:55–1:15** Show five named contributions and the deadline. Confirm demo payment. There is one restaurant ticket. Show the simulated dispatch timeline and private pickup code.
4. **1:15–1:45** During the 30-second trip, open More → Budget and show the ₹120 debit. Explain that only confirmed participants pay at close. Return via More → Orders. Enter the pickup code at Ready. Show the completion and sharing points in Rewards.
5. **1:45–2:10** Switch to the provisioned partner profile. Show the five lines of demand, one pickup location and one consolidated ticket. Other simulated students can remain uncollected.
6. **2:10–2:35** Switch to the provisioned administrator profile. Compare demo order value, student savings and trip count. Open Survey research. Submission counts exclude synthetic responses until explicitly included.
7. **2:35–3:00** Open the business simulator. Change pool adoption and delivery cost. Show that larger groups can reduce trips while losses remain possible. Ask for permission to test one campus, two pickup points and a handful of restaurants.

For a three-person Campus Pool, register three students at the same college in separate browser profiles. Open Campus Pool → Create pool, select the restaurant, pickup point, three seats and a deadline. Copy the link or enter the invitation code from each additional account. Everyone adds their own dish and confirms their own simulated payment. Check Orders for separate six-digit pickup codes and enter each code when Ready.

For a manual group demo use Cart → Create group. Share the code with the second browser. Each student adds a dish and confirms. The host finalizes when all are ready. Live carts refresh every 4.5 seconds. Full rooms stop admitting students immediately and close when everyone is ready. At deadline only confirmed carts enter the order. Before close a participant can leave. A solo order can be cancelled while Placed. Open Orders to see any cart that closed during navigation.

## Architecture and API

- Next App Router serves a client-side app with addressable hash views such as [Survey](http://127.0.0.1:3000/#Survey), [Budget](http://127.0.0.1:3000/#Budget) and [Simulator](http://127.0.0.1:3000/#Simulator). The outer shell is prerendered. A server-side Next.js handler proxies /api/* to FastAPI. State and permissions are evaluated server-side. The browser uses a same-origin HTTP-only session cookie.
- `app/page.tsx` handles discovery, auth, pooled and solo carts and tracking. `app/tools.tsx` covers research, projections and budgets. `app/portals.tsx` contains benefits and operational dashboards. `app/assistant.tsx` handles live recommendations, speech and confirmation. `intent.py` matches terms against menu vocabulary. Charts use Recharts. Local assets include AI-generated representative food photography, shared by related dishes.
- `api.py` maps the schema and implements validated REST actions. POST /auth/{action} supports register, login, logout, request-college and change. GET /state returns the role-scoped snapshot. POST /student/{action} supports create, join, change, leave, confirm, finish, cancel, collect, budget, diet, purchase, redeem, book and reward. POST /recommend, /survey and /simulate accept queries, questionnaires and scenario inputs. Partner actions are profile, menu and status. Admin actions are college, point and settings. Swagger exposes input types. Browser network requests show action-specific field combinations.
- A profile is stored on the user with a separate budget. A pool represents a solo, shared, group or pass cart. Each participant owns one cart and each item has a unique cart line. Prices are captured at add time. Checkout snapshots item descriptions, creates one ticket per pool and one simulated payment per confirmed member. Delivery remainders go to the earliest members in stable ID order. Pickup codes are visible only to their owners. Unique keys protect referrals, reward reasons and pass/time redemptions. Unlisting a dish preserves history.
- SQLite uses BEGIN IMMEDIATE. PostgreSQL uses a transaction advisory lock. This deliberately serializes writes and polling for a small demo. Time advances on API requests. Untouched sample pools expire and are replaced without generating sales. The demo clock progresses every 10 seconds after dispatch. Scheduled times use the browser's local zone and display in IST. Real deployments need background jobs, per-pool locks, idempotency keys on all mutations and a distributed rate limiter.
- `migrations/001_*.sql`, `002_*.sql` `003_*.sql` and `004_*.sql` contain initial, voucher, recovery, coverage, catalogue, pool capacity and service hours DDL. For a new database either use Python initialization directly or apply all four SQL files for the appropriate dialect once in order, then run `python api.py` for demo data. The Python initializer creates missing tables and applies the demo fixture correction. Use a backed-up database and managed versioned upgrades for subsequent schema changes.
- Local recommendations use up to twelve previous prompts, budget limits, diet flags, participating menus and open pool membership. Hindi and Hinglish support is keyword-based. OPENAI_API_KEY optionally sends query context and eligible candidates for reranking. Only database candidates can be returned. Keep the key server-side and obtain consent before transmitting real requests. Voice depends on browser support and permission. Group and multi-day prompts allocate a per-person daily cap. The weekly planner suggests one affordable meal per day.
- Budgets debit paid orders and subscription purchases, excluding refunds. Pass redemptions cost zero at checkout. Dining requests are unpaid. Rewards convert 50 points to an automatic ₹10 voucher on the next paid checkout. Demo badges and leaderboard derive from the ledger.

### Campus AI demonstration

Ask “Show me pizza”, “Under ₹150”, “Only vegetarian”, then “Add the cheapest one to my cart”. Choose a pickup point and confirm the solo total. The pool action instead joins the listed room. An explicit budget takes precedence over a conversational limit, followed by configured account limits. Unset limits impose no cap. Budget warnings are separate from payable estimates. The cap applies to the least expensive available fulfilment shown, so a solo total can exceed the pool estimate. Compare “Mujhe momos khane hain” with “मुझे पनीर की सब्जी चाहिए”. Use New conversation to clear filters. Local matching uses a finite vocabulary with aliases and typo tolerance. Unknown requests can produce labelled budget alternatives. Optional OpenAI reranks eligible records only. Invalid IDs, timeouts and HTTP errors keep the local order.

Voice needs browser speech support, microphone access and localhost or HTTPS. The browser may use an online recognition service. Select a language before listening. A final transcript is submitted once and left editable. Read aloud is optional. Keep typed search available during judging.

## Verification

```sh
.venv/bin/pytest -q
.venv/bin/python verify_restart.py
.venv/bin/ruff check *.py
npx eslint app tests
npx tsc --noEmit
npm run lint
npm run build
npx playwright install chromium
node tests/restart.mjs
# Optional. Stop the running frontend before this rebuild check.
QA_REBUILD=1 node tests/restart.mjs
# Keep the frontend running in another terminal
BASE_URL=http://127.0.0.1:3001 npm test
```

Ordering tests reset a disposable database between cases. Port 8012 must be free. The navigation check exercises 25 views at 320, 375, 390, 768, 1024, 1440 and 1920 CSS pixels. The suite also covers separate browser contexts, registration, profile updates, recovery from a simulated outage, order cancellation and the demo reset dialog. It starts a temporary FastAPI instance on port 8012 and forwards browser API calls there. No local student data is reset. Pytest uses a separate temporary SQLite file per test. The checkout test waits for the real demo clock. Screenshots are written to test-results.

## Public hackathon deployment

Use a **new persistent PostgreSQL database** for the public simulation. Local SQLite stays private. This setup does not copy existing users or order history to the internet. If you require continuity, pause before opening registration and arrange a separate, consented migration with a verified backup, restored foreign keys, reset sequences and row-count checks. Never upload campus.db, backups, .env or a local ZIP.

1. Review the source and any upstream Git history before publishing. Decide on one stable Vercel production origin, for example `https://your-project.vercel.app`. Generate a shared secret locally with `openssl rand -hex 32`. Store it in the providers' secret settings. Use no trailing slashes or paths in either origin. Do not prefix secrets with NEXT_PUBLIC_ or give preview deployments production credentials.
2. In Render, select a persistent, non-expiring Postgres instance with backups and a web service in the same region. Restrict external database connections. Review plan charges before creation. The Blueprint in render.yaml expects an existing database and does not provision one. Choose the project root, Python 3.12.11, health path `/healthz`, and disable automatic deployments. Use the following build and start commands respectively.

```sh
python -m pip install -r requirements.txt
python api.py && python -m uvicorn api:app --host 0.0.0.0 --port "$PORT" --no-proxy-headers
```

3. Set these Render variables. The host supplies PORT. The application converts the internal connection URL to psycopg and requires TLS. Initialization uses a transaction lock, creates missing tables and tracks seed revisions. Never switch an existing non-demo installation to DEMO=1.

```dotenv
APP_ENV=production
PYTHON_VERSION=3.12.11
DATABASE_URL=<Render internal PostgreSQL URL>
APP_ORIGIN=https://your-project.vercel.app
PROXY_SECRET=<same 64 lowercase hex characters on both services>
SECURE=1
DEMO=1
```

DEMO=1 supplies fictional restaurants, sample activity and campus coverage. Seed identities cannot sign in. Public signup creates students only. Use provision.py interactively for operators. Leave OPENAI_API_KEY unset for local menu matching. Check `https://your-api.onrender.com/healthz` for an OK response. Direct requests to /state must return 403. Production API documentation and database reset are disabled.

4. Import the same root in Vercel using Next.js, Node 22.x, install `npm ci`, build `npm run build`, default output and HTTPS. Set these server-only production variables. Deploy only after the backend health check passes. Changing domains requires updating both origins and redeploying both services.

```dotenv
APP_ENV=production
APP_ORIGIN=https://your-project.vercel.app
API_URL=https://your-api.onrender.com
PROXY_SECRET=<same 64 lowercase hex characters on both services>
```

5. Verify on the canonical HTTPS domain. GET /api/state should return 200. Register a test student, refresh, sign out, sign back in, join from a second account and verify persistence after a Render restart. Inspect the host-only campus cookie for Secure, HttpOnly and SameSite=Lax. Try Campus AI with microphone permission in a top-level Chrome tab. Recognition depends on browser, language support, network and device permissions. Keep typed input available.

The browser uses only same-origin /api requests. The Next.js handler checks the canonical host and POST Origin, requires JSON and forwards the session cookie and private proxy credential over HTTPS. FastAPI validates the proxy credential and origin independently. No browser CORS exceptions are needed. Redirecting frontend aliases to the canonical domain is recommended. No real payment processing or verified college affiliation is provided.

## Economics and pilot

The simulator estimates active students × monthly orders × order value. Commission plus platform fees fund operations. Costs include trips, incentives, processing and variable operations. For pooled participants P and group size N the trip count is ceil(P/N), plus one trip per individual order. Estimated student savings assume the trip charge equals trip cost. The margin comparison excludes delivery receipts and treats fulfilment as a platform cost. It is a stress test. Do not add avoided costs and student savings as separate benefits. The admin view uses recorded payments with a simpler 20% commission assumption. Its active base counts students with orders and its retention proxy counts activity on multiple dates. Neither is audited revenue or cohort retention.

A pass priced at ₹85 per credit breaks even only if expected restaurant payout, allocated delivery, support, incentives and processing together fit within realized receipts. Track net receipts minus those costs by plan, including unused credits and refunds. Do not subsidize pass growth without measuring redemption and restaurant acceptance.

**Phase 1 — GL Bajaj.** Ask campus operations for approval. Recruit across hostel residents, commuters, years and dietary needs. Interview 20 students, aim for 100 voluntary anonymous survey responses and observe two lunch and evening windows. Use a restricted research instance, disable synthetic inclusion, export CSV and separate stated interest from actual behavior. Ask about the last abandoned order before describing pooling. Compare matched time windows with solo and pooled ordering at the gate and library. Pilot with three restaurants for four weeks.

Proposed decision thresholds, all unvalidated:

- At least 25% of eligible checkout starts join a pool. Instrument checkout starts and joins with pseudonymous student IDs.
- Median realized delivery savings of ₹25 or more. Compare each receipt with a contemporaneous solo quote. Do not substitute simulated fees for invoices.
- At least three paid contributions per consolidated trip on average and fewer than 10% cancellations. Group payments by ticket, record reasons and reconcile restaurant logs.
- At least 90% of handoffs within the promised window. Record rider arrival and pickup scans. Interview students who missed pickup.
- At least 30% of week-one buyers reorder in week four. Compare anonymized paid cohorts. Require positive contribution after actual discounts, refunds, partner payouts and fulfilment before scaling.

**Phase 2 — Nearby colleges.** Expand only after checking minimum group density and restaurant throughput. Test timed passes and fest packages, refine pickup windows and compare margins by campus.

**Phase 3 — University clusters.** With approval, integrate identity, order dispatch, loyalty and restaurant settlement into Swiggy systems. Forecast demand per campus and exam calendar. Audit equitable access for students outside peak windows.

**Presentation talking points.** A small meal is sensitive to fixed fees. Concentrated student demand makes timed batching testable. The proof is one ticket with independent contributions and codes. The business case depends on actual trip density, repeat behavior and net fulfilment economics. The next decision is a measured pilot.

## Boundaries

No real validation, live courier network, Swiggy API, payment processor or commercial restaurant connection is represented. Menu coverage and late-night tags are fixture assumptions shared across campuses. Research submissions are anonymous and unverified. Local registration does not establish student status or prevent multiple aliases. A real launch needs verified institution domains, abuse review, privacy and retention controls, accessibility testing, full payment reconciliation and load testing. PostgreSQL, cloud hosts, external AI and speech recognition require separate environment checks.

## Verification scope

Pytest and Playwright use isolated databases, provisioned test identities and local password login. Only those temporary fixtures permit resets. The mobile Chromium restart check temporarily uses ports 3017 and 8017 and reuses a disposable database across separate API and Next.js restarts. Testing scripted speech results verifies the transcript-to-menu logic. Live microphone transcription, hosted PostgreSQL and live OpenAI still require environment-specific verification.
