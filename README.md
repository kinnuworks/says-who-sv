# Says Who

Says Who opens every source an AI answer cites and checks it against what the answer says. For a news link: is it the outlet named, the original article, a page that loads, and are the quoted words on it? For a paper (a DOI, arXiv or PubMed link): does the paper exist, and are the authors, year and title the answer gives the real ones?

Most citation checkers ask whether a page backs a sentence. Says Who first asks whether the link is the source the answer claims: the original article rather than a copy, a homepage or a dead page, the real paper rather than a DOI that doesn't exist. When it isn't, Says Who names the original article or the paper the sentence probably meant.

AI search tools put a small source chip next to each sentence, and a wrong chip looks exactly like a right one. Says Who opens the page behind each chip. Plain code decides whether the link is right; an AI model reads what each sentence claims about its source and whether the page backs it. In the Tow Center's study of eight AI search tools, the cited link pointed to the original article in only 350 of 1,600 answers.

![Says Who checking a real AI answer's news links, then a real answer's paper links: three DOIs that don't exist, two real papers that match](docs/core-loop.gif)

Live app: https://says-who-sv.vercel.app

Demo film (2 min): https://youtu.be/pB7hWdBm_v8

[![CI](https://github.com/kinnuworks/says-who-sv/actions/workflows/ci.yml/badge.svg)](https://github.com/kinnuworks/says-who-sv/actions/workflows/ci.yml) runs every unit test of the checker, the type check and the production build on each push.

## Try it in 30 seconds

1. Open the live app. The first screen shows a real AI search answer, already checked, and five more real answers you can switch to; "Papers: blue light and sleep" is one with DOI links. The line above each answer shows the server checking it again live, then how the live run compares with the stored check.
2. Press "Paste your own", paste an AI answer with its links or numbered sources, and press "Check the sources" to check it live.
3. Read each card: what the answer claimed, what the page shows, and why the link is right or wrong.

Chrome extension: load the `extension/` folder unpacked (chrome://extensions, Developer mode, Load unpacked), open an AI search answer, and click the Says Who button. Each cited link gets a badge in place.

Who it's for: a student writing an essay who asks an AI search tool or chatbot for sources and is about to cite them. When we asked two AI models for five sources with DOIs on each of 16 essay topics, 79 of the 160 DOIs didn't exist.

## What changed after each test

| Test | What it showed | What we changed | Before, then after |
|---|---|---|---|
| Five real AI search answers, 48 citations (7 Dec) | the pattern reader found the credited outlet in 3 of 48 | an AI model reads each sentence for the outlet and quoted words; code still makes every verdict | 3 of 48, then 27 of 48 |
| 44 fresh news excerpts given to an AI model with web search (7 Dec) | it linked 13 Yahoo copies; we named the original for 0 of 8 wrong citations | follow the copy's own source link, or search the outlet's site, and check the original the same way | 0 of 8, then 7 of 8 (3 of 4 on a held-out sample) |
| 285 citations built from 60 real papers (15 Dec) | 13 wrong citations missed, 11 of them with authors in Cyrillic, Chinese, Arabic or Vietnamese | names in any script, DOIs kept whole | 215 of 228 caught, then 232 of 232 on 60 new papers |
| 80 citations from two AI models on 8 essay topics (15 Dec) | every flag right, but 9 of 10 passes were unrelated papers | a sentence with no author or title must share the paper's topic words | right passes 1 of 10, then 4 of 7 on 8 new topics |
| The same AI answers' wrong paper citations (15 Dec) | a red card said what was wrong but not where to look | a wrong paper card names a paper by the same first author and year on the topic, from OpenAlex | 13 of 15 suggestions were the paper the sentence describes, on answers never used to build it |

## How it works

For each citation, Says Who:

1. finds the sentence the link belongs to and reads what it claims about its source (outlet, headline, date, quoted words);
2. opens the page (the live page, or the Internet Archive's copy when the live page is gone or refuses us, and says which);
3. reads the page's own publisher, headline, dates, canonical link and article text;
4. compares them: outlet against the page's site and publisher, quoted words exact or reworded or absent (with the closest words on the page), syndicated and republished copies, error pages, homepages;
5. asks an AI model whether the page backs the sentence, and accepts the answer only if the passage it quotes is really on the page.

Code makes the verdicts that must not guess: outlet, copy, dead link and quote. The AI model does the two jobs code can't: it reads the answer to find which outlet each sentence credits and which words it quotes, and it judges whether the page backs the sentence. In a back-test on public data (the five AI search answers on the first page, 6 and 7 Dec 2026), not real users, the model found the credited outlet in 27 of the 48 citations, checked by hand; the pattern reader that runs without it found 3 and took a quoted person for an outlet once.

Code: `web/src/lib/check/` (checker), `web/src/app/api/check/route.ts` (API), `extension/` (Chrome extension).

## Evidence

Evidence, stated plainly: no real users yet; it was built at two student hackathons in December 2026. Instead: a back-test on the Tow Center's AI search citation data against the AI tools' own confidence and an AI model that doesn't open the page, a forward test on today's AI search answers where the right article is known, our own break test of the main claim on 421 live links, and our own break test of the paper check on 290 citations built from real papers. Each one reruns from the repo with one command.

> Claim: In answers from two open-weight AI models asked for five sources with DOI links on each of 16 student essay topics, 79 of the 160 cited DOIs don't exist, and every citation Says Who flagged as wrong was confirmed wrong at doi.org.
> Evidence type: Real public system (the models' own answers; DOI registry, OpenAlex and Crossref records), not real users.
> Data: 16 topics in two rounds of 8, the second chosen after the first round's fix and held out; models openai/gpt-oss-120b and google/gemma-3-27b-it, 15 Dec 2026. Baseline: "the DOI resolves" passes 81 of 160.
> Result: 79 of 160 DOIs don't exist (49.4%, 95% interval 41.7% to 57.0%); flags confirmed 119 of 119 (96.9% to 100%).
> Rerun: `cd web && TOPICS=heldout npx tsx scripts/ai-references.mts out.jsonl` (and `TOPICS=round3`; needs a NEBIUS_API_KEY), then `python3 evidence/handcheck.py out.jsonl hand.json`. To recheck the stored answers without calling a model: `RECHECK=../evidence/ai-references-v3-round3.jsonl npx tsx scripts/ai-references.mts out.jsonl`. Limits: two open-weight models without web search; tools that search the web may cite real papers more often.

> Claim: Says Who agrees with the Tow Center's human graders on whether an AI answer's citation link is right in 794 of 829 answers it could check.
> Evidence type: Back-test on public data (Tow Center AI search citation study, 2025), not real users.
> Data: Tow Center for Digital Journalism, github.com/TowCenter/genSearch-Part2, no licence stated (used for research, excerpts never republished), answers collected in early 2025, 850 answers with a link from the 14 publishers held out while building. Baseline: the AI tools' own confidence scores 323 of 829 on the same answers; an AI model judging without opening the page scores 601 of 829.
> Result: accuracy 0.958 (95% interval 0.942 to 0.969); it flagged 558 of the 569 wrong citations.
> Rerun: the commands in `evidence/RESULTS.md`, checker frozen at commit 2a284a7. Limits: historical answers, archive copies of the pages, tuned on the other 6 publishers' 332 answers.

> Claim: on 44 fresh news excerpts, today's AI search model cited the original article in 22, and Says Who agreed with the known right answer in 38 of the 40 it could check.
> Evidence type: Back-test on public data (fresh articles from public news feeds, 7 Dec 2026), not real users.
> Data: 45 articles from 9 public RSS feeds, 7 Dec 2026, the Tow Center's question asked of an AI model with web search. Baseline: the article's own canonical link.
> Result: engine 22 of 44 (0.50, 95% interval 0.36 to 0.64); Says Who 38 of 40 (0.95, 95% interval 0.83 to 0.99). A second sample of 46 fresh articles, held out from all tuning: engine 26 of 45; Says Who 40 of 42 (0.95, 95% interval 0.84 to 0.99). A third sample on 15 Dec 2026, planned before the run with a pass line set in advance (the interval's low end above 0.80), of 46 articles published after 14 Dec and none in the first two, checker frozen at ccb2a46: engine 26 of 46; Says Who 42 of 44 (0.95, 95% interval 0.85 to 0.99), and it flagged 17 of 18 wrong citations.
> Rerun: `cd web && npx tsx --env-file=.env.local scripts/live-sample.mts 6 && python3 ../eval/score_live.py` at commit 3555c79. Limits: one engine, one day, 44 answers.

> Claim: in our own break test (we tried to make it fail) on 421 live links built from 43 fresh articles, Says Who called none of the 184 right links it could check wrong and none of the 204 wrong links it could check right.
> Evidence type: Our own break test (we tried to make it fail), not real users.
> Data: 43 articles from 9 public news feeds, 7 Dec 2026. Right links: the original, with a tracking parameter, with a text fragment, over http, with the outlet's short name, and a changed link the site redirects to the original. Wrong links: the copy an engine really cited, the homepage, a dead link, another article from the same outlet, the right link credited to another outlet, an Internet Archive copy.
> Result: right links held 184 of 184 (95% interval 98.0% to 100%); wrong links flagged 204 of 204 (95% interval 98.2% to 100%); 33 of 421 couldn't be verified, 24 of them on one site that blocks automated visits. The first run showed 8 breaks; all 8 were mistakes in building the cases (sites that redirect a changed link to the original, a one-word quote), fixed in the script with the checker unchanged.
> Rerun: `cd web && npx tsx --env-file=.env.local scripts/break-test.mts ../.kit/live/sample.jsonl ../.kit/eval/break.jsonl` at commit 8cc1e72. Limits: one day's articles, live sites change.

> Claim: in our own break test on paper links (we tried to make it fail), Says Who caught 232 of 232 wrong citations built from 60 real papers held out from all tuning, and kept 57 of 58 right ones.
> Evidence type: Our own break test (we tried to make it fail), not real users.
> Data: 60 works drawn from OpenAlex (seed 20261216, journal articles with a DOI), 15 Dec 2026; for each, one right citation and four wrong ones (year off by 2 to 5, another paper's first author, another paper's DOI, a DOI that does not exist); 2 works skipped because their record lacks an author or year; n = 290. Baseline: checking only that the DOI resolves, as most reference tools do.
> Result: wrong citations caught 232 of 232 (95% interval 98.4% to 100%); right citations kept 57 of 58 (95% interval 90.9% to 99.7%). The DOI-resolves check caught 58 of 232 (25.0%). The first version, on a different draw of 60 papers, caught 215 of 228 and called 3 of 57 right ones wrong; the misses were author names in non-Latin scripts and old DOIs with angle brackets, both fixed before the held-out run.
> Rerun: `cd web && SEED=20261216 npx tsx --env-file=.env.local scripts/scholar-break.mts ../evidence/scholar-break-v2-heldout.jsonl` at commit 1ec6f6c. Limits: sentences built from the records, not real AI answers; read by the pattern reader.

> Claim: on six real Google AI Overviews about the news (7 Dec 2026), the Says Who extension read 62 citations, checked 42, and found 3 that credit an outlet the linked page isn't from: "The Guardian reports" linking an NPR article, "Yashar and BBC coverage" linking Deutsche Welle, and "the Los Angeles Times or KTLA" linking NBC Los Angeles.
> Evidence type: Back-test on public data (six Google AI Overviews, 7 Dec 2026), not real users.
> Data: six news questions typed into Google Search; the extension's extractor read each citation and its sentence. Baseline: none, since there is no known answer; it describes what Says Who finds.
> Result: 3 of 42 checked citations (95% interval 2.5% to 19.0%), all three confirmed by hand; 20 of 62 couldn't be verified because those sites refuse automated visits.
> Rerun: `cd web && npx tsx --env-file=.env.local scripts/check-aio.mts ../.kit/aio ../.kit/eval/aio-checked.jsonl` at commit 8858387, after reading Overviews again (the saved Overview text isn't published). Limits: six questions on one day; "holds" there means no check failed, not that a person confirmed it.

> Claim: on six real DuckDuckGo Search Assist answers to the same six questions (7 Dec 2026, read with no account), the Says Who extension read 21 citations and found 4 that link a copy instead of the original: two cite a Yahoo copy of a Democrat and Chronicle article, two cite NBC Chicago's copy of an NBC New York story. Checked by hand, one sentence's claim (Schumer's friends' and relatives' retirements) appears on neither page it cites.
> Evidence type: Back-test on public data (six DuckDuckGo Search Assist answers, 7 Dec 2026), not real users.
> Data: the six questions from the Google sample, each answer expanded in full; the extension's extractor read each citation and its sentence. Baseline: none, since there is no known answer; it describes what Says Who finds.
> Result: 4 of 21 citations (95% interval 7.7% to 40.0%; two pages, each cited twice), all confirmed by hand; none couldn't be verified. The first pass also called The Independent's second domain a copy; that checker mistake was fixed with a test first, and the Tow test slice is unchanged (793 of 829).
> Rerun: `cd web && npx tsx --env-file=.env.local scripts/check-aio.mts ../.kit/ddg ../.kit/eval/ddg-checked.jsonl` at commit 8cd1b75, after reading the answers again (the saved answer text isn't published). Limits: six questions on one day; this engine rarely names an outlet in its sentences, so here Says Who mostly checks copies and support.

Limits, in numbers: zero real users; the back-test interval is 0.942 to 0.969 on answers from early 2025; the forward tests are 44, 45 and 46 answers from one engine, on 7 and 15 Dec; the break test is one day's articles. The next real test is a larger forward run across several engines; if Says Who's agreement with the known answer fell below 0.85 there, the claim above would not hold for today's engines.

## Check it yourself

- A live check saved as a signed receipt (the LA fires answer, 13 citations, checked 7 Dec 2026 02:16 UTC): https://says-who-sv.vercel.app/r/cVtCFebhRkKI
- Unit and browser tests: `./check.sh`
- Back-test results and rerun commands: `evidence/RESULTS.md`

## Run it yourself

```bash
cd web && npm install
cp .env.example .env.local   # set RECEIPT_SECRET to any long random string: openssl rand -hex 32
npm run build && npm start   # http://localhost:3000
npx vitest run               # unit tests
```

Only `RECEIPT_SECRET` is required. Without an AI model key the pattern reader is used and the support check is off, and each result says so.

## What we reused and what is new

Says Who was first built from 7 to 8 Dec 2026 for SLAY HACKS (news links, the Chrome extension, the Tow Center back-test, the forward tests and the news break test; commits up to cd68e2c). For the Silicon Valley Buildathon, from 15 Dec 2026, it gained the paper check (DOI, arXiv and PubMed links against the DOI registry, OpenAlex and Crossref), the paper break test, the real AI references test, the suggested paper for a wrong paper citation, a third forward test planned before its run, the "What changed after each test" section, the live re-check of each example on the first screen, CI on every push, and a fix for sentences that cite "et al." (commits from ccb2a46). Libraries: Next.js, @vercel/blob, Playwright and Vitest. Data: the Tow Center's genSearch data, OpenAlex and Crossref records. Solo entry: one person built all of it.

## What doesn't work yet

- Paper links are checked against the paper's record, not the publisher's page. A paper the DOI registry knows but OpenAlex and Crossref don't comes back as "couldn't verify".

- Sites that refuse automated visits and have no archived copy come back as "couldn't verify", never as wrong.
- The extension's finders for Google AI Overviews and DuckDuckGo's Search Assist read six real answers each on 7 Dec 2026 (62 and 21 citations) and are tested on those pages' structure. The Perplexity, ChatGPT search and Copilot finders are written but untested on real pages, because those engines need an account to answer; the generic finder and text selection work everywhere.
- Finding the original of a copy follows the link the copy names as its source, then searches the claimed outlet's site. On fresh answers held out from tuning it named the right original for 3 of 4 wrong citations (7 Dec 2026); it misses when the outlet refuses automated visits or the copy doesn't name its source.
- The rate limit lives in each server instance's memory, so the spend caps on the API keys set the hard limit.
