
// What a judge needs to trust a verdict: the method, what each test changed, the measured results
// (Evidence ledger, STATE.md) and the limits.
const CHANGES = [
  {
    date: "7 Dec",
    test: "on the 48 citations in five real AI search answers, which outlet does each sentence credit?",
    showed: "the pattern reader found the outlet in 3 of 48, and once took a quoted person for an outlet. With so few outlets read, the outlet check could hardly run.",
    changed: "an AI model now reads each sentence for the outlet it names and the words it quotes. It only reads; code still makes every verdict.",
    before: "3 of 48", after: "27 of 48", unit: "outlets found",
    result: "3 of 48 outlets found, then 27 of 48, all correct on a hand check.",
  },
  {
    date: "7 Dec",
    test: "an AI model with web search was given excerpts from 44 fresh news articles and asked for the source. It linked 13 Yahoo copies.",
    showed: "Says Who called the copies wrong but could name the original article for 0 of 8 wrong citations.",
    changed: "for a copy, it now follows the link the copy names as its source, or searches the outlet's site, and shows an original only after it passes the same checks.",
    before: "0 of 8", after: "7 of 8", unit: "originals named",
    result: "0 of 8 originals named, then 7 of 8. On a second sample kept out of the tuning, it named 3 of 4, each the right article.",
  },
  {
    date: "15 Dec",
    test: "285 citations built from 60 real papers: right ones, and wrong ones with the year off, another paper's first author, another paper's DOI, or a DOI that doesn't exist.",
    showed: "it caught 215 of 228 wrong citations. 11 of the 13 misses had authors written in Cyrillic, Chinese, Arabic or Vietnamese, which the reader skipped. The link reader also cut two real old DOIs at their angle brackets, so it called 3 of 57 right citations wrong.",
    changed: "author names in any script, and DOIs kept whole. The one false alarm left, a name written with a Unicode hyphen (Ben\u2010David), got its own fix.",
    before: "215 of 228", after: "232 of 232", unit: "wrong citations caught (the second on new papers held out)",
    result: "215 of 228 wrong citations caught, then 232 of 232 on 60 new papers held out, with 57 of 58 right ones kept.",
  },
  {
    date: "15 Dec",
    test: "two open-weight AI models were asked, without web search, for five sources with DOI links on each of 8 student essay topics. Says Who checked all 80 citations, and we then looked up every one it flagged, plus 10 it passed, at doi.org.",
    showed: "every one of its 55 flags was right: 39 DOIs didn't exist and 16 belonged to other papers. But 9 of the 10 it passed were real papers on unrelated topics. Their sentences named no author (one model wrote the prompt's \u201cAuthor et al.\u201d word for word), so only the year could be compared.",
    changed: "when a sentence names no author or title, the paper's title and abstract must now share the sentence's topic words. A card that passes this way says it matched on topic only.",
    before: "1 of 10", after: "4 of 7", unit: "passes that were the right paper",
    result: "on 8 new topics, 40 of 80 DOIs didn't exist and all 64 flags were right. Passes that were the right paper rose from 1 of 10 to 4 of 7. Topic words alone stay weak; the AI model's reading of the abstract is the real check.",
  },
  {
    date: "15 Dec",
    test: "the same AI answers' wrong paper citations: does the card help you find the right paper?",
    showed: "a red card said what was wrong, but a student still had to go hunting for the paper the sentence meant.",
    changed: "a wrong paper card now names a paper by the same first author and year, on the sentence's topic, found in OpenAlex. It says to check it before citing.",
    before: "", after: "13 of 15", unit: "suggestions right, on answers never used to build it",
    result: "on round 3's answers, 5 of 7 suggestions were the paper the sentence describes. On round 2's answers, never used to build it, 13 of 15.",
  },
];

