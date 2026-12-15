# Results: back-test on the Tow Center data

Back-test on public data (Tow Center for Digital Journalism, AI search citation study, answers collected early 2025), not real users. Plan fixed before any run: `evidence/EVAL_PLAN.md` (commits deacee1, 51539bf). Checker frozen at commit 2a284a7 before the test slice was scored, once, on 2026-12-07.

Test slice: 14 of the 20 publishers (seed 20261207, `eval/split.json`), 850 answers that cite a link and carry a human Yes/No label for "Correct URL Cited?". Pages were read from the Internet Archive copy closest to 15 Feb 2025, else the live page.

| Measure | Says Who | AI tool's own confidence | AI model, no page opened |
|---|---|---|---|
| Coverage (answers it could check) | 829 of 850 (0.975, 95% 0.963 to 0.984) | | |
| Accuracy against the human label | 794 of 829 (0.958, 95% 0.942 to 0.969) | 323 of 829 (0.390, 95% 0.357 to 0.423) | 601 of 829 (0.725, 95% 0.694 to 0.754) |
| Recall of wrong citations | 558 of 569 (0.981, 95% 0.966 to 0.989) | | |
| Precision of "wrong" | 558 of 582 (0.959, 95% 0.939 to 0.972) | | |

Paired differences on the same 829 answers: Says Who minus the no-fetch model +0.233 (95% bootstrap 0.201 to 0.265); Says Who minus the tools' confidence +0.568 (95% 0.530 to 0.606).

Success rule (accuracy at least 0.85, recall at least 0.80, coverage at least 0.80, and the low end of the accuracy interval above both baselines): met.

Limits: historical answers from early 2025, not today's engines; pages read from archive copies where possible, so live sites may differ; 21 answers (2.5%) couldn't be checked; the labels are the Tow Center graders', and Says Who was tuned on the other 6 publishers' 332 answers.

Rerun (needs the decrypted CSV from github.com/TowCenter/genSearch-Part2; password in its README):

    cd web
    TOW_CSV=/path/GenAISearch_Data.csv npx tsx scripts/tow-replay.ts test
    TOW_CSV=/path/GenAISearch_Data.csv npx tsx --env-file=.env.local scripts/tow-nofetch.ts test   # needs an Anthropic key
    cd .. && python3 eval/score.py test
    python3 evidence/interval.py diff .kit/eval/tow-test-scored.csv says_who_right nofetch_right

## Rerun after the security hardening (2026-12-07)

After the test slice was scored, a security review led to changes in the checker (bounded quote matching, hidden page text removed before reading, pinned addresses; commit after 3555c79). Rerun on the same cached pages: coverage 829 of 850, accuracy 793 of 829 (0.957, 95% 0.940 to 0.968), recall of wrong citations 558 of 569, precision 558 of 583. One answer changed verdict. The frozen run above stays the reported result; this is the version that is live.

## Rerun after the reading fixes from real answers (2026-12-07)

Checking five fresh AI search answers for the first page turned up four reading mistakes, fixed with tests: a date without a year ("November 22") was read as 2001; a quoted person could be taken for the outlet; an outlet written with its initials in brackets ("Mortgage Professional America (MPA)") did not match its site; and quoted words in a headline, an article's own header or a visible summary line above the article were not searched. Rerun on the same cached pages: building slice 317 of 328 (unchanged), test slice coverage 829 of 850 and accuracy 793 of 829 (0.957, 95% 0.940 to 0.968, unchanged from the hardening rerun), recall of wrong citations 558 of 569, precision 558 of 583. The frozen run above stays the reported result.

## Break test: trying to make it call a right link wrong, or a wrong link right (2026-12-07)

Built from the forward test's 43 fresh articles whose original link is known (the feed's own link), 421 real, live links, each in a sentence crediting the outlet with words from the article:

- Right links, the ways engines and readers pass them around: the original; with ChatGPT search's tracking parameter; with a Google text fragment; over http without www; the outlet named in short form (CBS, BBC, ABC, PBS); a changed link the site redirects to the original. 196 cases: 184 held, 0 were called wrong (184 of 184, 95% interval 98.0% to 100%), 12 couldn't be verified.
- Wrong links that look like a citation of the article: the copy the engine really cited (Yahoo, AOL, US News and others); the outlet's homepage; the article's link with its last part changed (a dead page); another article from the same outlet; the right link credited to a different outlet; an Internet Archive copy. 225 cases: 204 were called wrong, 0 held (204 of 204, 95% interval 98.2% to 100%), 21 couldn't be verified.
- Couldn't verify: 33 of 421 (7.8%), 24 of them on one site that refuses automated visits (Politico).

