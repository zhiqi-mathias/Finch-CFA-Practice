# Exam-format production and checks

These are independent synthetic exercises based on learning objectives. CFA Institute and GARP have no affiliation with Finch and have not authorized or endorsed this material. Never submit official questions, mocks, candidate reports or the text of practice problems to the writer or reviewers.

## Recheck a checkout

From the repository root, with Python 3.11 or later and Node 20 or later, run

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r condition/requirements.txt
.venv/bin/python condition/test_condition.py
node test.cjs
node mobile/bundle.cjs
```

The Python suite checks the final bank and review receipts. Node exercises the study flow, including interrupted sessions and all three Level III pathways. The native packages use one self-contained HTML document. No Python, inference, downloads or remote services are needed to study.

## What a release contains

* `exam-bank.js` contains approved whole records. A record is one standalone MCQ, one four-question case or one 12-point written case. A case stays together when sampled or withheld. A score of 10/12 or higher on the separate blind alignment check is required for each written case. The learner scores their own written work against the criteria.
* `exam-forms.js` contains Level III paper plans. Each has 11 item sets and 11 written cases, 15 core cases and 7 pathway cases. The client shuffles within format and interleaves the two formats in each half. Different plans can share cases.
* `reviews.json` records the question and blind request digests, reviewer identifier, decisions and alignment scores. Free-form reviewer text is represented by SHA-256 digests. The test suite checks content binding and decisions. It cannot reconstruct or independently attest the original model calls. The local Qwen reviewer is Qwen3-4B-Instruct-2507 in 4-bit MLX format. Some long cases were solved in separate, answer-blind OpenAI contexts. Written responses were graded separately.
* `holds.json` blocks cases with outstanding editorial issues, even when a solver agreed. Unselected exercises and full reviewer outputs stay out of the distribution.

## Build a candidate

1. Use `pipeline.blueprint` and provide an abstract topic, focus and tier. `contracts.json` contains public authoring templates and strict schemas. Optionally load compatible local authoring instructions with `import_spec.py`. A writer must generate a new record on each attempt. The `produce` callback interface allows four attempts before escalation and never sends content to a model for rewriting.
2. Place JSON arrays of original records in `condition/drafts/`. Each needs a unique lowercase hyphenated ID, kind, topic, tier, calculation flags in `types`, and the structured `data` object. FRM also requires an `opener`. Inspect a released record for the format. Run `python condition/build.py` to validate arithmetic, layout and wording, and stage only visible prompts in `condition/runs`.
3. On an Apple silicon review machine with `mlx-lm` installed, run `python condition/review.py /path/to/independent-model condition/runs` and then `python condition/build.py`. Repeat until pending reaches zero. Blind prompts exclude all keys, worked solutions, rubrics and scoring criteria. Only the subsequent grader sees the answer guide. Invalid serialization is retried up to four total attempts. A valid disagreement, ambiguity or dependency quarantines the record. Inspect `runs/excluded.json` and commission fresh items if needed.
4. Run `python condition/release.py`. Use `--keep-selection` to retain the previous paper IDs while replacing approved content. Every ID must still be present in the accepted pool. The selector checks counts, topic coverage, calculation quotas, answer balance, tier distributions and opening styles. Re-run both suites before distributing anything. Rebuild both native targets after every change to the bank or client.

## Monitor drift

At a quarter boundary, model change or 500 new questions, run `python condition/audit.py /path/to/other-family-model --output condition/runs/audit-model` with a separate output folder per reviewer. The seeded sample takes 20 singles per single-question track and four cases per case format, stratified by tier. The evaluator sees neither keys nor intended tiers. All three or four cyclic orderings are solved separately for each multiple-choice item. Inspect realism, expected candidate success and syllabus flags alongside the rotation results. Targets are at least 82/100 realism, 63–74% estimated success and zero out-of-scope flags. A matched benchmark is needed to test a gap of less than 12 percentage points on position-balanced solves. A different model's published rate cannot establish that comparison. None of these estimates predict a learner's exam result.
