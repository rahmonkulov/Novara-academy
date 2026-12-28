# Novara Academy

Personal university guidance for LOCUS Startup Hackathon 2026, Case 02: Admission Journey.

## Problem and audience

International undergraduate applicants, including students in grades 9–12 and gap-year applicants, need to connect academic interests, exam results and financial constraints to a shortlist and concrete next actions. Scattered university pages alone do not explain what to do next.

## Solution and user journey

The home page (`/`) shows every place in the world with a university as a light on a night map, the universities that close next, and answers to the questions students ask most, drawn from official data. The questionnaire (`/fit`) collects a student profile, explains university options, compares at least two choices and provides a personal roadmap with progress tracking. Students can edit individual sections and request a new assessment. Searchable school countries and AP/A Level subjects reduce free-text entry.

The product has two explicitly different result modes:

- **Live AI assessment:** the server sends the consented academic profile (without name, school or email) to Google Gemini, or to Cloudflare Workers AI if Gemini is busy (`app/api/match/route.ts`). The AI does not browse; `app/assessment.ts` keeps only catalogue universities and valid categories, and points every requirement to that university's official page. Limits: 5 assessments per visitor and 80 in total a day. Categories express qualitative judgments, not admission probabilities. Set `LIVE_AI_ENABLED` to `false` to switch it off.
- **Demo matching:** a deterministic preference score and illustrative cost data let reviewers inspect the interface without paying for an API. Demo results are labeled and are never presented as a successful AI response.

The **College Explorer** (`/colleges`) searches US four-year colleges with live U.S. Department of Education College Scorecard data: acceptance rate, SAT and ACT middle 50%, test policy, size, international share, cost, graduation rate and earnings. Students filter by state, acceptance rate, size and public/private, and can enter an SAT score to see a conservative reach / target / likely guide. Each college has its own page at `/colleges/<id>`. Under "United States" there are five lists: All colleges, Top USA (admission rate under 10%), Ivy League, Liberal arts and the Common Data Set.

**Rankings.** No ranking fits everyone, so each university shows several, and `/rankings` explains them.

- **QS World University Rankings 2027** (1,504 universities, `app/rankings-data/qs-2027.json`). The world lists are in this order. QS lets other sites show its ranking only without changes, with its name and links (`app/qs-credit.tsx`), and only while the site earns no money. Before the site sells anything, ask QS (content@qs.com) or take the ranks out.
- **CWTS Leiden Ranking Open Edition 2026** (2,963 universities, `app/rankings-data/leiden-2026.json`): how many papers of a university are among the 10% most cited in the world, for all fields together and for five fields. It is open data (CC0). The ranking has no single order; the one here is by share, with at least 1,000 papers, or 500 in one field. Both are settings of its website, so every place can be checked there. `/universities?sort=leiden&field=math` lists the universities of a field.
- **Liberal arts colleges** (192, `app/rankings-data/liberal-arts.json`): QS has only one of them and Leiden none, because they teach and do little research. Their order is our own count: the average of a college's places by admission rate, graduation rate and median pay among each other. The numbers are from the College Scorecard, and the list of colleges is the Carnegie Classification's "Arts & Sciences Focus". Once a year run `SCORECARD_API_KEY=… node scripts/liberal-arts.cjs` and then `node scripts/home-facts.cjs`.
- **Places in the US**: each US college also has its place among about 1,400 colleges in the same three official numbers (`app/us-standing.ts`). This is the answer to a world ranking that puts Dartmouth at 270.
- **US News, Times Higher Education, Shanghai and Washington Monthly** do not allow copies, so each page links to a search for that university on their sites.

QS and Leiden universities are matched to ROR records, which OpenAlex uses too, and US ones to College Scorecard IDs. OpenAlex does not know these orders, so `app/world-order.ts` puts the pages of a list together: a country shows its ranked universities first and all others after them by research.

