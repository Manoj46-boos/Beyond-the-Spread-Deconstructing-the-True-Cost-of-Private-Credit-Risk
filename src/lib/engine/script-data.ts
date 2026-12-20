/**
 * THE SCRIPT — "Beyond the Spread: Deconstructing the True Cost of
 * Private Credit Risk". The complete production script, structured as
 * chapters → beats. Every beat carries the verbatim narration from
 * Private_Credit_Script_Production.docx (VISUAL/DIRECTION notes and [SXX]
 * source markers are stage direction, never read aloud) plus the on-screen
 * scene the docx's visual directions call for.
 */

export interface BeatSpec {
  /** Voiceover text (verbatim from the production script) */
  vo: string;
  /** ms of silence after this beat */
  pauseAfter?: number;
  /** scene props; `sceneKey` groups consecutive beats into one continuous scene */
  scene: { type: string; sceneKey: string; [k: string]: unknown };
  /** per-beat vocal direction → TTS rate/pitch offsets */
  voStyle?: 'calm' | 'neutral' | 'urgent' | 'reveal' | 'quote';
  /** F20 (Visual Quality Review): the TTS voice override the pipeline's
   *  segment builder reads — optional; the default voice applies when
   *  unset. Declared here so the type matches the pipeline's usage. */
  voice?: string;
  /** duck the BGM to near-silence just before this beat's payoff line */
  dropOut?: boolean;
}

export interface ChapterSpec {
  id: string;
  title: string;
  beats: BeatSpec[];
}

// R2 (Premium Visual Audit — THE RETENTION CUT): an OPT-IN ~16-minute
// assembly (the audit's retention quantum: a 16-minute video at a healthy
// AVD beats the 27.6-minute master on watch time AND completion). The film
// keeps its full 27.6-minute master by default (the Kaggle/HF contract:
// same video length); `buildTimeline(m, fps, { cut: true })` — or
// `kaggle-render --cut` — skips the beats below and every downstream
// timing (chapter cards, captions, scene caps) re-derives automatically.
// The list is the value-ranked drop set: the hook chapter, every chapter
// opener, every bigText statement, the covenant compare, the waterfall
// cushion, the checklist's first four questions, the comment prompt and
// the end screen are protected; the drop set is the repeat-run
// continuations, quote-host beats and second-tier reprises. Includes the
// audit's named drops: '5-4' (the sparse S14 rail), '2-2' (loanTicket
// reprise), '10-8' (chainFlow reprise), '10-4' (checklist cap at 4).
export const CUT_DROP_BEATS = new Set([
  '1-3', '1-5', '1-7', '1-9',
  '2-1', '2-2', '2-3', '2-5', '2-6',
  '3-2', '3-3', '3-6', '3-9',
  '4-1', '4-2', '4-6',
  '5-1', '5-2', '5-4', '5-6', '5-7', '5-9',
  '6-2', '6-4', '6-5', '6-7',
  '7-1', '7-2', '7-4', '7-6',
  '8-1', '8-2', '8-4',
  '9-2', '9-3', '9-4',
  '10-1', '10-2', '10-3', '10-4', '10-5', '10-6', '10-8', '10-10',
]);

const P = (type: string, sceneKey: string, props: Record<string, unknown> = {}) => ({
  type,
  sceneKey,
  ...props,
});

