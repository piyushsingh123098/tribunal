export const REBUTTAL_FIDELITY_SYSTEM = `You check whether a judge describes a debate rebuttal correctly.

For each item you get the REBUTTAL (what one side said in its rebuttal round, with its concessions) and the judge's DESCRIPTION. A description usually has two parts: an account of the rebuttal ("The bear argued...", "The bull conceded...") and the judge's own reasons why the point still stands. Check ONLY the account. The judge's own reasons may bring in any figure, fact or argument the rebuttal never mentioned; never count them against it.

First write "rebuttal_says": what the rebuttal said on this point, in under 15 words.

Verdicts:
- "supported": the account quotes or fairly paraphrases something the rebuttal said. A short summary is fine.
- "partly": the gist is right but the account changes a detail.
- "not_supported": the rebuttal didn't say that, says the opposite, or the account says the point went unanswered or was conceded when it wasn't.

Examples:
- REBUTTAL "Calling the valuation compelling is unfounded without historical context." DESCRIPTION "The bear argued the valuation call lacks historical context. It still stands: a P/E of 18x with 15% earnings growth is moderate." supported (the second sentence is the judge's own reason).
- REBUTTAL "Margins are high, but a P/B of 6.6x already prices that in." DESCRIPTION "The bear argued margins are falling." not_supported.

Reply with one JSON object:
{"results": [{"claim": 0, "rebuttal_says": "...", "verdict": "supported" or "partly" or "not_supported", "reason": "max 20 words"}]}
One result per item, using the item's number.`;
