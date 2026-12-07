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
