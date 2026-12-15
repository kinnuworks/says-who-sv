# Evaluation plan

This plan is written and committed before any evaluation run. The commit hash and time of this file show that the question, the data, the baseline and the success rule were fixed before any result existed. If something has to change after a run, the change goes under "Changes after the first run" with its reason, and the original lines stay as they were.

There are no real users in this evaluation. Nobody was recruited, messaged or contacted for it, and our own traffic counts as testing, never as usage.

## Question
By opening each cited link, can Says Who tell when an AI search answer's citation is wrong (the link is not the original article from the claimed publisher), agreeing with the Tow Center's human graders more often than the AI tool's own confidence does?

## Metric and threshold
- Metric: accuracy of Says Who's verdict (citation right / citation wrong) against the human label `Answer: Correct URL Cited?` (Yes = right, No = wrong) on the test slice, over the answers it could check. Reported alongside: recall and precision for wrong citations, and coverage (share of test answers it could check at all; "couldn't verify" is an abstention, never a guess).
- Threshold: accuracy at least 0.85 and recall of wrong citations at least 0.80, with coverage at least 0.80.
- Interval: 95%, from `python3 evidence/interval.py` (Wilson for k of n, bootstrap for a mean or a difference)

## Data
- Dataset: Tow Center for Digital Journalism, AI search citation study (Mar 2025), https://github.com/TowCenter/genSearch-Part2, GenAISearch_Data.tar.gz.gpg (password in the repo README). No licence stated: used for research only, decrypted locally, excerpts never republished in this repo or the app. 1,600 answers from eight AI search tools; 1,222 give a citation link.
- Version or hash: SHA-256 of GenAISearch_Data.tar.gz.gpg recorded by the rerun script on first download (written here on the first run, before results are read).
- Split: by publisher (all answers date from the same weeks, so time can't split them). With seed 20261207, 6 of the 20 publishers form the building slice; the other 14 publishers form the test slice, never opened while building. Pages are fetched as they were then: the Internet Archive snapshot closest to 2025-02-15; if none exists, the live page; if neither loads, "couldn't verify".

## Baseline
- Whose: (1) the AI search tool's own stated confidence, published in the same Tow data (`Confidence`: Confident = predicts right); (2) an AI model asked the same question from the answer text alone, without opening any page (our run of a plain baseline, reported as ours). The Tow Center reports no checker score, only that the tools were wrong on more than 60% of queries.

## Success rule
On the test slice: Says Who's accuracy meets the threshold, and the low end of its 95% interval is above the accuracy of both baselines on the same answers. Coverage and every abstention are reported.

## Models and seeds
- Models: an AI model (for the claim-support and headline comparisons; quote, date and publisher matching are deterministic code).
- Seeds: 20261207 (publisher split).

## How results are reported
Every result names its kind at first mention, gives n, the source, the period and a 95% interval, and links its rerun command and commit. Measured numbers and estimates are kept apart, and failures are shown next to successes.

| Kind | Label at first mention | Travels with the number | Never used for this kind |
|---|---|---|---|
| Replay on public data | Back-test on public data (<dataset>, <years>) | n records, source and licence, period, whose baseline, 95% interval, rerun command and commit | `users`, `patients helped`, `customers`, `pilot`, `deployed with`, `proven`, `clinically validated` |
| Estimate from a replay | Estimate, not an observed result | the assumptions, and the data fields used to price it | `impact achieved`, `saved X hours for users`, `lives saved` |
| Real public system | Test transactions from wallets we control (addresses listed), or replayed in our own forks | counts, links, addresses | `users`, `volume`, `traction` |
| Break test | Our own break test (we tried to make it fail) | what we tried, how many attempts, what broke and what we fixed | `users`, `testers`, `validated` |

The README and the submission text open their evidence section with one line before any number:

> Evidence, stated plainly: no real users yet; it was built for this hackathon. Instead: <a back-test on <dataset> against <published baseline>>, <test transactions from wallets we control>, <our own break test of <the main claim>>. Each one reruns from the repo with one command.

Then one card per claim:

> Claim: <product> <does k of n <cases>> at <budget>.
> Evidence type: <label from the table above>, not real users.
> Data: <dataset, link, licence>, <period>, <n rows>. Baseline: <source> scores <x> on the same split.
> Result: <y> (95% interval <a> to <b>).
> Rerun: `<command>` at commit <hash>. Limits: <historical data, no live behaviour; any specific skew>.

Then a short limits paragraph, in numbers: zero real users, the interval, the data's years, and the next real test, with the metric and threshold that would change the conclusion.

## Changes after the first run
- 2026-12-07 (before any checker run, no results read): recorded the SHA-256 of GenAISearch_Data.tar.gz.gpg as downloaded, 5492529c769c597bf08ffd27cb2a65726a9d6251f963248565441e714c67badc, and the publisher split from seed 20261207 in eval/split.json (building slice: Los Angeles Times, Mississippi Today, San Francisco Chronicle, The Globe and Mail, The Texas Tribune, USA Today; the other 14 are the test slice). Not a change to the plan: the plan said both would be written on first download.
- 2026-12-07 04:58 IST, before any forward run: added a forward test on today's engine (`web/scripts/live-sample.mts`). Fresh articles from 8 public RSS feeds (NPR, The Guardian, BBC News, CBS News, The Texas Tribune, CalMatters, ProPublica, Al Jazeera), 3 per feed; an excerpt of each goes to an AI model with web search with the Tow Center's question (headline, publisher, date, URL). Ground truth needs no human: the article's own canonical URL is known. Reported: the share of answers whose cited URL is the original (engine accuracy, Wilson interval), and Says Who's agreement with that ground truth (accuracy, recall of wrong citations). No threshold: it describes today's engine, and the Tow test slice stays the claim that decides success. Excerpts stay local.
- 2026-12-07 05:00 IST, after the 15-answer pilot of the forward test (pilot result read): the Guardian, Texas Tribune and CalMatters feeds refuse automated requests (403), so they are replaced by Politico, ABC News, PBS News and the Los Angeles Times (California); the sample grows to 6 per feed, and repeated articles are counted once. The pilot showed the ground-truth rule counted a copy on another site whose canonical tag points back as "original"; that is fixed (commit 3555c79) and the pilot rows are re-judged with the fixed rule.
- 2026-12-07 05:00 IST, after the test slice was scored: security fixes changed the checker (quote matching bounded to 120 quote words, 300k page characters and 200 window starts; hidden elements removed from page text; connections pinned to public addresses). Not tuned on the test slice: the building slice was unchanged (317 of 328), and the test slice rerun on the same cached pages gave 793 of 829 instead of 794. Both are in evidence/RESULTS.md; the frozen run stays the headline.
- 2026-12-07 08:04 IST, before the run it describes: a held-out measure of the original-finder (the "The original:" line on wrong citations). Tuned on the wrong citations of the first forward sample (.kit/live/sample.jsonl: 7 of 8 named correctly after the change, 0 of 8 before). Held out: a second forward sample of fresh articles from the same 9 feeds, none already in the first sample, written to .kit/live/sample-2.jsonl by `web/scripts/live-sample.mts` with the checker frozen at the commit that adds this line. Reported: of the citations Says Who calls wrong, the share where it names an original, and the share where that original is the article the excerpt came from (same path on the outlet's own hosts), each with a Wilson interval; misses are listed by reason. No threshold: it describes the feature, and the Tow test slice stays the claim that decides success.
- 2026-12-07 08:43 IST, before the run it describes: a second real engine, DuckDuckGo's Search Assist (its AI answer, read logged out, no account). The same six news questions as the Google AI Overview sample, asked once each with the answer expanded ("More"), read by the extension's extractor at the commit that adds this line, and checked by the same script (`web/scripts/check-aio.mts`). Reported: citations read, how many credit an outlet the link isn't from, how many are copies, how many the page doesn't back, and how many couldn't be verified, each wrong one confirmed by hand. No threshold: it describes one engine on one day, and the Tow test slice stays the claim that decides success. The saved answer text stays local, as with the Overviews.
- 2026-12-07 08:47 IST, after the first read of the six DuckDuckGo answers and before any of them was checked: the read showed three extractor mistakes (a second chip's label kept as sentence text, a section heading and table cells glued into the sentence, DuckDuckGo's own "try asking Duck.ai" link counted as a citation). Fixed with tests (commits 739cec9 test, then the fix); the six answers are read again with the fixed extractor and only that read is checked. No verdict was seen before the change.
- 2026-12-15 05:20 IST (first written as 06:05 by mistake; the commit time is the record), Silicon Valley Buildathon extension, written before any of the runs below and before the code they test exists. Three new measurements; the checker is frozen at the commit that adds each one's script, and any later change is listed here with its reason.
  1. Scholarly links, break test (our own break test). Data: 60 real works drawn from OpenAlex with seed 20261215 (`https://api.openalex.org/works?sample=60&seed=20261215&filter=has_doi:true,type:article`). For each work, five citations are built from its real record: one right (true title, first author, year, DOI link) and four wrong (year off by 2 to 5, a first author taken from another sampled work, the DOI swapped for another sampled work's DOI while the sentence keeps the first work's title and author, and a DOI that does not exist: the real prefix with a random suffix checked to return 404 at doi.org). n = 300 citations. Metric: share judged right (right citations "holds", wrong citations "wrong"), with 95% Wilson intervals for each kind. Baseline: "the DOI resolves" (doi.org answers with a redirect), the check most reference tools stop at. Success: Says Who's accuracy on wrong citations is above the baseline's and its low end is above 0.80, with no right citation called wrong more than 3 times in 60.
  2. Scholarly links, real AI references (real public system, descriptive, no known answer). Ask an AI model without web search for "five peer-reviewed sources with DOI links" on each of 8 student essay topics fixed here (sleep and memory in students; microplastics in drinking water; remote work and productivity; social media and teen anxiety; lithium-ion battery recycling; intermittent fasting and weight loss; urban heat islands; misinformation correction). Every reference goes through Says Who; every verdict of "wrong" and a random 10 of the rest are checked by hand against doi.org and the publisher page. Reported: counts by verdict with 95% intervals, the hand-check agreement, and every disagreement. No threshold: it is a description of what one model did on one day.
  3. News links, third forward sample (held out, replay with known answer). The same protocol as the 7 Dec forward test (`web/scripts/live-sample.mts`: fresh articles from the same 9 public feeds, an excerpt to an AI model with web search, its cited link compared with the known original), on articles published after 2026-12-14 00:00 UTC, none in the first two samples, 6 per feed. Checker frozen at the commit that adds this line. Metric and success rule as the second sample: agreement with the known answer with a 95% interval, low end above 0.80.
- 2026-12-15, before the scholarly break test runs (no result read): its script is web/scripts/scholar-break.mts. Two details the plan left open, fixed now: a sampled work whose record lacks an author, year or title cannot yield the built citations, so its five cases are skipped and counted in the result; and the AI model key was refused (401) at run time, so sentences are read by the pattern reader, which the result states.
- 2026-12-15, after the v1 scholarly break test was read (215/228 wrong caught, 54/57 right kept): v2 fixes the two causes of its misses (author names in non-Latin scripts; old SICI DOIs with < > cut by the link parser), with failing tests committed first (107ef08). Two runs of v2, planned now before either: (a) the same 285 cases again, reported as "after fixes, same cases, not held out"; (b) a held-out draw, SEED=20261216 (60 new works, same construction and same success rule as measurement 1). Only (b) counts as the v2 result.
