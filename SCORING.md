# Understanding a readiness score

Version **2.2.0** is implemented by the pure JavaScript function `analyze(text, job, title, source)` in [analyzer.mjs](server/src/analyzer.mjs). It uses [keywords.mjs](server/src/keywords.mjs). Neither depends on Express, PostgreSQL or a network service. Preserve old reports and change the version when changing scoring behavior.

The API first checks for usable text. An unreadable file receives an explanation and no report. The scorer normalizes Unicode and line endings, recognizes English headings, identifies eligible bullet text and computes a separate evidence record for each category. Raw resume excerpts are intentionally omitted from history. Evidence includes counts, term names, thresholds, recognized section names, possible typos and detected structure.

| Category | Maximum | Evidence |
| --- | ---: | --- |
| Job description match | 30 | Unique terms and normalized overlap |
| Content and achievements | 30 | Action verbs and credible numbers in eligible bullets |
| Parseability and formatting | 20 | Five text and structure checks |
| Section completeness | 10 | Three required section groups |
| Language and readability | 5 | Five language checks |
| Contact information | 5 | Plausible email and telephone formats |

## Calculation and rounding

Add the applicable points without rounding intermediate ratios. Each category reports its maximum, awarded points, difference, explanation, advice and limitations. Displayed subtotals use up to two decimal places. The final score is rounded to the nearest integer. It stays between 0 and 100.

- With recognized requirements, the denominator is 100.
- Without a description, or when it has no identifiable requirements, the match category has null points and null loss. Its explanation states why it was skipped. The denominator is 70.
- For example, 30 content + 20 formatting + 3 sections + 3 language + 0 contact is 56. Without a job description, `round(56 / 70 × 100) = 80`. With six recognized job terms and three matched, the match adds 15, giving 71/100. Switching descriptions can change the score even if the resume is identical.

## Job description match

A finite vocabulary covers common tools, roles, qualifications and professional terms. Alternatives are case-normalized, punctuation variants are mapped, and longer phrases take precedence. For example NodeJS and Node.js resolve to the same identity. Java does not match JavaScript. Explicit Go capitalization helps distinguish a programming language from a common verb.

Both documents are reduced to sets. The job title may contribute recognized role terms only after the description supplies recognizable requirements. `points = 30 × distinct matches / distinct job terms`. Repeating a skill or copying the same bullet cannot increase its term weight. Adding an unrelated list of distinct required words can still mislead lexical matching. The app cannot verify experience or detect every deceptive claim.

Phrases such as “required” and “must have” mark mandatory terms, while “preferred”, “bonus” and “nice to have” mark preferences. Other terms stay unclassified or are labeled as role terms. Required terms appear first in advice. Every term has equal scoring weight. This transparent rule avoids silently guessing weights. Complex sentences, negation, seniority, currency of experience and domain-specific words can be misunderstood. Inspect the matched and missing terms before acting on them.

## Content and achievements

Only experience and project sections contribute bullets. The parser recognizes common headings, leading markers, numbered items and a conservative set of unmarked action sentences. It combines likely continuation lines and deduplicates identical bullets. A meaningful item must have at least three letter groups. Lists under languages or certifications are excluded. Both projects and employment count, so students can receive full marks without a prior job.

Let N be the number of eligible bullets. With N zero both ratios and both point values are zero. Otherwise use the exact proportions below.

```text
actionRatio = action-led bullets / N
metricRatio = bullets with contextual measurements / N
actionPoints = 15 × min(actionRatio / 0.80, 1)
metricPoints = 15 × min(metricRatio / 0.40, 1)
contentPoints = actionPoints + metricPoints
```

For five bullets, four action verbs and two measurements earn 30 points. For four bullets, one action and one measurement earn 4.6875 + 9.375. A bullet can contribute to both ratios. Examples of measurements include “reduced loading time by 30%” and “completed 58 automated tests.” Dates, common years and version patterns are removed before checking quantitative phrases. A standalone phone number or postal code earns nothing. Legitimate metrics outside the rules can be missed. Suggestions about the number of bullets to revise assume a fixed denominator. Never make up results to meet a threshold.

## Parseability and formatting

Each flagged check costs four points. The five tests inspect the following evidence.

1. More than two replacement, private-use or selected control characters.
2. A nonempty line longer than 210 characters.
3. Signs of a word split at line-end hyphenation or unusually spaced letters.
4. A run of six decorative symbols or a high proportion of non-letter, non-numeric symbols (over 24%).
5. Repeated wide gaps on three lines, five wide PDF coordinate gaps, or short fragments on over 40% of lines.

DOCX table counts are observations only. PDF coordinate gaps are a warning signal for reading flow. Fonts, visual alignment, exact columns and original reading order are unverified. These unobservable properties receive no individual points or penalties. A score of 20 means none of the five available checks fired. A pasted resume and an extracted document can differ because of line breaks and geometry evidence.

## Sections, language and contact

Skills earns four points, education three and experience or projects three. The heading must contain or be followed by content. A professional summary is optional. Common variations such as “Technical Skills”, “Academic Background” and “Selected Projects” are recognized.

Language starts at five. Each flag subtracts one point, regardless of frequency. The flags are a hit in a conservative English typo list, adjacent duplicate words, a three-word opening used at least three times, length outside 100–1,100 words, and any line over 48 words. No general dictionary rejects unknown company names or technical terms. These rules can miss grammar issues and can flag some valid prose.

A plausible email earns three points. A plausible phone earns two. The phone check considers country codes, common separators, digit counts (9–15), position near the top or a contact label and likely dates. Neither address ownership nor callability is verified. A photo, home address, age, gender and family details play no role.

## Improvement order and assistant

Recommendations are ordered by largest positive deduction. A full category is shown as a strength. Missing skills are tied to the selected description. Historical comparison checks algorithm versions and a SHA-256 fingerprint of the target title and description. Different inputs trigger a comparability warning.

[chatbot.mjs](server/src/chatbot.mjs) recognizes a short list of intents, including breakdown, improvement, missing or matched terms, next learning steps, language, readability, sections, contact and achievements. The API looks up the report by owner and ID on each request. A limited follow-up can reuse the last recognized intent. Learning suggestions are curated and filtered by actual gaps. The response for a target like 90 gives the arithmetic gap and real deductions, without promising a future result. Unsupported prompts get a focused fallback. The assistant is rule-based and cannot conduct open-ended coaching. Messages live in the active browser session and are cleared when the report changes.