**Icons.** The icon next to a university is the one its own website shows in a browser tab. `/api/icon` gets it from Google's icon service and Cloudflare keeps it for a month; without an icon the initials stay.

The **Common Data Set explorer** (`/colleges/cds`) shows what 116 US colleges say about themselves in the Common Data Set (CDS), the official form colleges fill in every year, and puts the numbers for international students first: their admission rate next to the rate for everyone, how many get aid from the college, how much, and the price of a year. Prices are always those of an international student. Many websites show the price for Americans from another state, which is lower at some public colleges (Purdue: $3,310 a year), so each college page has a price table with both. The year of a price is checked too: 16 colleges wrote their 2025–26 price under a 2026–27 heading, which shows when it is compared with the College Scorecard, and those pages say that the price is last year's. USC's file has an older price still, so its price comes from USC's website. Students filter and sort the table, put 2 to 8 colleges side by side, or look up any question of the form for all colleges. The page of each of these colleges has all its answers, with a link to the official file.

The **University Explorer** (`/universities`) covers more than 30,000 universities in 200 countries with open OpenAlex data. Students search in any language and choose one place: a country, or a region (All countries, United States, Top Asia, Top Europe, Middle East, Hong Kong, China and so on). The row of places is the same on `/universities`, `/colleges` and `/colleges/cds`, so only the highlight moves (`app/explorer-lib.ts` holds the menu, `app/explorer-shell.tsx` the shared page frame). The address holds the whole state of a list, so links can be shared and Back works. **My list** (`/universities?list=saved`) shows every starred university, US colleges and others together. "Top" means most research citations, which measures research strength, not teaching quality or selectivity. Each university page (`/universities/<OpenAlex id>`) shows its rank in its country and worldwide by citations, research strengths, related campuses, a "Your chances here" box and, where checked by hand, an **Admissions and money** section: tuition, living costs, application fee, rounds, English and test requirements, and every scholarship marked as *considered automatically* or *separate application*, with official sources and the month it was checked (`app/admissions-data.ts`).

**Deadlines** (`/deadlines`) lists what closes next: this season's dates for 110 US colleges, eight universities in Hong Kong, China and South Korea, and government scholarships, with the application fee for international students. Every light on its board is a university that closes on that day; the ones on My list are gold. Students can show only My list or only universities without a fee, add a date to Google Calendar, or download all their dates with reminders. The page of each college shows the same dates.

**Nothing is typed twice.** The questionnaire profile (grades, SAT, IELTS, activities, essay, AI report) is saved in the browser's localStorage from the first answer, with no sign-in. Returning students see "Welcome back" on the home page with their saved profile and one button to their results or the step where they stopped. Every explorer and university page reads the same profile: SAT and IELTS typed anywhere update it everywhere, and starred universities (US and worldwide) form one My list. "Delete" on any page opens the delete dialog of `/fit`, which removes everything. The profile stays on the device; My list goes to the server only for people who sign in.

**Community** (`/community`, `/c`, `/c/hku`, `/u/<name>`). Every university has a community that people join. Students ask, answer and vote; universities speak for themselves. The code is in `app/community`, its tables in `app/community/schema.sql` (made in `DATA_DB` on the first request), its two routes are `/api/auth` and `/api/community`.

