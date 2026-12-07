import styles from "./page.module.css";

// What a judge needs to trust a verdict: the method, the measured results (Evidence ledger, STATE.md) and the limits.
export function About() {
  return (
    <>
      <section aria-labelledby="how" className={styles.about}>
        <h2 id="how">How it checks</h2>
        <ol>
          <li>It pairs each sentence with the link the answer gives for it, inline or as a numbered source.</li>
          <li>It opens the link itself, following redirects. A dead link with an archived copy is read from the archive and still counted as dead.</li>
          <li>It compares the outlet the sentence names with the site and publisher on the page, and reads the page&apos;s canonical link and credit lines to tell the original article from a copy on another site.</li>
          <li>It looks for any quoted words on the page and says whether they are there exactly, altered or missing, with the closest passage.</li>
          <li>An AI model reads the page and says whether it backs the sentence. Its evidence has to be found word for word on the page, or the verdict is dropped and shown as unknown.</li>
          <li>For a link to a copy, it follows the link the copy names as its source, or searches the outlet's site, and shows an original only after running the same checks on it.</li>
        </ol>
      </section>
      <section aria-labelledby="well" className={styles.about}>
        <h2 id="well">How well it works</h2>
        <p>
          <strong>Back-test on public data (Tow Center AI search citation study, 2025), not real users.</strong> On 829 AI search answers it could check, from 14 publishers held out while it was built, Says Who agreed with the Tow Center&apos;s human graders on whether the cited link was right in 794 of 829 (0.958, 95% interval 0.942 to 0.969). The search tools&apos; own confidence got 323 of 829 right, and an AI model judging without opening the page got 601 of 829.
        </p>
        <p>
          <strong>Back-test on public data (fresh articles from public news feeds, 7 Dec 2026), not real users.</strong> For 44 articles from that day&apos;s news feeds, an AI model with web search cited the original article in 22. Says Who agreed with the known right answer in 38 of the 40 it could check. A second sample of 46 articles, kept out of all tuning: the model cited the original in 26 of 45, and Says Who agreed in 40 of 42.
        </p>
        <p>
          <strong>Back-test on public data (six Google AI Overviews, 7 Dec 2026), not real users.</strong> On six real Google AI Overviews about the news, the extension read 62 citations. Says Who checked 42 and found 3 that credit an outlet the link isn&apos;t from, such as &ldquo;The Guardian reports&rdquo; linking an NPR article. All three were confirmed by hand. It couldn&apos;t verify 20, on sites that block automated visits.
        </p>
        <p>
          <strong>Back-test on public data (six DuckDuckGo Search Assist answers, 7 Dec 2026), not real users.</strong> On DuckDuckGo&apos;s AI answers to the same six questions, the extension read 21 citations. Says Who found 4 that link a copy, not the original: a Yahoo copy of a Democrat and Chronicle article and NBC Chicago&apos;s copy of an NBC New York story, each cited twice. All four were confirmed by hand.
        </p>
        <p>
          <strong>Our own break test (we tried to make it fail), not real users.</strong> From 43 of those articles we built 421 live links: right links written the ways engines pass them around, and wrong links that look like the article (the copy an engine really cited, the homepage, a dead link, another article, the wrong outlet, an archive copy). It called none of the 184 right links it could check wrong, and none of the 204 wrong links it could check right. It couldn&apos;t verify 33, most of them on one site that blocks automated visits.
        </p>
        <p>
          <strong>Back-test on public data (the five AI search answers above, 6 and 7 Dec 2026), not real users.</strong> Across the 48 citations in those answers, the AI model found the outlet a sentence credits in 27, including two that only say &ldquo;It notes&rdquo; or &ldquo;The Fortune piece says&rdquo;. The pattern reader that runs without the model found 3, and took a quoted person for an outlet once. Every reading was checked by hand. Without the model, the outlet check would run on 3 of these 48 citations.
        </p>
      </section>
      <section aria-labelledby="limits" className={styles.about}>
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