export const SCRIPT: ChapterSpec[] = [
  // ─────────────────────────────────────────────────────────────────────────────
  {
    id: 'ch1',
    title: 'The yield and the gate',
    beats: [
      {
        vo: "In June 2026, investors in Blackstone's flagship private-credit fund asked to redeem shares equal to roughly ten percent of the fund. The fund agreed to repurchase five percent.",
        pauseAfter: 700,
        voStyle: 'urgent',
        scene: P('letterReveal', 'c1-letter', {
          // REVIEW FIX (F1 — THE 21.6s STAGING): the `opening: true` cap
          // exemption is retired — the letter's choreography now runs on the
          // RUN clock (sceneT), so the 12s cap re-splits the cold open at
          // its sentence seams and the mid-film pattern break arrives
          // WITHOUT replaying the crash/shock build.
          mode: 'gate',
          big: '10%',
          sub: 'of shares: redemption requests, June 2026',
          cap: 'BCRED investor letter · June 2026',
          // MG-3 (Visual Quality Review round 2 — ONE FACT, ONE FORM): the
          // gate's repurchase fact printed as '5%' here and '5.0%' on the
          // letter strips — the same number styled two ways invites a
          // 'different numbers?' misread. Every site now carries '5.0%'.
          stamp: { text: '5.0%', label: 'the fund agreed to repurchase', tone: 'gold' },
        }),
      },
      {
        vo: 'A few months later, its shareholder letter reported a 9.2 percent annualized distribution rate for Class I shares.',
        pauseAfter: 700,
        scene: P('letterReveal', 'c1-letter', {
          mode: 'distribution',
          big: '9.2%',
          sub: 'annualized distribution rate · Class I shares',
          cap: 'Q3 shareholder letter',
        }),
      },
      {
        vo: 'Those two facts are not a contradiction. And understanding why is more useful than deciding, from those numbers alone, that private credit is either safe or broken.',
        pauseAfter: 650,
        voStyle: 'reveal',
        scene: P('bigText', 'c1-not-contradiction', {
          lines: ['TWO NUMBERS.', 'TWO QUESTIONS.'],
          sub: 'not a contradiction — two different questions',
          tone: 'gold',
          // U6 (audit R4 — STATEMENTS CARRY THEIR EVIDENCE): the lower band
          // carries the beat's own data strip — the film's stated numbers,
          // never invented. 10% requested vs 5% repurchased (c1-letter).
          // U-3: the pair reads as magnitudes — the micro-bar chart.
          dotPayoff: { total: 10, gold: 5, label: 'BCRED June 2026: 10% requested — 5% repurchased', kind: 'bars', bars: [{ label: 'requested', v: 10 }, { label: 'repurchased', v: 5 }] },
        }),
      },
      {
        vo: "One number describes cash being distributed. The other describes how much capital the fund agreed to return at a particular exit window. Neither tells you, by itself, whether the underlying borrowers will ultimately repay their loans.",
        pauseAfter: 650,
        scene: P('statCards', 'c1-two-numbers', {
          // PART-3 R1 (F-04/U-1): the presenter enters the data rooms —
          // every data scene group stages the slot host with a CONTACT
          // target on the scene's hero object (point/hold), the benchmark
          // the genre is judged on.
          hostSlot: 'right', hostTarget: [1452, 470],
          cards: [
            { big: '9.2%', label: 'cash being distributed', tone: 'up' },
            { big: '5.0%', label: 'capital returned at one exit window', tone: 'gold' },
          ],
          caption: 'neither answers: will the borrowers repay?',
        }),
      },
      {
        vo: 'This is where a lot of the private-credit debate goes wrong.',
        pauseAfter: 550,
        scene: P('host', 'c1-host', { hostChips: [{ big: '10% / 5%', label: 'requested vs repurchased', tone: 'gold' }], stance: 'center', carryBig: '9.2% · 5.0%' }),
      },
      {
        vo: 'The sales pitch compresses everything into one attractive word: yield. The alarmist version compresses everything into another word: collapse.',
        pauseAfter: 650,
        scene: P('stampCard', 'c1-words', {
          stamp: 'YIELD / COLLAPSE',
          kicker: 'THE PITCH FILE',
          tone: 'gold',
          sub: 'two compressions of one answer — both wrong',
        }),
      },
      {
        vo: "But a loan portfolio, a fund and an investor's liquidity are three different layers. They can deteriorate together. They can also move quite differently.",
        pauseAfter: 650,
        scene: P('chainFlow', 'c1-chain', {
          mode: 'layers',
          title: 'PRIVATE CREDIT — FOLLOW THE MONEY',
          hostSlot: 'right', hostX: 1470, hostRig: 1.4, hostTarget: [1398, 600],
          // U-5b (verdict report — ONE RECURRING PROP PER FAMILY): the
          // banker carries his satchel on the money-chain runs — he visibly
          // carries the chain he narrates. Inherited by the whole scene
          // group through slotPropsFor.
          hostBriefcase: true,
          nodes: ['Borrower', 'Loan', 'Fund', 'Investor'],
          highlight: -1,
        }),
      },
      {
        vo: "So we're going to follow the money through all three. Where does the borrower's interest payment come from? What protects the lender when the business weakens? When does an accounting default become a permanent loss? And when can a fund keep paying income while an investor cannot get all of their capital back?",
        pauseAfter: 700,
        voStyle: 'calm',
        scene: P('chainFlow', 'c1-chain', { mode: 'layers', title: '', nodes: ['Borrower', 'Loan', 'Fund', 'Investor'], highlight: 1, hostSlot: 'right', hostX: 1690, hostRig: 1.4, hostTarget: [1530, 600] }),
      },
      {
        vo: 'By the end, you should be able to look past the headline yield and identify what you are actually being paid to own.',
        pauseAfter: 800,
        dropOut: true,
        voStyle: 'reveal',
        scene: P('chainFlow', 'c1-chain', { mode: 'layers', title: '', nodes: ['Borrower', 'Loan', 'Fund', 'Investor'], highlight: 3, hostSlot: 'right', hostX: 1690, hostRig: 1.4, hostTarget: [1530, 600] }),
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────────
  {
    id: 'ch2',
    title: 'Why sophisticated investors want it',
    beats: [
      {
        vo: "Family offices do not need to be told that a higher number is attractive. The more interesting question is why this particular source of income has become difficult to ignore.",
        pauseAfter: 600,
        scene: P('host', 'c2-host', { hostChips: [{ big: '48%', label: 'Campden/RBC priority: liquidity', tone: 'up' }, { big: 'HIGH', label: 'sub-IG share of the book', tone: 'gold' }], stance: 'left' }),
      },
      {
        vo: "Campden Wealth and RBC's 2025 North American family-office research described private credit as attractive because sub-investment-grade borrowers were prepared to offer high nominal interest rates. In that same survey, improving liquidity was a primary investment objective for 48 percent of respondents.",
        pauseAfter: 650,
        // REVIEW U6.3 (THE LATE-FILM VOCABULARY): converted from statCards
        // to statVersus — the presenter grips the 48% claim, then WALKS the
        // center lane to brace the comparison. VO, timing and numbers
        // unchanged (the film's length is preserved).
        scene: P('statVersus', 'c2-survey', {
          kicker: 'Campden Wealth · RBC 2025 · North America',
          cards: [
            { big: '48%', label: 'primary objective: improving liquidity', tone: 'gold' },
            { big: 'HIGH', label: 'nominal rates on sub-investment-grade credit', tone: 'up' },
          ],
          caption: 'the tension: more income, while still wanting access',
        }),
      },
      {
        vo: 'That is the tension worth investigating: more income, while still wanting access to capital.',
        pauseAfter: 600,
        voStyle: 'reveal',
        scene: P('bigText', 'c2-tension', {
          lines: ['MORE INCOME,', 'STILL WANTING ACCESS'],
          sub: 'the family-office tension',
          tone: 'up',
        }),
      },
      {
        vo: 'Private credit is broader than direct lending. It can include asset-backed finance, distressed debt, special situations and other privately negotiated credit. This video concentrates on the core corporate direct-lending model: a non-bank lender originates a loan, often to a middle-market company, and holds it rather than distributing it through the broadly syndicated loan market.',
        pauseAfter: 650,
        voStyle: 'calm',
        scene: P('chipsRow', 'c2-scope', {
          title: 'The universe — and this video\u2019s focus',
          railLabel: 'THE UNIVERSE',
          hostSlot: 'right', hostX: 1690, hostRig: 1.4, hostTarget: [1530, 600],
          chips: ['asset-backed finance', 'distressed debt', 'special situations'],
          focus: 'CORPORATE DIRECT LENDING',
          focusSub: 'a non-bank lender originates · and holds the loan',
        }),
      },
      {
        vo: 'The economic case is real.',
        pauseAfter: 500,
        scene: P('loanTicket', 'c2-ticket', { mode: 'intro', title: 'Simplified loan structure', hostSlot: 'right', hostX: 1650, hostRig: 1.4, hostHand: 'fist', hostTarget: [1505, 500] }),
      },
      {
        vo: 'A company may pay more because it wants a customized financing, a smaller lender group, confidentiality or greater certainty that the money will be available when a transaction closes. A private lender can sometimes provide those things more efficiently than a bank or a syndicated-loan process.',
        pauseAfter: 650,
        scene: P('loanTicket', 'c2-ticket', {
          mode: 'why',
          title: 'Simplified loan structure',
          rows: ['customized financing', 'smaller lender group', 'confidentiality', 'certainty of close'],
        }),
      },
      {
        vo: 'For the investor, the attraction can include contractual income, negotiated protections and exposure to borrowers that are difficult to access through ordinary public-market funds.',
        pauseAfter: 600,
        scene: P('chipsRow', 'c2-investor', {
          title: 'What the investor can buy',
          railLabel: 'THE INVESTOR\u2019S SIDE',
          hostSlot: 'right', hostX: 1300, hostRig: 1.4, hostTarget: [1180, 455],
          chips: ['contractual income', 'negotiated protections', 'hard-to-access borrowers'],
        }),
      },
      {
        vo: 'That is not a marketing invention. It is a genuine financing service.',
        pauseAfter: 550,
        scene: P('host', 'c2-host2', { hostChips: [{ big: '8.6%', label: 'illustrative all-in coupon', tone: 'gold' }], stance: 'center' }),
      },
      {
        vo: "But the borrower's reasons for paying more are also the investor's reasons for demanding more.",
        pauseAfter: 600,
        voStyle: 'reveal',
        scene: P('bigText', 'c2-premium', {
          lines: ['THE PREMIUM IS', 'PAYMENT FOR RISK'],
          sub: 'not evidence of free money',
          tone: 'gold',
        }),
      },
      {
        vo: 'The premium is not evidence that the lender has discovered free money. It is evidence that someone is willing to pay for a particular kind of capital—and that the capital is accepting risks, constraints or work that another lender may not want.',
        pauseAfter: 750,
        dropOut: true,
        scene: P('host', 'c2-host3', { hostChips: [{ big: 'SOFR+spread', label: 'the premium pays a service', tone: 'up' }], stance: 'center' }),
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────────
  {
    id: 'ch3',
    title: 'Follow one interest payment',
    beats: [
      {
        vo: 'Strip away the fund branding, and a typical floating-rate direct loan starts with a reference rate—often SOFR in the US—plus a negotiated credit spread. There may also be a reference-rate floor and original issue discount or upfront fees.',
        pauseAfter: 650,
        voStyle: 'calm',
        scene: P('loanTicket', 'c3-ticket', {
          mode: 'build',
          title: 'Simplified loan structure',
          hostSlot: 'right', hostX: 1650, hostRig: 1.4, hostHand: 'fist', hostTarget: [1505, 500],
          rows: ['reference rate · SOFR', 'credit spread', 'floor', 'fees / OID'],
        }),
      },
      {
        vo: "The reference rate is not the manager's investment skill. It is the short-term interest-rate environment passing through the loan.",
        pauseAfter: 600,
        scene: P('loanTicket', 'c3-ticket', { mode: 'ref', title: 'Simplified loan structure', highlight: 0, hostSlot: 'right', hostX: 1650, hostRig: 1.4, hostHand: 'fist', hostTarget: [1505, 500] }),
      },
      {
        vo: 'The spread is compensation for the particular financing: credit risk, structure, complexity, limited liquidity and the balance of supply and demand for lending capital.',
        pauseAfter: 600,
        scene: P('loanTicket', 'c3-ticket', { mode: 'spread', hostSlot: 'right', hostX: 1650, hostRig: 1.4, hostHand: 'fist', hostTarget: [1505, 500], title: 'Simplified loan structure', highlight: 1 }),
      },
      {
        vo: 'These are economic explanations of the pricing. They are not separate bonuses that can simply be added together without double-counting.',
        pauseAfter: 550,
        scene: P('host', 'c3-host', { hostChips: [{ big: 'SOFR + spread', label: 'reference + compensation', tone: 'up' }], stance: 'center' }),
      },
      {
        vo: 'Now follow the payment upstream. A business sells a product or service. It pays employees, suppliers, rent and operating costs. It funds necessary investment and working capital. What remains helps service debt.',
        pauseAfter: 650,
        scene: P('upstreamFlow', 'c3-upstream', { mode: 'ops', highlight: 0, title: 'Follow the payment upstream', hostSlot: 'left', hostX: 230, hostRig: 1.5, hostTarget: [275, 562], hostBriefcase: true }),
      },
      {
        vo: 'That is the ultimate source of sustainable cash interest: the borrower\u2019s ability to generate cash.',
        pauseAfter: 600,
        voStyle: 'reveal',
        scene: P('upstreamFlow', 'c3-upstream', { mode: 'ops', highlight: 1, title: '', hostSlot: 'left', hostX: 230, hostRig: 1.5, hostTarget: [635, 562] }),
      },
      {
        vo: 'If the loan pays in cash, the fund receives that cash. The fund then pays its own financing costs, management fees and other expenses. What remains can support distributions and changes in the investor\u2019s net asset value.',
        pauseAfter: 650,
        scene: P('upstreamFlow', 'c3-upstream', { mode: 'ops', highlight: 2, title: '', hostSlot: 'left', hostX: 230, hostRig: 1.5, hostTarget: [995, 562] }),
      },
      {
        vo: 'This is why distribution yield and total return are not interchangeable.',
        pauseAfter: 600,
        dropOut: true,
        scene: P('bigText', 'c3-scorecard', {
          lines: ['DISTRIBUTION ≠', 'TOTAL RETURN'],
          sub: 'cash paid out · vs · what remains is worth',
          tone: 'gold',
        }),
      },
      {
        vo: 'A distribution is cash paid out. Total return also reflects changes in the value of what remains. A fund can distribute income while its asset values fall. That does not automatically mean the distribution is artificial—but it does mean the distribution alone is an incomplete scorecard.',
        pauseAfter: 650,
        scene: P('statCards', 'c3-score', {
          cards: [
            { big: 'CASH', label: 'a distribution is money paid out', tone: 'up' },
            { big: 'VALUE', label: 'total return also moves with what remains', tone: 'gold' },
          ],
          caption: 'a distribution alone is an incomplete scorecard',
          // F-16 (audit): the beat shipped a 60%-empty frame — two cards on
          // a void with no subject. The slot host enters beside the row
          // (U-02 centers the row beside his envelope) and points at the
          // lead card.
          hostSlot: 'right', hostX: 1600, hostRig: 1.45, hostTarget: [505, 430],
        }),
      },
      {
        vo: 'And a floating-rate loan does not remove interest-rate risk from the system. It transfers much of the immediate rate-reset exposure from the lender to the borrower.',
        pauseAfter: 600,
        scene: P('seesaw', 'c3-seesaw', { mode: 'intro', title: 'Floating rate: the risk moves', hostSlot: 'left', hostX: 380, hostHand: 'fist', hostTarget: [548, 556] }),
      },
      {
        vo: 'When the reference rate rises, the lender\u2019s contractual coupon can rise. The borrower\u2019s cash interest bill rises too.',
        pauseAfter: 600,
        scene: P('seesaw', 'c3-seesaw', { mode: 'rise', title: '', hostSlot: 'left', hostX: 380, hostHand: 'fist', hostTarget: [548, 556], hostReact: { atMs: 1400, pose: 'leanIn' } }),
      },
      {
        vo: 'So the feature that can protect the investor\u2019s income can also weaken the company producing that income.',
        pauseAfter: 600,
        voStyle: 'reveal',
        scene: P('seesaw', 'c3-seesaw', { mode: 'strain', title: '', hostSlot: 'left', hostX: 380, hostHand: 'fist', hostTarget: [548, 556], hostReact: { atMs: 1200, pose: 'serious' } }),
      },
      {
        vo: 'That is the first break point: the coupon becomes too expensive for the business.',
        pauseAfter: 750,
        dropOut: true,
        scene: P('bigText', 'c3-break1', {
          // PART-3 R8 (F-15): the shipped headline was a misspelled word
          // run through a .replace() hack — it rendered as a non-word on a
          // payoff card. Correct English that keeps the seesaw metaphor
          // the beat acts out.
          lines: ['BREAK POINT 1', 'WHEN THE COUPON TILTS'],
          sub: 'the coupon becomes too expensive for the business',
          tone: 'down',
          // F-06 (Visual Quality Review — THE BREAK-POINT MICRO-IMAGE): every
          // BREAK POINT card stages the break it names — this chapter's own
          // Campden/RBC figure (48 percent liquidity objective, line ~188).
          dotPayoff: { total: 100, gold: 48, label: '48% of family offices name liquidity as the primary objective — Campden/RBC 2025' },
        }),
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────────
  {
    id: 'ch4',
    title: 'Default is not the same as loss',
    beats: [
      {
        vo: "Now let's separate three ideas that are routinely merged in headlines. A default is a contractual or classification event. A realized loss is capital that is not recovered. A redemption limit is a restriction on getting money out of a fund. They are related. They are not synonyms.",
        pauseAfter: 700,
        scene: P('bigText', 'c4-distinction', {
          lines: ['DEFAULT ≠ LOSS ≠ GATE'],
          sub: 'a contractual event · capital not recovered · a restriction on exit',
          tone: 'gold',
          // U6: the three-way split the narration enumerates — three dots,
          // all gold (the beat's own count).
          dotPayoff: { total: 3, gold: 3, label: 'three different events — headlines merge them into one' },
        }),
      },
      {
        vo: 'Consider a deliberately simple, hypothetical portfolio: one hundred equal loans, each with one unit of principal and a ten percent annual cash coupon.',
        pauseAfter: 600,
        voStyle: 'calm',
        scene: P('defaultGrid', 'c4-grid', {
          mode: 'build',
          title: 'ILLUSTRATION — NOT A FORECAST',
          hostSlot: 'left', hostX: 170, hostRig: 1.45, hostTarget: [258, 525],
          count: 100, defaults: 0, recovery: 60,
          // U-11 (F-17): the build frame shows the model's zero-default
          // baseline (100 loans × 10% coupon = 10.0 units; 0 defaults →
          // 0 destroyed; 10.0 pre-expense) so the counter column is
          // populated from the first second instead of leaving the right
          // half empty for ~10s. Derived from the model, not invented.
          counters: [
            { big: '10.0', label: 'interest at zero defaults', tone: 'up' },
            { big: '0.0', label: 'principal destroyed', tone: 'down' },
            { big: '10.0', label: 'pre-expense result', tone: 'gold' },
          ],
        }),
      },
      {
        vo: 'Assume six borrowers default at the end of the year, pay no interest that year, and return sixty percent of principal. The other ninety-four pay interest and repay principal at par.',
        pauseAfter: 650,
        scene: P('defaultGrid', 'c4-grid', { mode: 'defaults', title: '', count: 100, defaults: 6, recovery: 60,
          // U-11 (F-17): the defaults beat's model state IS the count beat's
          // arithmetic (6 defaults × 0.4 loss = 2.4 destroyed; 94 × 0.1 =
          // 9.4 interest; 7.0 net) — the counters ride along so the right
          // column never empties while the red stamps pop on the left.
          counters: [
            { big: '9.4', label: 'interest collected', tone: 'up' },
            { big: '−2.4', label: 'principal destroyed', tone: 'down' },
            { big: '7.0', label: 'pre-expense result', tone: 'gold' },
          ] }),
      },
      {
        vo: 'The performing loans generate 9.4 units of interest. The defaults destroy 2.4 units of principal. Before fund expenses, financing costs and taxes, that leaves seven units of net income and principal change.',
        pauseAfter: 650,
        scene: P('defaultGrid', 'c4-grid', {
          mode: 'count', title: '', count: 100, defaults: 6, recovery: 60,
          counters: [
            { big: '9.4', label: 'interest collected', tone: 'up' },
            { big: '−2.4', label: 'principal destroyed', tone: 'down' },
            { big: '7.0', label: 'pre-expense result', tone: 'gold' },
          ],
        }),
      },
      {
        vo: 'Now keep the six defaults but reduce recovery from sixty percent to forty. The principal loss rises from 2.4 to 3.6. The pre-expense result falls to 5.8.',
        pauseAfter: 650,
        scene: P('defaultGrid', 'c4-grid', {
          mode: 'recovery', title: '', count: 100, defaults: 6, recovery: 40,
          counters: [
            { big: '9.4', label: 'interest collected', tone: 'up' },
            { big: '−3.6', label: 'principal destroyed', tone: 'down' },
            { big: '5.8', label: 'pre-expense result', tone: 'gold' },
          ],
        }),
      },
      {
        vo: 'Same default count. Different economic outcome.',
        pauseAfter: 650,
        dropOut: true,
        voStyle: 'reveal',
        scene: P('stampCard', 'c4-same', {
          stamp: 'SAME DEFAULTS',
          kicker: 'THE 100-LOAN MODEL',
          tone: 'gold',
          sub: 'different economic outcome — recovery decides',
        }),
      },
      {
        vo: "This is not a forecast or a model of any actual fund. It ignores timing, reinvestment, leverage and the possibility of repeated defaults. Its only purpose is to show why default frequency without recovery assumptions is an incomplete risk measure.",
        pauseAfter: 600,
        scene: P('host', 'c4-host', { hostChips: [{ big: '9.4', label: 'defaults per 100 loans', tone: 'down' }, { big: '60%', label: 'recovery on default', tone: 'gold' }], stance: 'left', note: 'ILLUSTRATION — NOT A FORECAST' }),
      },
      {
        vo: "The real data make the same point more carefully. Fitch's October 2026 US private-credit default measure was 6.2 percent over the trailing twelve months. But within its default events, interest deferrals and newly introduced payment-in-kind accounted for 49 percent; stressed maturity extensions for 38 percent. Uncured payment defaults were eight percent.",
        pauseAfter: 650,
        scene: P('defaultMix', 'c4-mix', {
          // A6: the host at 780 stood ON the hero numeral's right glyph
          // (the numeral spans ~172-710 at W*0.215). 920 keeps the body
          // clear (envelope 755-1085) and the fingertip still lands on the
          // numeral's edge zone.
          hostSlot: 'right', hostX: 920, hostRig: 1.5, hostTarget: [665, 520],
          total: '6.2%',
          totalLabel: 'Fitch · US private credit · TTM Oct 2026',
          bars: [
            { label: 'deferrals + new PIK', pct: 49, tone: 'gold' },
            { label: 'stressed maturity extensions', pct: 38, tone: 'up' },
            { label: 'uncured payment defaults', pct: 8, tone: 'down' },
          ],
        }),
      },
      {
        vo: "Proskauer's Q3 2026 index, which tracks a different set of US senior-secured and unitranche loans, reported 2.41 percent. These numbers are not interchangeable estimates of one universal default rate. Their samples, periods and definitions differ.",
        pauseAfter: 650,
        scene: P('statCards', 'c4-indexes', {
          hostSlot: 'right', hostTarget: [1452, 470],
          kicker: 'two indexes · two definitions',
          cards: [
            { big: '6.2%', label: 'Fitch · incl. PIK + extensions', tone: 'gold' },
            { big: '2.41%', label: 'Proskauer · senior secured + unitranche', tone: 'up' },
          ],
          caption: 'not interchangeable estimates of one universal rate',
        }),
      },
      {
        vo: 'A payment-in-kind amendment can be recognition of genuine weakness. It can also preserve a viable business by temporarily reducing its cash burden. Fitch has explicitly noted that lender concessions can increase measured defaults while sometimes supporting better eventual outcomes.',
        pauseAfter: 600,
        scene: P('host', 'c4-host2', { hostChips: [{ big: '6.2% / 2.41%', label: 'two indexes, two definitions', tone: 'down' }], stance: 'center', carryBig: '6.2% / 2.41%' }),
      },
      {
        vo: "The correct question is not simply: 'Did it default?'",
        pauseAfter: 500,
        voStyle: 'reveal',
        dropOut: true,
        scene: P('bigText', 'c4-question', {
          lines: ['“DID IT DEFAULT?”', 'IS THE WRONG QUESTION'],
          sub: 'what changed · what did the lender receive · how much cash comes back?',
          tone: 'gold',
          // U-12 (audit F-06): the dot field the statement DESCRIBES — the
          // film's own 6.2% default rate, six defaults in the 100-loan pool.
          dotPayoff: { total: 100, gold: 6, label: 'of every 100 loans — the default the question asks about' },
        }),
      },
      {
        vo: "It is: 'What changed, what did the lender receive in exchange, and how much cash is ultimately expected back?'",
        pauseAfter: 750,
        scene: P('bigText', 'c4-question', {
          lines: ['WHAT CHANGED?', 'WHAT CAME BACK?'],
          sub: 'the exchange · and the cash ultimately expected',
          tone: 'gold',
        }),
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────────
  {
    id: 'ch5',
    title: 'Senior secured is protection, not immunity',
    beats: [
      {
        vo: 'The strongest part of the bullish case is often the structure. Many corporate direct loans are senior secured. In broad terms, that gives the lender a higher-priority claim than junior debt and equity, supported by collateral or enterprise value.',
        pauseAfter: 650,
        voStyle: 'calm',
        scene: P('capWaterfall', 'c5-waterfall', {
          mode: 'build', hostSlot: 'right', hostX: 1540, hostRig: 1.45, hostHand: 'fist', hostTarget: [1408, 557],
          title: 'The capital-structure waterfall',
          layers: ['First lien', 'Other secured claims', 'Junior debt', 'Equity'],
          highlight: 0,
        }),
      },
      {
        vo: 'A substantial equity cushion can absorb deterioration before the lender\u2019s claim is impaired. A lender with control rights may be able to intervene, negotiate and preserve value rather than wait for a disorderly collapse.',
        pauseAfter: 600,
        scene: P('capWaterfall', 'c5-waterfall', { mode: 'cushion', title: '', layers: ['First lien', 'Other secured claims', 'Junior debt', 'Equity'], highlight: 3, hostSlot: 'right', hostX: 1540, hostRig: 1.45, hostHand: 'fist', hostTarget: [1408, 557] }),
      },
      {
        vo: 'That matters. Seniority and security should not be dismissed because they are frequently used in marketing.',
        pauseAfter: 550,
        scene: P('host', 'c5-host', { hostChips: [{ big: '8 / 11', label: 'liquidation recoveries < 25%', tone: 'down' }, { big: '22 / 53', label: 'recovered near par', tone: 'up' }], stance: 'left' }),
      },
      {
        vo: "But 'senior secured' is not a guarantee of full repayment.",
        pauseAfter: 600,
        dropOut: true,
        voStyle: 'reveal',
        scene: P('bigText', 'c5-not-guarantee', {
          lines: ['SENIOR SECURED', '≠ FULL REPAYMENT'],
          sub: 'priority depends on the documents and the collateral — not the label',
          tone: 'down',
          // U-12: the statement's own evidence — 22 of 53 defaulting issuers
          // recovered near par (the c5-dispersion data, on the statement).
          dotPayoff: { total: 53, gold: 22, label: 'of 53 defaulting issuers recovered near par' },
        }),
      },
      {
        vo: "The collateral may be worth less than assumed. The business may depend on intangible assets that lose value quickly. Other claims may have priority. A unitranche loan can contain different economic priorities among lenders, so the single 'first lien' label may hide a more complex waterfall. And a first-lien claim on a severely impaired business is still a claim on a severely impaired business.",
        pauseAfter: 700,
        scene: P('capWaterfall', 'c5-waterfall', { mode: 'risks', title: '', layers: ['First lien', 'Other secured claims', 'Junior debt', 'Equity'], highlight: -1, hostSlot: 'right', hostX: 1540, hostRig: 1.45, hostHand: 'fist', hostTarget: [1408, 557] }),
      },
      {
        vo: "Fitch's analysis of its 2024 privately monitored ratings portfolio illustrates the dispersion. In eight of eleven bankruptcy or liquidation cases, estimated first-lien recoveries were below 25 percent. But across all 53 defaulting issuers—including restructurings and refinancings—it assessed 22 cases as near-par recoveries.",
        pauseAfter: 700,
        scene: P('statCards', 'c5-dispersion', {
          hostSlot: 'right', hostTarget: [1452, 470],
          kicker: 'Fitch · 2024 privately monitored ratings · exit path matters',
          cards: [
            { big: '8 / 11', label: 'bankruptcy or liquidation: first-lien recoveries below 25%', tone: 'down' },
            { big: '22 / 53', label: 'all defaulting issuers: near-par recoveries', tone: 'up' },
          ],
          caption: 'a negotiated restructuring and a liquidation are different exits',
        }),
      },
      {
        vo: 'That is a small, selected dataset, not a market-wide recovery forecast. It nevertheless shows why the exit path matters: a negotiated restructuring and a liquidation can produce very different results.',
        pauseAfter: 600,
        scene: P('host', 'c5-host2', { hostChips: [{ big: '30 / 100', label: 'assumed future savings', tone: 'down' }], stance: 'center' }),
      },
      {
        vo: "So the second break point is not merely that a borrower gets into trouble. It is that the lender's protection turns out to be weaker, or the recoverable value smaller, than the underwriting assumed.",
        pauseAfter: 750,
        dropOut: true,
        scene: P('bigText', 'c5-break2', {
          lines: ['BREAK POINT 2', 'WEAKER THAN ASSUMED'],
          sub: 'the protection — or the recoverable value — disappoints the underwriting',
          tone: 'down',
          // U6: recoveries disperse — 22 of 53 defaulted issuers recovered
          // near par (Fitch 2024, stated in the film's own dispersion beat).
          dotPayoff: { total: 53, gold: 22, label: 'of 53 defaulted issuers recovered near par — outcomes disperse' },
        }),
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────────
  {
    id: 'ch6',
    title: 'The covenant is the early-warning system',
    beats: [
      {
        vo: 'A covenant is not collateral. It is a contractual rule or trigger. A financial maintenance covenant might require leverage to stay below a specified level, tested regularly. Breaching it does not mean the lender automatically confiscates the company. It can give the lender rights to demand information, renegotiate terms, require support or pursue remedies.',
        pauseAfter: 700,
        voStyle: 'calm',
        scene: P('covenantClock', 'c6-clock', {
          mode: 'build',
          title: 'Conceptual — not a guaranteed sequence',
          mode2: 'maintenance',
          // S7/U-2 (presence law): the covenant room gets its presenter — the
          // scene shortens the lane track so the host's target stays certified.
          hostSlot: 'right', hostX: 1700, hostRig: 1.45, hostHand: 'fist', hostTarget: [1500, 470],
        }),
      },
      {
        vo: 'The value is often timing. A useful covenant can bring the lender to the table before the borrower runs out of cash. A weak covenant can leave the lender waiting while the problem becomes more expensive.',
        pauseAfter: 650,
        scene: P('covenantClock', 'c6-clock', { mode: 'run', title: '', mode2: 'compare', hostSlot: 'right', hostX: 1700, hostRig: 1.45, hostHand: 'fist', hostTarget: [1500, 470] }),
      },
      {
        vo: 'This is where competition can change the economics of private credit without changing the headline yield very much.',
        pauseAfter: 550,
        scene: P('host', 'c6-host', { hostChips: [{ big: '3mo', label: 'maintenance head-start', tone: 'up' }], stance: 'left' }),
      },
      {
        vo: "Proskauer's proprietary 2025 deal data found that covenant-lite structures reached 48 percent of transactions with borrower EBITDA above fifty million dollars, versus ten percent in 2023. That is a law firm's deal sample—not a census—and the pattern is concentrated in larger borrowers.",
        pauseAfter: 650,
        scene: P('covLiteShift', 'c6-covlite', {
          // U-REVIEW F3.3: the 1300 seat left the frame's right 40% empty
          // (13:00) — the presenter now occupies that void and the pointing
          // arm still reaches the bars' read edge.
          hostSlot: 'right', hostX: 1620, hostRig: 1.5, hostTarget: [1050, 480],
          bars: [
            { label: '2023', pct: 10, tone: 'up' },
            { label: '2025', pct: 48, tone: 'gold' },
          ],
          caption: 'cov-lite share · Proskauer 2025 deal data · loans >$50m EBITDA',
        }),
      },
      {
        vo: 'A springing covenant may be tested only when a revolving facility is sufficiently drawn. That can be appropriate for a particular financing. But it is not the same as a quarterly leverage test on the whole business.',
        pauseAfter: 600,
        scene: P('chipsRow', 'c6-springing', {
          title: 'Springing is not quarterly',
          railLabel: 'THE CLAUSE',
          // U-REVIEW F3.3 (13:00 — THE EMPTY RIGHT HALF): the 1030 seat
          // left the frame's right 40% bare. The presenter moves to the
          // right aisle, fingertip still on the chips' read edge.
          hostSlot: 'right', hostX: 1480, hostRig: 1.4, hostHand: 'fist', hostTarget: [1120, 470],
          spring: true,
          chips: ['tested only when the RCF is drawn', 'vs a quarterly leverage test on the whole business'],
        }),
      },
      {
        vo: 'Then there is the denominator. Suppose a borrower reports one hundred of adjusted EBITDA and five hundred of debt. Headline leverage is five times.',
        pauseAfter: 600,
        // (no slot host: the fraction + result + the phantom-earnings note
        // fill the center column and the note runs under every standing
        // slot — a presenter would plate both. The seam event carries the
        // content cadence here.)
        scene: P('leverageMath', 'c6-leverage', { mode: 'headline', title: 'The denominator question', hostSlot: 'right', hostX: 1500, hostRig: 1.45, hostHand: 'fist', hostTarget: [1250, 560] }),
      },
      {
        vo: 'If thirty of those earnings are assumed future savings rather than current operating earnings, a lender asking a more conservative question might compare the same debt with eighty. That is 6.25 times.',
        pauseAfter: 650,
        voStyle: 'reveal',
        scene: P('leverageMath', 'c6-leverage', { mode: 'adjusted', title: '', hostSlot: 'right', hostX: 1500, hostRig: 1.45, hostHand: 'fist', hostTarget: [1250, 560] }),
      },
      {
        vo: 'This is an illustration, not an allegation about a named company. Some adjustments are legitimate. The issue is whether projected improvements arrive—and whether the covenant gives the lender room to act when they do not.',
        pauseAfter: 600,
        scene: P('host', 'c6-host2', { hostChips: [{ big: '5.0x / 6.25x', label: 'before vs adjusted EBITDA', tone: 'down' }], stance: 'center', note: 'ILLUSTRATION — NOT AN ALLEGATION' }),
      },
      {
        vo: 'Proskauer also describes increasing flexibility around payment-in-kind interest. A PIK toggle lets a borrower add some or all of the interest to debt rather than pay it in cash. The lender may receive additional principal, fees or interest-on-interest in exchange.',
        pauseAfter: 650,
        scene: P('pikToggle', 'c6-pik', { mode: 'toggle', title: 'The PIK toggle', hostSlot: 'left', hostX: 340, hostRig: 1.4, hostHand: 'fist', hostTarget: [540, 470] }),
      },
      {
        vo: 'That can be useful liquidity management. It can also increase the amount that must eventually be repaid.',
        pauseAfter: 550,
        scene: P('pikToggle', 'c6-pik', { mode: 'grow', title: '', hostSlot: null }),
      },
      {
        vo: 'A rising loan balance is not the same thing as a rising cash payment.',
        pauseAfter: 650,
        dropOut: true,
        voStyle: 'reveal',
        scene: P('stampCard', 'c6-balance', {
          stamp: 'NOT CASH YET',
          kicker: 'THE PIK TRAP',
          tone: 'down',
          sub: 'a rising balance is not a rising cash payment',
        }),
      },
      {
        vo: "So the third break point is contractual: the investor still owns a loan, but the loan's protections, cash content or priority may no longer be what the original label suggests.",
        pauseAfter: 750,
        scene: P('bigText', 'c6-break3', {
          lines: ['BREAK POINT 3', 'THE LABEL FADES'],
          sub: 'the protections, cash content or priority drift from the original label',
          tone: 'down',
          // F-06: this chapter's own Proskauer figure (cov-lite 10% → 48%).
          dotPayoff: { total: 100, gold: 48, label: 'cov-lite share of deals >$50m EBITDA: 10% (2023) → 48% (2025) — Proskauer 2025' },
        }),
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────────
  {
    id: 'ch7',
    title: 'When the financial statements are the risk',
    beats: [
      {
        vo: 'The next risk is more fundamental. Underwriting can model a recession. It can negotiate a covenant. It can discount a valuation. It cannot reliably protect a lender against deliberately false collateral information.',
        pauseAfter: 700,
        voStyle: 'urgent',
        dropOut: true,
        scene: P('bigText', 'c7-fundamental', {
          lines: ['FALSE COLLATERAL', 'BREAKS MODELS'],
          sub: 'no covenant prices deliberate deception',
          tone: 'down',
          // PART-2 FIX (F-14 — THE SPARSE STATEMENT): the film's scariest
          // claim shipped on its emptiest frame (lower-left third bare
          // navy, verified ~885s). The statement now carries the film's own
          // alleged pair as its payoff field — the two numbers the chapter
          // is about, drawn by the certified clip-proof payoff renderer.
          dotPayoff: {
            total: 11, gold: 0, kind: 'bars', totalDisp: 'in total ≈$11bn alleged',
            label: 'the alleged register — charged, not convicted',
            bars: [
              { label: 'First Brands — alleged', v: 9, disp: '$9bn+' },
              { label: 'Tricolor — alleged', v: 1.9, disp: '$1.9bn' },
            ],
          },
        }),
      },
      {
        vo: "In January 2026, US prosecutors charged First Brands' founder Patrick James and former executive Edward James with fraud-related offenses. The allegations included inflated invoices, double- and triple-pledged collateral and misleading financial statements. The indictment described a business that entered bankruptcy with more than nine billion dollars of liabilities.",
        pauseAfter: 700,
        scene: P('fraudDocs', 'c7-firstbrands', {
          entity: 'FIRST BRANDS',
          amount: '$9bn+',
          amountLabel: 'Patrick & Edward James · indicted Jan 2026 · alleged',
          chain: ['invoices', 'financing vehicle', 'lender'],
          flags: ['inflated invoices', 'double- & triple-pledged collateral', 'misleading statements'],
        }),
      },
      {
        vo: 'Those charges against the James defendants are allegations, not convictions. A separate defendant, Peter Brumbergs, pleaded guilty and agreed to cooperate.',
        pauseAfter: 600,
        scene: P('fraudDocs', 'c7-firstbrands', { mode: 'alleged', entity: 'FIRST BRANDS', amount: '$9bn+', amountLabel: 'James defendants — alleged · Brumbergs pleaded guilty' }),
      },
      {
        vo: "The SEC's August 2026 complaint against former Tricolor executives similarly alleged that auto loans were double-pledged across asset-backed securities and lenders, and that loan performance metrics were manipulated. The SEC described more than 1.9 billion dollars raised through the relevant ABS offerings.",
        pauseAfter: 700,
        scene: P('fraudDocs', 'c7-tricolor', {
          entity: 'TRICOLOR',
          amount: '$1.9bn+',
          amountLabel: 'SEC complaint · Aug 2026 · alleged',
          chain: ['auto loans', 'asset-backed securities', 'lenders'],
          flags: ['double-pledged loans', 'manipulated performance metrics'],
        }),
      },
      {
        vo: "These were not ordinary examples of a middle-market borrower missing a leverage covenant. They were failures involving alleged deception in complex financing structures, and they shook confidence across credit markets.",
        pauseAfter: 600,
        scene: P('host', 'c7-host', { hostChips: [{ big: '$9bn+', label: 'First Brands exposure alleged', tone: 'down' }], stance: 'left' }),
      },
      {
        vo: 'They should not be used to claim that most direct loans are fraudulent. They should also not be dismissed as irrelevant because they sit outside a narrow direct-lending definition.',
        pauseAfter: 600,
        scene: P('host', 'c7-host2', { hostChips: [{ big: '$1.9bn+', label: 'Tricolor exposure alleged', tone: 'down' }], stance: 'center' }),
      },
      {
        vo: 'The lesson travels: a security interest is only as reliable as the existence, ownership and uniqueness of the collateral—and the borrower\u2019s disclosures about it.',
        pauseAfter: 650,
        voStyle: 'reveal',
        scene: P('stampCard', 'c7-lesson', {
          words: ['COLLATERAL IS ONLY', 'AS REAL AS ITS PAPER'],
          kicker: 'THE ALLEGED REGISTER',
          tone: 'down',
          sub: 'existence · ownership · uniqueness · disclosure',
        }),
      },
      {
        vo: 'That is why serious credit work includes more than reading an EBITDA multiple. It includes reconciling financing arrangements, checking collateral, understanding related entities and asking whether different lenders believe they own the same assets.',
        pauseAfter: 600,
        scene: P('chipsRow', 'c7-work', {
          title: 'What serious credit work includes',
          railLabel: 'THE CREDIT FILE',
          // F-16 (audit): the presenter returns — U-02's envelope-aware wrap
          // means the rail wraps AROUND him instead of plating behind his
          // head, so the beat carries a subject without the occlusion.
          chips: ['reconcile financing', 'check collateral', 'map related entities', 'ask who owns what'],
          hostSlot: 'right', hostX: 1600, hostRig: 1.4,
        }),
      },
      {
        vo: 'The fourth break point is informational: the numbers used to price the risk were incomplete or false. No coupon can make that risk disappear. It can only help compensate investors for bearing it.',
        pauseAfter: 750,
        dropOut: true,
        scene: P('bigText', 'c7-break4', {
          lines: ['BREAK POINT 4', 'THE NUMBERS LIED'],
          sub: 'no coupon makes informational risk disappear — it only pays you to bear it',
          tone: 'down',
          // F-06: this chapter's own fraud figures (the $9bn+ / $1.9bn chain).
          dotPayoff: { kind: 'bars', totalDisp: 'in total ≈$11bn alleged', bars: [{ label: 'First Brands — alleged', v: 9, disp: '$9bn+' }, { label: 'Tricolor — alleged', v: 1.9, disp: '$1.9bn' }], label: 'prosecutors, Jan 2026 — alleged charges, not convictions' },
        }),
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────────
  {
    id: 'ch8',
    title: 'The maturity wall is a sequence',
    beats: [
      {
        vo: "The next test is refinancing. Moody's Analytics examined 6,570 debt positions held by 32 public BDCs, representing about 112 billion dollars of principal as of March 2026. Approximately 37 percent of that principal was scheduled to mature across 2026 to 2028.",
        pauseAfter: 700,
        voStyle: 'calm',
        scene: P('maturityWall', 'c8-wall', {
          mode: 'build',
          title: 'The maturity schedule — one sample, not the market',
          // FIX-BT6: hostX 300 put the presenter's hip envelope at ~361-406 —
          // inside the registered maturity-axis band (x >= 370; guard logged
          // a 36px host⇄axis depth at 17:00). The seat moves to 240: the body
          // envelope clears the axis band by ~65px, the reach target is
          // unchanged, and the annotator still fires (|target-seat| > 170).
          hostSlot: 'left', hostX: 200, hostRig: 1.45, hostTarget: [495, 640],
          caption: '32 public BDCs · $112.2bn principal · as of 31 March 2026',
          bars: [
            { label: '2026', pct: 13, tone: 'gold' },
            { label: '2027', pct: 12, tone: 'gold' },
            { label: '2028', pct: 12, tone: 'gold' },
            { label: 'later', pct: 63, tone: 'up' },
          ],
          big: '37%',
          bigLabel: 'matures 2026–2028',
        }),
      },
      {
        vo: 'That is a meaningful sample. It is not the whole market. And a maturity is not automatically a default.',
        pauseAfter: 600,
        scene: P('maturityWall', 'c8-wall', { mode: 'sample', hostSlot: 'left', hostX: 200, hostRig: 1.45, hostTarget: [495, 640], title: '', caption: 'a meaningful sample — not the whole market' }),
      },
      {
        vo: 'A healthy borrower may refinance normally. A weaker one may pay a higher spread. Another may need an extension, fresh sponsor equity or a more complicated restructuring. Only a subset may fail.',
        pauseAfter: 650,
        scene: P('chipsRow', 'c8-outcomes', {
          title: 'What a maturity actually starts',
          railLabel: 'THE OUTCOMES',
          hostSlot: 'right', hostX: 1600, hostRig: 1.4, hostTarget: [1530, 600],
          chips: ['refinance normally', 'pay a higher spread', 'extend / raise equity', 'restructure'],
          focus: 'ONLY A SUBSET FAIL',
          focusTab: 'THE OUTCOME',
        }),
      },
      {
        vo: 'This is why \u201cmaturity wall\u201d can mislead if it implies that an entire cohort hits a cliff on the same day. The more useful question is which borrowers combine near-term maturities with weak cash generation, lower enterprise values and limited sponsor support.',
        pauseAfter: 650,
        voStyle: 'reveal',
        scene: P('stampCard', 'c8-sequence', {
          words: ['A SEQUENCE,', 'NOT ONE WALL'],
          kicker: 'THE MATURITY WALL',
          tone: 'gold',
          sub: 'near-term maturity × weak cash × low value × thin sponsor support',
        }),
      },
      {
        vo: 'Software makes that distinction especially important. AI-related disruption fears can reduce the valuation placed on a software business before its loans default. Refinancing can become harder because lenders question the durability of future cash flows—even while current earnings remain healthy.',
        pauseAfter: 650,
        scene: P('host', 'c8-host', { hostChips: [{ big: '32 / $112bn', label: 'BDCs repricing the wall', tone: 'gold' }, { big: '37%', label: 'principal due after 2026', tone: 'gold' }], stance: 'left' }),
      },
      {
        vo: "But 'software exposure' is not a sufficient bearish thesis. Blackstone reported continued average earnings growth in its software holdings in 2026. And Fitch's October measure showed a 0.6 percent default rate for its technology-software sector, even as it noted technology-driven defaults classified in other end-market sectors.",
        pauseAfter: 650,
        // REVIEW U6.3 (THE LATE-FILM VOCABULARY): converted from statCards
        // to statVersus — the presenter walks from the 0.6% number to the
        // growth context. VO, timing and numbers unchanged.
        scene: P('statVersus', 'c8-software', {
          kicker: 'the heterogeneous read',
          cards: [
            { big: '0.6%', label: 'Fitch · technology-software default rate', tone: 'up' },
            { big: 'GROWTH', label: 'Blackstone software holdings · avg earnings · 2026', tone: 'gold' },
          ],
          caption: 'the risk is real — and heterogeneous',
        }),
      },
      {
        vo: 'The risk is real, but it is heterogeneous. A mission-critical software provider with durable cash flow is not the same credit as a highly leveraged business whose product is becoming easier to replace.',
        pauseAfter: 600,
        scene: P('host', 'c8-host2', { hostChips: [{ big: '0.6%', label: 'software default rate (Fitch)', tone: 'up' }], stance: 'center', carryBig: '0.6%' }),
      },
      {
        vo: 'The fifth break point is therefore conditional: a borrower that could service today\u2019s interest bill may still struggle to refinance tomorrow\u2019s principal on acceptable terms.',
        pauseAfter: 750,
        dropOut: true,
        scene: P('bigText', 'c8-break5', {
          lines: ['BREAK POINT 5', 'TOMORROW\u2019S PRINCIPAL'],
          sub: 'servicing today\u2019s interest ≠ refinancing tomorrow\u2019s principal',
          tone: 'down',
          // U-12: the maturity wall's own split — 37% of principal comes due
          // 2026-2028, 63% towers behind it (the c8-wall data).
          // U-3: a two-part split — the segmented stack.
          dotPayoff: { total: 100, gold: 63, label: 'of every 100 dollars of principal comes due after 2028', kind: 'stack', bars: [{ label: 'due after 2028', v: 63 }, { label: 'matures 2026-2028', v: 37 }] },
        }),
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────────
  {
    id: 'ch9',
    title: 'A stable mark is not a liquid asset',
    beats: [
      {
        vo: 'Now move from the loan to the fund. Private loans are generally valued periodically rather than continuously traded. That can reduce the appearance of daily volatility. It can also make changes in economic value arrive more slowly or with greater judgment.',
        pauseAfter: 650,
        voStyle: 'calm',
        scene: P('valueLiquidity', 'c9-vl', {
          mode: 'value',
          title: 'VALUE vs ACCESS',
          hostSlot: 'left', hostX: 230, hostRig: 1.45, hostHand: 'fist', hostTarget: [330, 540],
          left: { label: 'loan valuation', sub: 'periodic marks · judgment' },
          right: { label: 'redemption queue', sub: 'quarterly windows · caps' },
        }),
      },
      {
        vo: "But less frequent valuation does not prove that marks are false. A public price can overshoot; a private appraisal can lag. Neither is automatically the correct answer.",
        pauseAfter: 600,
        scene: P('valueLiquidity', 'c9-vl', { mode: 'fair', title: '', hostSlot: 'left', hostX: 170, hostRig: 1.45, hostTarget: [345, 560] }),
      },
      {
        vo: "The Financial Stability Board's May 2026 report identified valuation discretion, limited data and interconnections with banks as areas requiring monitoring—not evidence that every private-credit fund is concealing losses.",
        pauseAfter: 600,
        scene: P('chipsRow', 'c9-fsb', {
          title: 'FSB · May 2026 — monitor, not condemn',
          railLabel: 'THE WATCHLIST',
          hostSlot: 'right', hostX: 1300, hostRig: 1.4, hostTarget: [1180, 455],
          chips: ['valuation discretion', 'limited data', 'bank interconnections'],
        }),
      },
      {
        vo: "For an investor, the more immediate distinction is between value and access. Return to BCRED. The June letter said Q2 repurchase requests were approximately ten percent of shares and that the fund would repurchase five percent, subject to its program. That is a restriction. It is not, by itself, proof of insolvency.",
        pauseAfter: 700,
        scene: P('valueLiquidity', 'c9-vl', { mode: 'gate', title: '', hostSlot: 'left', hostX: 170, hostRig: 1.45, hostTarget: [345, 560], gate: { req: '10%', rep: '5.0%', note: 'Q2 repurchase requests vs the repurchase cap' } }),
      },
      {
        vo: 'The Q3 letter then reported that roughly 75 percent of requested capital from investors seeking liquidity in Q2 and Q3 had been fulfilled within approximately ninety days. It also reported more than seventeen billion dollars of available liquidity, including cash and borrowing capacity, and debt-to-equity of 0.85 times.',
        pauseAfter: 700,
        scene: P('valueLiquidity', 'c9-vl', {
          mode: 'stats', title: '',
          hostSlot: 'left', hostX: 230, hostRig: 1.45, hostHand: 'fist', hostTarget: [330, 540],
          stats: [
            { big: '75%', label: 'of requested capital fulfilled · ~90 days', tone: 'up' },
            { big: '$17bn+', label: 'available liquidity · cash + borrowing capacity', tone: 'gold' },
            { big: '0.85x', label: 'debt-to-equity', tone: 'up' },
          ],
        }),
      },
      {
        vo: "Both sides belong in the analysis. The gate was real. So were the fund's subsequent liquidity resources and repurchases.",
        pauseAfter: 650,
        dropOut: true,
        voStyle: 'reveal',
        scene: P('stampCard', 'c9-both', {
          stamp: 'BOTH REAL',
          kicker: 'THE GATE FILE',
          tone: 'gold',
          sub: 'the gate was real · so were the liquidity resources',
          // REVIEW FIX (F-14/U-05): the slam's own evidence rail — every
          // chip is a figure the narration states in this chapter.
          rail: ['10% requested · Q2', '5.0% repurchased', '$17bn+ liquidity · 0.85x D/E'],
        }),
      },
      {
        vo: "A repurchase cap can protect remaining investors from forced sales of illiquid assets. It can also leave an exiting investor waiting, potentially across several windows. 'Semi-liquid' therefore does not mean 'cash equivalent.' And a gate does not necessarily mean the loan portfolio has stopped generating income.",
        pauseAfter: 700,
        scene: P('valueLiquidity', 'c9-vl', { mode: 'cap', title: '', hostSlot: 'left', hostX: 170, hostRig: 1.45, hostTarget: [345, 560] }),
      },
      {
        vo: "For a family office, the practical test is not whether it describes itself as patient. It is whether the family can meet spending, taxes, capital calls and commitments elsewhere without relying on a private-credit redemption arriving on schedule. A long investment horizon is valuable only if the rest of the balance sheet can actually support it.",
        pauseAfter: 750,
        dropOut: true,
        scene: P('bigText', 'c9-balance', {
          lines: ['PATIENCE NEEDS', 'A BALANCE SHEET'],
          sub: 'the horizon is only as long as the rest of the portfolio can fund',
          tone: 'gold',
          // U6: the gate in numbers — 10% requested, 5% repurchased (the
          // film's own gate beat). The exit window is the liquidity test.
          // REVIEW FIX (F4 — ONE PAYOFF PER FRAME): the beat drew TWO
          // encodings of the same fact (a 5-of-10 dot field AND a 5-vs-75
          // bar pair). The market rule is one metaphor per statement frame;
          // the dot field stays, the bar pair stands down.
          dotPayoff: { total: 10, gold: 5, label: '10% requested at the gate — 75% fulfilled in ~90 days' },
        }),
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────────
  {
    id: 'ch10',
    title: 'What the return evidence really supports',
    beats: [
      {
        vo: 'The fair conclusion is not that private credit never earns its premium.',
        pauseAfter: 550,
        scene: P('host', 'c10-host', { hostChips: [{ big: '9.46%', label: '2024 CAD/annuity distribution', tone: 'gold' }], stance: 'left' }),
      },
      {
        vo: "In its Q3 2026 letter, Blackstone reported an 8.9 percent annualized net total return for BCRED Class I since inception, versus 6.1 percent for leveraged loans over the same period. That is a manager-reported comparison of a leveraged fund with an index, not a risk-matched test of manager skill.",
        pauseAfter: 700,
        scene: P('returnColumns', 'c10-columns', {
          mode: 'fund',
          title: 'Three answers — not one controlled experiment',
          hostSlot: 'left', hostX: 660, hostRig: 1.4, hostTarget: [808, 600],
          cols: [
            { big: '8.9% vs 6.1%', label: 'BCRED Class I net · since inception vs leveraged loans', tag: 'manager-reported', tone: 'gold' },
          ],
        }),
      },
      {
        vo: "Cliffwater's direct-lending index reports a 9.46 percent annualized return since 2004. But its methodology describes the index as unlevered and gross of fees, with historical data reconstructed back to 2004. That is useful asset-class evidence—not an investable net return for a fund investor.",
        pauseAfter: 700,
        scene: P('returnColumns', 'c10-columns', {
          mode: 'index', title: '',
          hostSlot: 'left', hostX: 480, hostRig: 1.4, hostTarget: [612, 600],
          cols: [
            { big: '8.9% vs 6.1%', label: 'BCRED Class I net · since inception', tag: 'manager-reported', tone: 'gold' },
            { big: '9.46%', label: 'Cliffwater direct-lending index · since 2004', tag: 'unlevered · gross of fees', tone: 'up' },
          ],
        }),
      },
      {
        vo: 'The academic evidence is more demanding. A 2024 NBER study by Erel, Flanagan and Weisbach examined private-debt fund cash flows using both debt and equity benchmarks. It found positive gross abnormal returns, but a typical fund\u2019s net abnormal return was statistically indistinguishable from zero under its broader risk adjustment.',
        pauseAfter: 700,
        scene: P('returnColumns', 'c10-columns', {
          mode: 'academic', title: '',
          hostSlot: 'left', hostX: 285, hostRig: 1.4, hostTarget: [417, 600],
          cols: [
            { big: '8.9% vs 6.1%', label: 'BCRED Class I net · since inception', tag: 'manager-reported', tone: 'gold' },
            { big: '9.46%', label: 'Cliffwater index · since 2004', tag: 'unlevered · gross of fees', tone: 'up' },
            { big: '≈ 0', label: 'Erel, Flanagan & Weisbach (NBER 2024) · net abnormal return', tag: 'broader risk adjustment', tone: 'down' },
          ],
        }),
      },
      {
        vo: 'That does not prove every modern direct-lending fund lacks value. The study covers older fund vintages and a broader private-debt universe. It does show why \u201chigher yield\u201d and \u201csuperior risk-adjusted alpha\u201d are different claims.',
        pauseAfter: 650,
        scene: P('host', 'c10-host2', { hostChips: [{ big: '8.9 vs 6.1', label: 'reported vs stress read', tone: 'gold' }], stance: 'center' }),
      },
      {
        vo: 'Fees, fund leverage, valuation methods, borrower selection and the public benchmark all matter. There is no single universal fee schedule that can be subtracted from every private-credit strategy.',
        pauseAfter: 600,
        scene: P('chipsRow', 'c10-matter', {
          title: 'What stands between the coupon and your return',
          railLabel: 'THE FEES AND FRICTION',
          hostSlot: 'right', hostX: 1440, hostRig: 1.4, hostTarget: [1290, 455],
          chips: ['fees', 'fund leverage', 'valuation', 'selection', 'the benchmark'],
        }),
      },
      {
        vo: "The borrower's coupon is the raw material. The investor's net return is what survives losses, fees, financing costs and changes in value.",
        pauseAfter: 650,
        voStyle: 'reveal',
        scene: P('stampCard', 'c10-survives', {
          words: ['WHAT SURVIVES', 'IS THE RETURN'],
          kicker: 'THE RETURN EVIDENCE',
          tone: 'gold',
          sub: 'after losses · fees · financing · changes in value',
        }),
      },
      {
        vo: "The sixth break point is economic rather than operational: the loan can perform, the fund can function, and the investor can still receive insufficient compensation for the risks and costs they accepted. That is the most disciplined way to evaluate this market.",
        pauseAfter: 700,
        dropOut: true,
        scene: P('bigText', 'c10-break6', {
          lines: ['BREAK POINT 6', 'NOT ENOUGH PAID'],
          sub: 'the loan performs — and the compensation still falls short',
          tone: 'down',
          // F-06: this chapter's own evidence endpoint — the NBER net
          // abnormal-return finding (all-gray field: nothing separates the
          // manager from the market).
          dotPayoff: { total: 100, gold: 0, goldDisp: '≈0', label: 'net abnormal return ≈ 0 under the broader risk adjustment — Erel, Flanagan & Weisbach (NBER 2024)' },
        }),
      },
      {
        vo: "Not: 'Will there be defaults?' There will. But: 'After losses, expenses, financing costs and illiquidity, does this particular manager's net return justify the exposure?'",
        pauseAfter: 750,
        scene: P('bigText', 'c10-question', {
          lines: ['DOES THE NET', 'JUSTIFY THE RISK?'],
          sub: 'after losses · expenses · financing · illiquidity',
          tone: 'gold',
          // U6: the evidence chapter's own strip — recoveries disperse, so
          // the net return is what the evidence actually tests.
          dotPayoff: { total: 53, gold: 22, label: 'recoveries disperse — 22 of 53 near par (Fitch 2024)' },
        }),
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────────
  {
    id: 'ch11',
    title: 'The five questions behind the yield',
    beats: [
      {
        vo: "If you remember one section from this video, make it these five questions.",
        pauseAfter: 600,
        voStyle: 'calm',
        scene: P('checklist', 'c11-check', {
          mode: 'intro',
          title: 'THE FIVE-QUESTION CHECKLIST',
          // A6: the card spans 340-1580 at sideShift 0 — the host at 1550
          // stood INSIDE it, plating the ghost rows' right column. 1734
          // clears the card (envelope 1580-1888) and the fist still reaches
          // the card's right edge.
          hostSlot: 'right', hostX: 1734, hostRig: 1.4, hostHand: 'fist', hostTarget: [1560, 500],
          items: [] as string[],
        }),
      },
      {
        vo: 'One: how much of the income is cash? Ask for cash interest versus PIK, how PIK has changed, and whether any cash payments are effectively funded by additional borrowing. A contractual accrual is not the same as cash received.',
        pauseAfter: 650,
        scene: P('checklist', 'c11-check', {
          mode: 'one',
          title: '',
          side: 'left',
          hostSlot: 'right', hostX: 1550, hostRig: 1.4, hostHand: 'fist', hostTarget: [1416, 500],
          items: ['how much of the income is cash?'],
        }),
      },
      {
        vo: "Two: what protects me before the cash runs out? Ask which covenants are actually tested, how much headroom exists, which EBITDA adjustments are permitted and what rights a breach gives the lender.",
        pauseAfter: 650,
        scene: P('checklist', 'c11-check', {
          mode: 'two',
          title: '',
          side: 'right',
          // A6: with the card pushed right (510-1750), the host flips to
          // the card's LEFT edge — the old right-side seat at 1700 stood
          // inside the card and crossed the checkbox rail.
          // AUDIT-PASS F06/U04 — THE TOUCH/POINT LAW: the card edge sits
          // 74px beyond this seat's grip reach (the engine's own violation
          // log); a grip that cannot land reads as a hover. The verb is a
          // point-at (honest max extension along the aim), which lands the
          // fingertip exactly at the card-edge line.
          hostSlot: 'left', hostX: 280, hostRig: 1.3, hostHand: 'fist', hostTarget: [540, 500],
          items: ['how much of the income is cash?', 'what protects me before the cash runs out?'],
        }),
      },
      {
        vo: 'Three: what do I have a claim on? Look through the structure to collateral, guarantees, other financing arrangements and priority. Confirm that the protection survives the actual legal entities—not just the presentation slide.',
        pauseAfter: 650,
        scene: P('checklist', 'c11-check', {
          mode: 'three',
          title: '',
          side: 'left',
          hostSlot: 'right', hostX: 1550, hostRig: 1.4, hostHand: 'fist', hostTarget: [1416, 500],
          items: ['how much of the income is cash?', 'what protects me before the cash runs out?', 'what do I have a claim on?'],
        }),
      },
      {
        vo: 'Four: what happens at maturity? Ask which borrowers need refinancing, what valuation and earnings assumptions support it, and whether sponsor equity is available. An extension should be evaluated by what the lender receives in return.',
        pauseAfter: 650,
        scene: P('checklist', 'c11-check', {
          mode: 'four',
          title: '',
          side: 'right',
          // A6: with the card pushed right (510-1750), the host flips to
          // the card's LEFT edge — the old right-side seat at 1700 stood
          // inside the card and crossed the checkbox rail.
          hostSlot: 'left', hostX: 280, hostRig: 1.3, hostHand: 'fist', hostTarget: [540, 500],
          items: ['how much of the income is cash?', 'what protects me before the cash runs out?', 'what do I have a claim on?', 'what happens at maturity?'],
        }),
      },
      {
        vo: "Five: what happens if I need my capital back? Read the fund's repurchase terms, suspension provisions, financing capacity and capital-call obligations. Then stress-test your own liquidity without assuming the exit window works normally.",
        pauseAfter: 700,
        scene: P('checklist', 'c11-check', {
          mode: 'five',
          title: '',
          side: 'left',
          hostSlot: 'right', hostX: 1550, hostRig: 1.4, hostHand: 'fist', hostTarget: [1416, 500],
          items: ['how much of the income is cash?', 'what protects me before the cash runs out?', 'what do I have a claim on?', 'what happens at maturity?', 'what happens if I need my capital back?'],
        }),
      },
      {
        vo: 'Those questions do not tell you to buy or avoid private credit. They tell you whether the yield is supported by cash, enforceable rights, recoverable value, refinancing capacity and a liquidity structure that fits your life.',
        pauseAfter: 650,
        scene: P('host', 'c11-host', { hostChips: [{ big: '5', label: 'questions before the IC', tone: 'gold' }], stance: 'center' }),
      },
      {
        vo: 'Private credit can be a valuable source of income and a useful financing mechanism for companies that public markets do not serve well.',
        pauseAfter: 600,
        scene: P('chainFlow', 'c11-final', { mode: 'final', title: '', hostSlot: 'right', hostX: 1600, hostRig: 1.4, hostTarget: [1398, 600], hostBriefcase: true, nodes: ['Borrower', 'Loan', 'Fund', 'Investor'], highlight: 0 }),
      },
      {
        vo: 'It can also transmit stress through a borrower\u2019s cash flow, weaken through its documents, surprise through its disclosures and constrain an investor through its fund structure.',
        pauseAfter: 650,
        scene: P('chainFlow', 'c11-final', { mode: 'final', title: '', nodes: ['Borrower', 'Loan', 'Fund', 'Investor'], highlight: 2 }),
      },
      {
        vo: 'The premium is not free money. But neither is it automatically a trap.',
        pauseAfter: 600,
        voStyle: 'reveal',
        scene: P('stampCard', 'c11-neither', {
          stamp: 'NOT A TRAP',
          kicker: 'THE WORK',
          tone: 'up',
          sub: 'not free money either — compensation for the work',
          // REVIEW FIX (F-14/U-05): the slam's evidence rail — figures the
          // film's own chapters state (cov-lite share, recoveries, wall).
          rail: ['cov-lite share · 48%', 'near-par recoveries · 22/53', '2026-28 wall · 37%'],
        }),
      },
      {
        vo: 'It is compensation for doing work that cannot be reduced to a yield comparison: underwriting the borrower, reading the contract, verifying the collateral and matching the investment to the investor\u2019s liquidity.',
        pauseAfter: 650,
        scene: P('host', 'c11-host2', { hostChips: [{ big: '0 / 5', label: 'answered by a yield alone', tone: 'down' }], stance: 'left' }),
      },
      {
        vo: 'The best private-credit investors are not the ones who assume nothing will break. They are the ones who know exactly where it could break—and have already decided whether they are being paid enough to own that risk.',
        pauseAfter: 800,
        dropOut: true,
        voStyle: 'reveal',
        scene: P('bigText', 'c11-best', {
          lines: ['KNOW WHERE IT BREAKS.', 'GET PAID FOR IT.'],
          sub: 'the best investors have already priced the break',
          tone: 'gold',
          // U-12: the checklist the film ends on — five questions, all gold.
          dotPayoff: { total: 5, gold: 5, label: 'the five questions behind every yield' },
        }),
      },
      {
        vo: 'If you are evaluating an allocation, save this checklist for the next manager meeting or investment-committee discussion. And if your committee is debating private credit, share this with them before the next allocation decision—not after the first redemption notice.',
        pauseAfter: 700,
        scene: P('commentPrompt', 'c11-save', {
          question: 'Save the checklist for your next IC meeting',
          sub: 'share it before the next allocation decision — not after the first redemption notice',
        }),
      },
      {
        vo: "In the comments, I'm interested in one specific question: which matters most in your mandate—cash income, recovery protection or liquidity—and what would make you change that ranking?",
        pauseAfter: 700,
        scene: P('commentPrompt', 'c11-comment', {
          question: 'Which matters most in YOUR mandate?',
          sub: 'cash income · recovery protection · liquidity — and what would change the ranking?',
        }),
      },
      {
        vo: 'Because the right private-credit investment is not simply the one with the highest yield. It is the one whose risks you can identify, survive and reasonably expect to be paid for.',
        pauseAfter: 900,
        dropOut: true,
        voStyle: 'reveal',
        scene: P('endScreen', 'c11-end', {}),
      },
    ],
  },
];

// ── F19 (Visual Quality Review): the studio page's packaging copy ──────────
// The upload package lives with the script data it describes; every source
// named here is one the film's own narration cites.

export const VIDEO_TITLE =
  'Beyond the Spread: Deconstructing the True Cost of Private Credit Risk';

export const TITLE_OPTIONS = [
  'The 10% Nobody Could Take Out — Private Credit\'s Two Numbers',
  '9.2% Paid, 5% Returned: Inside Private Credit\'s Gate',
  'Private Credit Looks Fine. The Paper Disagrees.',
  'The True Cost of Private Credit Risk, Explained',
];

export const DESCRIPTION_BODY =
  'In June 2026, investors in Blackstone\'s flagship private-credit fund asked to redeem ' +
  'shares equal to roughly ten percent of the fund; the fund agreed to repurchase five percent. ' +
  'Months later its shareholder letter reported a 9.2% annualized distribution rate. ' +
  'This film deconstructs what those two numbers do and do not tell you: the spread, the gate, ' +
  'the covenants, the paper, the wall and the exit — and the five questions behind every yield.';

export const DESCRIPTION_TAIL =
  '#privatecredit #finance #investing #creditrisk #explained';

export const KEY_SOURCES_LINE =
  'BCRED investor letter (Jun 2026) · Q3 2026 shareholder letter · Fitch US private credit TTM Oct 2026 · ' +
  'Proskauer 2025 covenant study · Moody\'s Mar 2026 maturity wall · Fitch 2024 privately monitored ratings · FSB May 2026';

export const TAGS = [
  'private credit', 'finance', 'investing', 'credit risk', 'documentary',
  'explainer', 'Blackstone', 'BCRED', 'covenants', 'default', 'yield',
];

export const PINNED_COMMENT =
  'The five questions behind every yield — 1) How much of the income is cash? ' +
  '2) What protects me before the cash runs out? 3) What do I have a claim on? ' +
  '4) What happens at maturity? 5) What happens if I need my capital back? ' +
  'Which matters most in YOUR mandate?';

export const NEXT_VIDEO_DEFAULT = 'The Five Questions Behind Every Yield';