- *Accounts.* "Sign in with Google" without a password or a secret key: Google's button gives the browser a signed note, and `app/community/google.ts` checks the signature on the server. A new person chooses a name; nothing else about them is kept (no email, no real name). The session is a cookie that scripts cannot read. With an account My list is the same on every device. The number of the site at Google is in `app/community/google-id.ts`; every address of the site has to be listed at https://console.cloud.google.com/auth/clients under "Authorized JavaScript origins".
- *One app.* The server draws the first screen, and from then on `app/community/hub` swaps the screens in the browser. `address.ts` says which screen an address means, `screens.ts` reads everything it shows in one request, and `hub/store.ts` remembers it, so a post opens at once with what the list knew. A finger on a link is enough to load what is behind it. Screens that were left stay in the page: going back finds the same place in the list and a half-written answer. On a phone there is a bar at the bottom, menus come from below, a swipe goes from "For you" to "Following" and "News", pulling down loads the list again, and `public/manifest.webmanifest` puts it on the Home Screen like an app. Back and Forward are answered by the community itself, which needs the listener in `app/layout.tsx`.
- *Communities.* One for each university, at `/c/` and its number, and "Studying abroad" (`/c/abroad`) for everything that is not about one university. The ones in `app/community/first.ts` have a short address and stand in the list on the left for everyone. Joining a community and having a university on My list are the same thing (the table `stars`).
- *Posts.* Questions, discussions, polls and links with answers and replies, by university and topic: the hot ones first, the newest, the best of a day, week, month or year, or only questions without an answer. In "For you" the communities of the reader come first. Texts can have bold and italic words, lists and quotes; `format.ts` cuts them into pieces and never makes HTML of them. Nobody sees the numbers of a poll before choosing. Votes go up and down; nobody sees a number below 0. `app/community/rules.ts` has all limits: lengths, how much one person can write in a day, no links in the first day of an account, the order of "Hot". People see answers to them and the news of their universities at the bell and in `/inbox`, and only they see the posts they saved. There are no pictures in posts, because nobody could check them all.
- *Universities.* `/for-universities` explains it. Someone says where they work; the owner of the site checks it at `/admin` (is the work email confirmed by Google, or did the right code come back from it; does it belong to the website of the university) and says yes. Then the university has its own page, `/manage/<place>`: it posts news, deadlines and changes, sees the questions that wait for it, answers with a light next to its name, pins a post to the top of its community, and writes the text at the top of its page. A US university has one community, although it can have a page in two lists (`app/community/us-ids.json`).
- *Invitations.* At `/admin` the owner chooses a university, reads the email and opens it in Gmail with a personal link in it (`/join/<code>`, `app/community/invites.ts`). Whoever opens the link speaks for the university at once, because it was sent to an address from the university's own website. It works once, for 90 days, and needs no Google account, which matters in China: the person gets a key to come back with. Someone who already speaks for a university makes links for colleagues on `/manage/<place>`. Only codes made from links and keys are kept. Members of the community and the owner hear at the bell that the light is on.
- *Order.* Everyone can report a post. After three reports it is hidden until the owner decides at `/admin`; what a university writes stays up until then. The owner is the Google account whose email has the code in `app/community/people.ts`. The rules are at `/rules`, what is kept about people at `/privacy`.

Website: https://novara-academy.abduraimrahmonkulov0.workers.dev
Repository: https://github.com/rahmonkulov/Novara-academy

The repository must be accessible to judges. The owner must verify that access before submission.

## Stack and architecture

- React 19, TypeScript, Next.js App Router conventions hosted through Vinext and Vite.
- Cloudflare Workers serves the application and its server routes.
- OpenAI Responses API with the `web_search` tool. Default model: `gpt-5.5`, overridable with `OPENAI_MODEL` when the account has access to a compatible model.
- Zod validates profiles and AI reports.
- Tailwind CSS, Radix/shadcn components and Lucide icons provide general UI primitives. Inter and Schibsted Grotesk are bundled with their licenses (`public/fonts`).
- Browser localStorage keeps the profile, AI report and saved lists on the student's device (`app/profile-store.ts`). Only people with an account have My list on the server too.
- Optional Resend email delivery and Cloudflare D1 store temporary verification challenges and request limits.
- College Scorecard API (api.data.gov) behind `app/api/colleges/route.ts`, and OpenAlex behind `app/api/universities/route.ts`. Both use `app/server-cache.ts`: Worker memory, then Cloudflare's edge cache; one retry when the data service times out or fails; and, if it is still down, a copy up to a week old instead of an error. Pages retry once more on their own and offer "Try again". `app/colleges-lib.ts` and `app/world-lib.ts` hold the shared filter rules and data shaping.
- The product name, tagline and address are set once in `app/brand.ts`, the logo is drawn in `app/logo.tsx`. `public/share.jpg` is the picture that Telegram and other apps show next to a link.
- `app/site-header.tsx` and `app/site-footer.tsx` are the same on every page. `app/layout.tsx` sets the light or dark theme before the page is drawn.

