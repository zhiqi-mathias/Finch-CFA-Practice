# Finch review rules

For the CFA and FRM exam bank also run the [Python checks](condition/README.md). The quick-drill template counts and spacing rules below apply to Quick drills. Exam format uses track-specific option order, spacing, fixed cases and written rubrics.

Run `node test.cjs` before publishing a change. This loads the same scripts as the app, generates the full bank, and runs both the study-flow tests and `quality.cjs`. No installation or network access is needed. A failure should identify the family, question, pool or behavior to investigate.

## Before adding a question

1. Write down the decision or calculation the learner must perform. Search the whole part or level, including shared core, specialties and older editions. Check `objectives.txt` for CFA and the objective keys in the other program files for FRM, CAIA and CFP. Use the same objective name for the same task. A different company, asset, topic heading, choice order or set of inputs does not by itself create a new task.
2. Put variants of a task in one family so the sampler spaces them together. A related question can test a different decision, assumption or application. Describe that distinction in its objective. Reusing a topic across levels is fine.
3. Keep persistent IDs stable. Give replacement content a fresh ID or add a versioned migration for old rounds, mistakes and bookmarks. Never transfer a grade to an unrelated exercise.
4. Supply a stem, one correct choice, two plausible distractors for CFA or three for FRM, CAIA and CFP, a worked explanation and a plain-language explanation. Keyed cases also need their key. Avoid literal pipes inside fields. All importers reject missing, empty and surplus fields.

The tests require complete, unique objective assignments within a level. They also compare normalized prompts and overlapping vocabulary in prompts and explanations across families. A reviewer must still check meaning, especially when two authors use different terminology.

## Avoid guessing shortcuts

- Shuffle every option independently of the answer, topic, first session and numerical value. Preserve that permutation while the learner is working. The tests exercise every card repeatedly with a repeatable random sequence and check every option can occupy each slot.
- Derive each numerical alternative from the same scenario. Common errors include using a different period, omitting a cash flow, reversing a sign or choosing the wrong denominator. Supply enough alternatives on both sides where feasible. Never import an answer from another set of inputs. Reviewers should be able to explain the method behind every alternative.
- Check spacing **after** formatting in the displayed unit. Each wrong number must differ from the correct number by at least 2% of the absolute correct value. At zero, all displayed values must still be distinct. Check rounded whole units, negative answers, small percentages and physical or contractual bounds. The tests also flag missing or statistically dominant numeric ranks.
- Both generators expect 48 distinct prompts per template. They validate the complete set before registering questions. The generator takes a prompt, the correct value, the original distractors, any additional error formulas, then the two explanations. Keep the order of the original formulas stable because their rounded collisions determine which input combinations have saved IDs.
- Explain the correct method independently. For an optional note about a particular error, use `withMistake(workedText, errorAmount, reason)`. Write `#` for the correct result in the worked text and `@` for the wrong result in the reason. Finch adds that note only when the value is among the final choices and the learner selects it in Standard mode. Never hard-code an answer letter. Read each formatted result with the surrounding sentence and include each unit exactly once.
- For concepts, keep choices parallel in grammar, precision and detail. Check for giveaway caveats, absolutes and padding. The tests measure both unique longest and unique shortest choices by word and character count across the bank and smaller pools. They skip ties and small samples, then flag deviations greater than 2.75 standard deviations from random selection. This is a review signal, not a quota.

## Verify the finance

- Read only the displayed stem and solve it independently. For CFA, register a calculation in `quality.cjs` using the objective name. For the other exams supply a separate recomputation from the displayed inputs as the final argument to `studyCalc`. The tests recalculate every variant, check displayed precision and distinct values, and test relevant input constraints. For conceptual cases verify why each wrong choice fails.
- Check direction as well as arithmetic, including gains and losses, funding versus investment currencies, and rate shifts versus price moves. State the regime where it matters. For example, a [callable bond near exercise](https://www.cfainstitute.org/insights/professional-learning/refresher-readings/2026/valuation-analysis-bonds-embedded-options) may show negative convexity. Do not impose one duration limit on all bonds.
- Match the terminology to the rights and obligations in the case. [IAS 28](https://www.ifrs.org/issued-standards/list-of-standards/ias-28-investments-in-associates-and-joint-ventures/) distinguishes significant influence from control. Automated wording checks cover common contradictions. Review both explanations, especially for zero, negative and boundary results.
- Verify the applicable year against the [CFA Institute topic weights](https://www.cfainstitute.org/programs/cfa-program/candidate-resources/cbok), program outlines and errata. Transcribe the published ranges into the independent reference in `quality.cjs` when an edition changes. Check the sampler against those ranges and check the guide and README against the generated bank. Finch’s sampling targets are local choices. Tests do not fetch future changes.

### Check each program independently

- For FRM compare the two parts with [GARP’s learning objectives](https://www.garp.org/landing/frm-learning-objectives) and check the Part II current issues against the required readings for the edition.
- For CAIA check both levels against the [CAIA topic list](https://caia.org/explore-the-curriculum/). File a question by the skill it tests. Verify the topic filter and a resumed session if that assignment changes. Keep the practice mix clearly labeled, especially for topics taught through constructed responses.
- For U.S. CFP check the [eight CFP Board domains](https://www.cfp.net/certification-process/exam-requirement/about-the-cfp-exam/what-youll-be-tested-on). Label hypothetical rates explicitly. For statutory rates use a dated schedule from the responsible authority, identify the year and jurisdiction in the question and cross-check the rendered inputs against a separate reference. The federal ordinary income examples use the [IRS 2027 rates](https://www.irs.gov/pub/irs-drop/rp-26-35.pdf).
- Switch programs with a graded question and an unfinished test. Reload and confirm the active program, part, topic, answer order, bookmarks, errors and test score. Check that pressing D cannot record an invalid answer on a three-choice question.

## Verify a release

- Check feedback for correct and incorrect answers. Explanations for correct answers must be optional, use the original answer order, and appear only after grading. Review both explanation modes and navigate a mixed-score result without changing attempts, test scores, history or XP. Verify that Guessed stays separate from Mistakes and Saved and respects exam and pathway boundaries.
- Test first use, scoring, feedback, reload, review and switching pathways. Try old, incomplete, malformed and unavailable storage. Keep valid progress outside a damaged round. Check that canceling reset preserves data and confirming reset only changes Finch’s storage.
- If numerical choices change, preserve prior grades without attributing a new answer to an old selection. Use the original inputs to explain completed attempts. Check bookmarked, guessed and missed items separately from graded history.
- Keep GitHub as the source of downloads. For a hosted build, set `<meta name="finch-revision" content="FULL_COMMIT_SHA">` in the published HTML using the full 40-character commit ID. Check that **Your progress** links to that revision.
- Compare distributed assets with the committed files, allowing for the revision tag in the hosted page and inlining in the offline build. Extract the source ZIP and run the tests there too. Try the offline and hosted builds before announcing a release.