export function About() {
  return (
    <>
      <section aria-labelledby="how" className="sw-about">
        <h2 id="how">How it checks</h2>
        <ol>
          <li>It pairs each sentence with the link the answer gives for it, inline or as a numbered source.</li>
          <li>It opens the link itself, following redirects. A dead link with an archived copy is read from the archive and still counted as dead.</li>
          <li>It compares the outlet the sentence names with the site and publisher on the page, and reads the page&apos;s canonical link and credit lines to tell the original article from a copy on another site.</li>
          <li>It looks for any quoted words on the page and says whether they are there exactly, altered or missing, with the closest passage.</li>
          <li>An AI model reads the page and says whether it backs the sentence. Its evidence has to be found word for word on the page, or the verdict is dropped and shown as unknown.</li>
          <li>For a link to a copy, it follows the link the copy names as its source, or searches the outlet's site, and shows an original only after running the same checks on it.</li>
          <li>For a link to a paper (a DOI, arXiv or PubMed link), it reads the paper&apos;s public record in the DOI registry, OpenAlex and Crossref, and checks that the paper exists and that the authors, year, title and journal the sentence gives match it.</li>
        </ol>
      </section>
      <section aria-labelledby="changed" className="sw-about">
        <h2 id="changed">What changed after each test</h2>
        <ol className="sw-changes">
          {CHANGES.map((c) => (
            <li key={c.test}>
              <span className="sw-changes__date">{c.date}</span>
              <p className="sw-changes__big">
                {c.before && <><span className="sw-changes__before">{c.before}</span><span className="sw-changes__arrow" aria-label="then">→</span></>}
                <span className="sw-changes__after">{c.after}</span>
                <span className="sw-changes__unit">{c.unit}</span>
              </p>
              <p><strong>Test:</strong> {c.test}</p>
              <p><strong>It showed:</strong> {c.showed}</p>
              <p><strong>What we changed:</strong> {c.changed}</p>
              <p><strong>Before and after:</strong> {c.result}</p>
            </li>
          ))}
        </ol>
      </section>
      <section aria-labelledby="well" className="sw-about">
        <h2 id="well">How well it works</h2>
        <p>
          <strong>Back-test on public data (Tow Center AI search citation study, 2025), not real users.</strong> On 829 AI search answers it could check, from 14 publishers held out while it was built, Says Who agreed with the Tow Center&apos;s human graders on whether the cited link was right in 794 of 829 (0.958, 95% interval 0.942 to 0.969). The search tools&apos; own confidence got 323 of 829 right, and an AI model judging without opening the page got 601 of 829.
        </p>
        <p>
          <strong>Back-test on public data (fresh articles from public news feeds, 7 Dec 2026), not real users.</strong> For 44 articles from that day&apos;s news feeds, an AI model with web search cited the original article in 22. Says Who agreed with the known right answer in 38 of the 40 it could check. A second sample of 46 articles, kept out of all tuning: the model cited the original in 26 of 45, and Says Who agreed in 40 of 42. A third sample on 15 Dec, planned before the run with its pass line set in advance: 46 articles published after 14 Dec, the model cited the original in 26 of 46, and Says Who agreed in 42 of 44 (95% interval 0.85 to 0.99).
        </p>
        <p>
          <strong>Back-test on public data (six Google AI Overviews, 7 Dec 2026), not real users.</strong> On six real Google AI Overviews about the news, the extension read 62 citations. Says Who checked 42 and found 3 that credit an outlet the link isn&apos;t from, such as &ldquo;The Guardian reports&rdquo; linking an NPR article. All three were confirmed by hand. It couldn&apos;t verify 20, on sites that block automated visits.
        </p>
        <p>
          <strong>Back-test on public data (six DuckDuckGo Search Assist answers, 7 Dec 2026), not real users.</strong> On DuckDuckGo&apos;s AI answers to the same six questions, the extension read 21 citations. Says Who found 4 that link a copy, not the original: a Yahoo copy of a Democrat and Chronicle article and NBC Chicago&apos;s copy of an NBC New York story, each cited twice. All four were confirmed by hand.
        </p>
        <p>
          <strong>Our own break test on paper links (we tried to make it fail), not real users.</strong> From 60 real papers drawn at random from OpenAlex, set aside before the last change, we built 290 citations: right ones, and wrong ones with the year off, another paper&apos;s first author, another paper&apos;s DOI, or a DOI that doesn&apos;t exist. Says Who caught 232 of 232 wrong citations (95% interval 98.4% to 100%) and kept 57 of 58 right ones. Checking only that the DOI resolves catches 58 of 232.
        </p>
        <p>
          <strong>Real AI models we called, 15 Dec 2026, not real users.</strong> We asked two open-weight AI models, without web search, for five sources with DOI links on each of 16 student essay topics. Of the 160 citations, 79 had a DOI that doesn&apos;t exist (39 of 80 in the first round, 40 of 80 in the second). Says Who flagged all of them, and every flag we looked up at doi.org was right.
        </p>
        <p>
          <strong>Our own break test (we tried to make it fail), not real users.</strong> From 43 of those articles we built 421 live links: right links written the ways engines pass them around, and wrong links that look like the article (the copy an engine really cited, the homepage, a dead link, another article, the wrong outlet, an archive copy). It called none of the 184 right links it could check wrong, and none of the 204 wrong links it could check right. It couldn&apos;t verify 33, most of them on one site that blocks automated visits.
        </p>
        <p>
          <strong>Back-test on public data (the five AI search answers above, 6 and 7 Dec 2026), not real users.</strong> Across the 48 citations in those answers, the AI model found the outlet a sentence credits in 27, including two that only say &ldquo;It notes&rdquo; or &ldquo;The Fortune piece says&rdquo;. The pattern reader that runs without the model found 3, and took a quoted person for an outlet once. Every reading was checked by hand. Without the model, the outlet check would run on 3 of these 48 citations.
        </p>
      </section>
      <section aria-labelledby="limits" className="sw-about">
        <h2 id="limits">Limits and responsible use</h2>
        <ul>
          <li>It has no real users yet. It was built for a hackathon, and the numbers above are tests on public data.</li>
          <li>A site that blocks automated visits and has no archived copy comes back as &ldquo;couldn&apos;t verify&rdquo;, never as wrong.</li>
          <li>Code makes the verdicts that must not guess: outlet, copy, dead link and quote. The AI model does the two jobs code can&apos;t. It reads the answer to find which outlet each sentence credits and which words it quotes, and it judges whether the page backs the sentence, a verdict marked &ldquo;AI model&rdquo; on each card. If the model can&apos;t be reached, the result says so.</li>
          <li>Your pasted answer is not saved. A check is stored only when you press Share, and only checks this server signed can be shared.</li>
        </ul>
      </section>
    </>
  );
}
