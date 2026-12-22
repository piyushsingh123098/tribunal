/**
 * Code backstop for the news check. "IEX Exit Derivatives Segment" means the
 * exchange stopped listing IEX's shares for F&O trading. Small models sometimes
 * pass a claim that treats it as the company leaving a business, so a claim that
 * cites such a headline and talks about it in business terms always fails.
 */
const LISTING =
  /\bderivatives?\b|\bF&O\b|\bfutures (?:and|&) options\b|\bindex\b|\bindices\b|\bNifty\b|\bSensex\b|\bMSCI\b|\bFTSE\b/i;

/** The company did it, or it cost the business something. */
const AS_BUSINESS =
  /\b(?:company|exchange|firm|it)(?:'s)?\s+(?:has\s+|have\s+)?(?:recently\s+)?(?:exit|left|leaving|withdr)|\b(?:fees?|revenues?|income|earnings|diversif\w+|business(?:es)? lines?|products?|strateg\w+|execution|operating leverage|structural|growth avenues?|distract\w*|divert\w*)\b/i;

/** "...concerns share trading, not the business" is the right reading. */
const DENIED =
  /\b(?:not|no|never|external|unrelated|rather than|separate|only)\b/i;

export const LISTING_RULE_REASON =
  "treats a share-listing change as a business event (code rule)";

const clauses = (sentence: string) => sentence.split(/[,;:()]|\s+but\s+/i);

/**
 * True when a sentence about the listing change speaks of it as business news.
 * A denial counts only in its own clause: "removes a fee source, though margins
 * may not last" still fails, "a share-trading change, not a strategic move" passes.
 */
export const treatsListingAsBusiness = (text: string): boolean =>
  text.split(/(?<=[.!?])\s+/).some((sentence) => {
    const plain = clauses(sentence).filter((c) => !DENIED.test(c));
    return (
      plain.some((c) => LISTING.test(c)) &&
      plain.some((c) => AS_BUSINESS.test(c))
    );
  });