`app/page.tsx` is the home page, with its parts in `app/home`. `app/fit/page.tsx` manages questionnaire, profile editing and demo views. `app/data.ts` holds the illustrative university catalogue, validation and demo ranking. `app/profile-controls.tsx` contains searchable selectors. `app/api/match/route.ts` handles AI research. `app/ai-results.tsx` displays sourced results. `app/api/email/route.ts` handles optional verification.

The browser calls the server. Only the server calls OpenAI or Resend. API secrets never belong in browser code or the repository.

## Local development

Use Node 22.16 or newer and the pnpm version declared in package.json.

```sh
pnpm install --frozen-lockfile
pnpm run dev
pnpm run typecheck
pnpm run test
pnpm run build
```

## Existing Cloudflare deployment

This repository stores the application inside `Novara-academy-cloudflare/novara-academy`.

| Setting | Value |
| --- | --- |
| Worker | novara-academy |
| Root directory | Novara-academy-cloudflare/novara-academy |
| Build command | pnpm run build |
| Deploy command | pnpm run deploy |
| Production branch | main |
| Build variable | NODE_VERSION=22.16.0 |

Live AI is paused: `LIVE_AI_ENABLED` is `false` in wrangler.json, and Git deployments reapply that value. The public AI endpoint has no per-user authentication or spending limit, so keep it off until the assessment is rebuilt with access codes and a daily cap. Visitors still get demo matching and the College Explorer. Keep the existing `OPENAI_API_KEY` secret in Cloudflare; never paste it into GitHub.

## College data key

The College Explorer needs a free College Scorecard key.

1. Sign up at https://api.data.gov/signup/ and copy the key from the confirmation email.
2. In Cloudflare, open Workers & Pages → `novara-academy` → Settings → Variables and Secrets, and add a **Secret** named `SCORECARD_API_KEY`.
3. Never commit the key. Without it the Worker falls back to `DEMO_KEY`, which allows only a handful of requests per hour, so the explorer will often show "busy".

## Deadlines: what to do every season

The dates are in three files, and `app/all-deadlines.ts` puts them together:

- `app/deadlines-data.ts`: US colleges, from Common App's official list ([requirements grid](https://content.commonapp.org/Files/ReqGrid.pdf), updated December 4, 2026). MIT is from its own page. In August, change `SEASON` and replace the rows with the new list.
- `app/admissions-data.ts`: the `dates` of the universities checked by hand. A new university also needs its short name, city and place on the map in `UNIVERSITIES` (`app/all-deadlines.ts`).
- `app/government-scholarships.ts`: `closes` of each scholarship.

**Do not take closing dates from the Common Data Set.** Its files are a year behind. In December 2026 the regular date was different at 22 of 102 colleges, and at 7 of them the file gave a day after the real one: Georgetown's file says January 10, Georgetown closes on January 1. So `app/season.ts` puts this season's date wherever the site shows a closing date from a file, and marks the old one.

## The night map