A first run counted 8 wrong links as called right. All 8 were mistakes in building the cases, fixed before the run above: NPR and ABC News find articles by an ID and redirect a changed link to the original (so it is a right link; the script now follows the link and labels it by where it lands), and one quote was cut at "U.S." (quotes now have at least 8 words). The checker was not changed between the two runs.

Rerun (needs the forward test's sample and an Anthropic key; live sites change, so numbers can move):

    cd web && npx tsx --env-file=.env.local scripts/break-test.mts ../.kit/live/sample.jsonl ../.kit/eval/break.jsonl

## Second forward sample and the original-finder (2026-12-07)

Planned in evidence/EVAL_PLAN.md before the run. A second sample of fresh articles from the same 9 public feeds, none already in the first sample, asked the same way (`SAYS_WHO_LIVE_OUT=sample-2.jsonl`), with the checker frozen at commit 1555f2e. 46 answers, 45 with a link.

- The engine (an AI model with web search) cited the original article in 26 of 45 answers (0.58, 95% 0.43 to 0.71).
- Says Who checked 42 of 45 links and agreed with the known answer on 40 of 42 (0.95, 95% 0.84 to 0.99); it flagged 14 of 16 wrong citations (0.88, 95% 0.64 to 0.97). Both disagreements are links to another article from the same outlet that also carries the excerpt's words (a photo caption that ran in two ABC News stories; a CBS News story and its 60 Minutes piece).

The original-finder ("The original:" under a wrong link) was changed on the first sample's 8 wrong citations: it now follows the link the copy names as its own source (its canonical link, or the provider link Yahoo keeps in the page data) before searching, and keeps a candidate only when it is the same story on the right outlet. On that tuning set it went from 0 of 8 to 7 of 8 named correctly (the miss is on Politico, which refuses automated visits).

Held out, run through the whole check on the second sample's answers at 1555f2e: of the 4 citations Says Who called wrong, it named an original for 3, and all 3 were the article the excerpt came from (3 of 4, 95% 30% to 95%). The run also showed two problems, fixed afterwards with tests (commit ebef9e3): a link alone on a line after a label ("URL: https://...") was dropped, so 7 answers lost their citation; and a two-word quote let a search pick an unrelated page as "the original" once. After the fixes, on the same answers: 5 called wrong, 3 originals named, all 3 right, none wrong. Across both samples with the final code, 10 of 13 wrong citations got the right original (95% 50% to 92%) and no wrong original was named; this mixes tuning and held-out answers, so the held-out 3 of 4 is the number to quote.

Rerun (needs an Anthropic and a Tavily key; live sites change):

    cd web && npx tsx --env-file=.env.local scripts/original-hit.mts ../.kit/live/sample-2.jsonl
    python3 eval/score_live.py .kit/live/sample-2.jsonl

## Third forward sample, 15 Dec 2026 (planned before the run)

Measurement 3 in evidence/EVAL_PLAN.md, with its run note written and committed (d6f0cff) before the run. Fresh articles from the same 9 public feeds, published on or after 2026-12-14 00:00 UTC by their RSS date, none in the first two samples, 6 per feed, asked the same way of an AI model with web search (claude-sonnet-5-5), with the checker frozen at ccb2a46 (the commit that planned it). 46 answers, all with a link.

- The engine cited the original article in 26 of 46 answers (0.57, 95% 0.42 to 0.70).
- Says Who checked 44 of 46 links and agreed with the known answer on 42 of 44 (0.95, 95% 0.85 to 0.99). The planned pass line was a low end above 0.80: it passes. It flagged 17 of 18 wrong citations (0.94, 95% 0.74 to 0.99).
- The two disagreements: a right BBC News link called wrong because words the answer put in quotes were not on the page; and a CBS News link to another story from the same outlet that also carries the excerpt's words, the same kind of miss as in the second sample.

Rerun (needs an Anthropic key; live sites change, and excerpts stay local):

    git worktree add /tmp/fwd3 ccb2a46 && cd /tmp/fwd3 && git apply <this repo>/web/scripts/live-sample-3.patch
    # copy samples 1 and 2 into /tmp/fwd3/.kit/live so their articles are skipped, then
    cd web && npm ci && SAYS_WHO_LIVE_OUT=sample-3.jsonl npx tsx --env-file=.env.local scripts/live-sample.mts 6
    python3 <this repo>/eval/score_live.py ../.kit/live/sample-3.jsonl

## Real Google AI Overviews, read by the extension's extractor (2026-12-07)

Not planned in advance; it describes what the extension finds on today's Google, with no known answer. Six news questions typed into Google Search in a signed-in Chrome on 7 Dec 2026 (02:55 to 02:59 UTC), each showing an AI Overview: Roscoe's House of Chicken and Waffles closing, the LAX Skylink opening, Gadi Eisenkot forming a government, Chuck Schumer retiring, overnight stock trading hours, the Chagai mine attack. The extension's extractor (extension/extract.js) read each citation link and the sentence it sits in (62 in all; one YouTube link left out); the same checker the extension calls then checked each one.

- Checked 42 of 62; 20 couldn't be verified (New York Times 8, KTLA 4, Facebook 2, and one each from AP, Axios, The Hill, Politico, Times of Israel, Democrat and Chronicle refuse automated visits).
- 3 of the 42 credit an outlet the linked page isn't from. All three, checked by hand, are real: a sentence saying "The Guardian reports" links an NPR article; "According to Yashar and BBC coverage" links Deutsche Welle; "see the Los Angeles Times or KTLA" links NBC Los Angeles. Among the 21 checkable citations whose sentence names an outlet, that is 3 of 21.
- 39 hold. Without a known answer, "holds" means no check failed, not that a person confirmed it.

Two checker mistakes showed up on the first pass and were fixed with tests before the numbers above (commit 8858387): a sentence naming two outlets ("Al Jazeera and NPR report") was wrong when the link was one of them, and Yahoo's own article was called a copy. The extractor split "9:00 p.m. ET" into two sentences and glued news cards' headline, age and outlet together; fixed with tests (commit 97b9591) and the two affected pages read again. The Tow test slice is unchanged after these fixes (793 of 829).

Rerun on the saved citations (needs an Anthropic key; live sites change): `cd web && npx tsx --env-file=.env.local scripts/check-aio.mts ../.kit/aio ../.kit/eval/aio-checked.jsonl`. The saved Overview text stays local.

## DuckDuckGo Search Assist, read by the extension's extractor (2026-12-07)

Registered in evidence/EVAL_PLAN.md before any answer was read (commit ce28c0e). A second real engine that answers with no account: DuckDuckGo's Search Assist, asked the same six news questions as the Google sample on 7 Dec 2026 (03:18 to 03:19 UTC), each answer expanded in full ("More"). The extension's extractor read each citation link and its sentence: 21 citations. The same checker then checked each one.

- 4 of 21 link a copy, not the original (95% interval 7.7% to 40.0%). They are two pages, each cited by two sentences: a Yahoo page whose canonical link is a Democrat and Chronicle article, and an NBC Chicago page whose canonical link is NBC New York's version of the story. Checked by hand: both canonical links are as stated.
- 17 hold; none couldn't be verified. "Holds" means no check failed, not that a person confirmed it.
- The page doesn't back the sentence for 4 citations, by the checker's reading. Checked by hand for two: the sentence giving Schumer's reason ("friends' and relatives' experiences with retirement") is on neither page it cites (Yahoo, NBC Chicago); the Yahoo page gives other reasons. The other two (a Bossip page the checker read as headline only, a contractor's project page) are not hand-checked.
- This engine rarely names an outlet in its sentences, so the outlet check barely applies here; copies and support are what it shows.

Changes on the way, all with tests before the numbers above: the first read showed three extractor mistakes (a second chip's label read as sentence text, a heading and table cells glued into the sentence, DuckDuckGo's own "try asking Duck.ai" link counted as a citation), fixed in commit b637cef (test 739cec9) and all six answers read again before any check. The first check called The Independent's second domain (the-independent.com, same path, canonical on independent.co.uk) a copy; fixed in commit 8cd1b75 (test first). After the fix the Tow building slice is 317 of 328 and the test slice 793 of 829, and the Google Overview sample is unchanged (39 hold, 20 couldn't verify, 3 wrong outlet).

Rerun on the saved citations (needs an Anthropic key; live sites change): `cd web && npx tsx --env-file=.env.local scripts/check-aio.mts ../.kit/ddg ../.kit/eval/ddg-checked.jsonl`. The saved answer text stays local.