`public/lights.json` has 7,736 places with 24,450 universities and colleges from the open [ROR](https://ror.org) list (CC0, June 2026); `public/light-names.json` has their names and loads only when somebody points at the map. `app/home/night-map.tsx` draws them. The lights come on from the visitor's own time zone, and the map then shows the next closing dates one after another. For visitors who prefer less motion it stands still.

## Common Data Set explorer

73,715 answers to the 1,089 questions of the form, read from the official files in December 2026. 112 files are for 2025–26, three for 2024–25 (Boston College, Brown, Grinnell) and one for 2023–24 (Holy Cross).

**How the data was made.** Each college publishes its own file: 100 PDFs, 15 Excel files and one web page. Scripts written with AI assistance read the form fields, cells or page text and gave every answer the code of its question, such as `C.125`. Totals in the form were then used as a check. Four scanned files were read from pictures of the pages. Answers from PDFs keep their page number, and every answer has one of these marks:

| Mark | Meaning | Answers |
| --- | --- | --- |
| `e` | Read from a form field or an Excel cell | 31,946 |
| `v` | Read from the page, and the totals add up | 15,875 |
| `p` | Read from the page, with no total to check it against | 25,164 |
| `u` | Not clear in the file, or the file does not add up. Shown with a **?** | 730 |

`X.` codes are worked out from the answers, for example `X.intl_admit_rate` = admitted ÷ applied. 28 mistakes in the official files are shown next to the answers.

**Files.** `app/cds-data` holds the data and the table definitions (`schema.sql`). `app/cds-layout.ts` says where each question goes on the page, `app/cds-lib.ts` formats, filters and sorts, and `app/cds-store.ts` loads the database for `app/api/cds/route.ts`.

**Database.** The answers are served from the `DATA_DB` D1 database. Nobody has to run SQL: after a deploy with new data, the first visitors' requests copy the files into it, a few parts at a time. While that runs, the API answers 202 and the page asks again, which takes a few seconds once.

**To correct an answer:** change it in `answers-N.json`, and in `key-values.json` if its code is there too. Then change `version` in `manifest.json` to any new text, run `pnpm run test`, and deploy. The tests compare the files with each other.

**Limits.** The data does not update by itself; colleges publish a new file every year. Only a part of the UNC Chapel Hill and Wesleyan data is in. "International" means nonresidents, as in the form. Berea, Colby and Fordham had no recent file that could be read.

## Admissions and scholarships for every university

Hand-checked entries live in `app/admissions-data.ts`: HKUST, HKUST (Guangzhou), CUHK, CUHK-Shenzhen, HKU, CityUHK, CityUHK (Dongguan), BNBU, KAIST, SNU, Yonsei and Korea University. Each one says **how you apply** (the university's own website, the Common App, UCAS or a government portal), and the AI collects the same line for every other university. For any other university, its page offers **Find admissions & scholarships**:

1. `app/site-reader.ts` opens the university's official website (domain from OpenAlex), follows the links most likely to cover international undergraduate admissions, fees and scholarships, and keeps the useful text of up to 9 pages on that domain.
2. `app/ai-providers.ts` asks an AI to pull out tuition, fees, rounds, English and test requirements, and every scholarship marked automatic or separate application, using only that text. Providers are tried in order: **Gemini** (`GEMINI_API_KEY`, free key from aistudio.google.com), **Cloudflare Workers AI** (the `AI` binding: no key, 10,000 free Neurons a day), **Groq** (`GROQ_API_KEY`, free key), **OpenAI** (`OPENAI_API_KEY`, paid, and only when the `OPENAI_ENABLED` variable is `true`). Gemini tries Flash-Lite first, then Flash (it has a bigger free daily allowance and answers faster). Models can be changed with `GEMINI_MODEL`, `WORKERS_AI_MODEL`, `GROQ_MODEL` and `OPENAI_MODEL`.
3. `app/admissions-ai.ts` drops every link that is not on the official domain, rejects empty answers, and labels the result "Collected by AI" with the date.

Results are saved in the `DATA_DB` D1 database, so each university is researched once for everyone and refreshed after 120 days.

- Limits: `ADMISSIONS_DAILY_LIMIT` new universities a day in total (15 in `wrangler.json`) and 3 per visitor a day. A search that finds nothing waits six hours; an AI service error waits ten minutes. Set `ADMISSIONS_AI` to `off` in `wrangler.json` to stop new research; saved results still show.
- `DATA_DB` has no ID in `wrangler.json`: Wrangler created the `novara-data` database on the first deploy. Tables are created on first use.
- Websites that block automatic reading or build their pages only with JavaScript cannot be read; the page then says so.

### Campuses and government scholarships

- **Campuses** (`app/campuses.ts`): campuses that students apply to separately are separate pages, each with its own fee, tuition and scholarships, and each page compares them side by side: CUHK and CUHK-Shenzhen, HKUST and HKUST (Guangzhou), CityUHK and CityUHK (Dongguan), HKBU and BNBU. Add a group with the OpenAlex ID of each campus.
- **Government scholarships** (`app/government-scholarships.ts`): scholarships that pay tuition, living costs and more, checked by hand on official pages: GKS (South Korea), CSC (China), MEXT (Japan), Türkiye Bursları and Stipendium Hungaricum. They appear on every university page in that country and all together at `/scholarships`. Update amounts and dates each year.

## University data key (OpenAlex)

The University Explorer needs a free OpenAlex key. Without one, every Worker shares OpenAlex's tiny keyless daily budget, so lists and ranks fail most of the day.

1. Create a free account at https://openalex.org and copy the key from https://openalex.org/settings/api.
2. In Cloudflare, open Workers & Pages → `novara-academy` → Settings → Variables and Secrets, and add a **Secret** named `OPENALEX_API_KEY`.
3. Never commit the key. The free key includes $1 of usage per day (roughly a thousand list searches). Looking up one university by ID is free, and the Worker caches every answer, so this covers early traffic.

## Optional real email verification

Email is **not required** to obtain an assessment. When the service is unavailable, the UI hides the send-code controls and explains that users can continue. No fake code or success state is used.

To activate actual sending:

1. Configure a sender domain in Resend. The default test sender cannot deliver to arbitrary testers. Use a sender on a domain verified in your account.
2. In Cloudflare, create a D1 database named `novara-email`.
3. Run the SQL from `migrations/0001_email.sql` in that database's SQL console, or use Wrangler's D1 migration commands.
4. Add a D1 binding to this Worker with the exact variable name `EMAIL_DB` and select the database.
5. Add runtime Secret `RESEND_API_KEY` and runtime variable `EMAIL_FROM` with the authorized sender, e.g. `Novara Academy <admissions@your-verified-domain>`.
6. Keep the D1 binding in wrangler.json for subsequent Git deployments. Add a `d1_databases` array with `binding: "EMAIL_DB"`, `database_name: "novara-email"`, the actual `database_id`, and `migrations_dir: "migrations"`. Never invent the database ID.
7. Deploy and request a code to an address you control. Verify receipt, the six-digit code, and resend behavior.

The server stores HMAC hashes of emails and codes, not plain codes. Challenges expire after ten minutes and allow five guesses. Atomic SQL counters limit sends to one per email per minute, five per email per hour, and twenty per IP per hour. Successful verification deletes the challenge. Expired records are cleaned during subsequent sends. The API key is also the HMAC key, so rotating it invalidates outstanding challenges.

Verification confirms email ownership for the current UI session. It does not create a user account, authenticate requests, or send the assessment by email.

## Test scenario for judges

1. Open the website on desktop or mobile. Start a profile, or inspect the labeled example profile.
2. Search `United States` in Country of school and select it. Choose `Gap year / graduated` and enter the remaining school context.
3. Select up to three majors and enter valid scores or `N/A`.
4. Add AP Calculus BC with grade 5 and an A Level Mathematics grade from the selectors. Remove or complete any empty subject row.
5. Enter five activities (N/A is allowed), optional honors/essay, learning preferences, dream schools and budget. Accept the required consent.
6. Consent separately to AI processing and choose Generate my AI assessment. If the API is unavailable, the page reports the error and preserves the answers. Choose demo matching explicitly only to examine demo behavior.
7. Inspect at least three recommendations. Open official sources. Compare at least two universities and mark a roadmap action complete.
8. Choose Edit profile. Open Budget & destinations directly, change a value, then Save & review profile. Select Review & update results and generate a fresh assessment. Existing answers remain populated.
9. Test light and dark themes. The dark header blends the supplied logo into the background.
10. With email configured, request and verify a code. Without it, verify that assessment remains accessible.

## Validation and known limits

- The College Explorer update passed the unit tests (`pnpm run test`) and a syntax check, but it was written without installed dependencies, so its first full TypeScript check and production build run on Cloudflare. Check the build log after merging.
- The Common Data Set update passed the unit tests, the production build and a click-through of the built Worker with a local database. The marks described above say how each answer was read and checked; confirm important numbers in the official file.
- University Explorer limits: OpenAlex covers research institutions, so a few teaching-only colleges may be missing, and ranks by citations favour large research universities. Admissions and scholarship details exist only for universities checked by hand; other pages say so instead of guessing. Saved data lives in one browser on one device.
- College Explorer limits: US four-year colleges only. Colleges with fewer than 300 undergraduates are hidden unless the student searches by name. Scorecard figures can lag one to two years. The SAT middle 50% adds the two section ranges. The reach / target / likely guide uses only the SAT and the admission rate, and any college admitting under 15% is always a reach.
- Offline email integration tests execute real SQLite statements with a mocked delivery provider. They check verification, reuse, expired codes, attempt limits, resend limits, origin rejection and missing configuration.
- Profile tests verify country selection, gap year and structured qualification validation.
- A live OpenAI assessment and real email delivery have **not** been verified in this workspace. The owner must test the deployed account before claiming either works end to end.
- Browser visual testing of the updated deployment remains required. The local preview could not be reached from the provided browser environment.
- The initial catalogue contains 16 universities. Its major tags, costs, style labels and demo fit numbers are illustrative, not verified admission facts.
- Official-source presence checks establish traceability, not the truth of every generated claim. Human review is necessary, especially for programme eligibility, language, deadlines and aid.
- Full Support enrollment, payment, calendar reminders and cross-device user accounts are not connected.
- AP/A Level subject lists are curated choices, not a guarantee of complete exam-board coverage. Existing free-text qualification results remain readable.

## Team and use of AI

Project lead: Abduraim Rahmonqulov. Product direction, branding and feature requirements came from the project owner. Code, debugging and documentation were developed with AI coding assistance. Add any other registered team members and their actual roles before submission. Do not claim a fabricated team or development history.

## Sources and reusable components

- Supplied official `LOCUS_Hackathon_2026_Case_2_Admission_Journey.pdf` and hackathon regulations.
- Each university's official admissions URL appears in `app/data.ts`. Live reports return retrieved official sources.
- OpenAI Responses API: https://platform.openai.com/docs/api-reference/responses
- Resend sending API: https://resend.com/docs/api-reference/emails/send-email
- Cloudflare Workers and D1: https://developers.cloudflare.com/workers/ and https://developers.cloudflare.com/d1/
- Country display names use runtime CLDR/Intl data and ISO country codes.
- User-supplied Novara Academy logo. Inter font license: `public/fonts/LICENSE.txt`.
- Reusable React UI primitives and libraries are declared in package.json and pnpm-lock.yaml. FreshMatch was a user-supplied functional reference. Novara uses its own visual styling and implements its own code.

## Submission

Submit through aistartify.com with participation code **LOCUSCASE2**. Include the working product URL, accessible GitHub repository with actual history, this README/technical reference, a demo video no longer than three minutes and a PDF presentation no longer than eight slides. The official case lists the deadline as 19 September 2026, 12:00 Astana time. Final code belongs in main before the deadline. Do not fabricate commits or timestamps.
