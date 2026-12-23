# Exam-format production and checks

These are independent synthetic exercises based on learning objectives. CFA Institute and GARP have no affiliation with Finch and have not authorized or endorsed this material. Never submit official questions, mocks, candidate reports or the text of practice problems to the writer or reviewers.

## Recheck a checkout

From the repository root, with Python 3.11 or later and Node 20 or later, run

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r condition/requirements.txt
.venv/bin/python condition/test_condition.py
node test.cjs
```

The Python suite checks the final bank and review receipts. Node exercises the study flow, including interrupted sessions and all three Level III pathways. The native packages use one self-contained HTML document. No Python, inference, downloads or remote services are needed to study.

## What a release contains

* `exam-bank.js` contains approved whole records. A record is one standalone MCQ, one four-question case or one 12-point written case. A case stays together when sampled or withheld. A score of 10/12 or higher on the separate blind alignment check is required for each written case. The learner scores their own written work against the criteria.
* `exam-forms.js` contains Level III paper plans. Each has 11 item sets and 11 written cases, 15 core cases and 7 pathway cases. The client shuffles within format and interleaves the two formats in each half. Different plans can share cases.
* `reviews.json` records the question and blind request digests, reviewer identifier, decisions and alignment scores. Free-form reviewer text is represented by SHA-256 digests. The test suite checks content binding and decisions. It cannot reconstruct or independently attest the original model calls. The local Qwen reviewer is Qwen3-4B-Instruct-2507 in 4-bit MLX format. Some long cases were solved in separate, answer-blind OpenAI contexts. Written responses were graded separately.
* `holds.json` blocks cases with outstanding editorial issues, even when a solver agreed. Unselected exercises and full reviewer outputs stay out of the distribution.

## Web 1.2 and the bank release boundary

The shipped 1.1 bank and its historical review receipts are unchanged. The FRM pilot did not meet the difficulty targets. Across four Hard questions in each part, two local reviewers estimated 85.5% and 71.2% correct for Part I and 80.5% and 67.5% for Part II. Each estimate is a diagnostic, with no claim about candidates’ actual scores. Two of 40 ratings from one reviewer were unavailable across the pilot as a whole. No matched official comparison is claimed. Drafts and external source materials stay outside this repository.

The web client fixes the placement of currency signs at display time and shows each calculation in Standard feedback. A future release archives retired units in `exam-archive.js`. Old grades, unfinished work and bookmarks keep their old IDs. Only active IDs participate in a new paper.

## Build a candidate

1. Use an abstract learning goal and `pipeline.writer_task`. The writer returns `data` in final display order and an `evidence` array. Each entry has a learning objective in `focus`, a list of necessary `steps`, verbatim `facts`, and `traps` mapping each incorrect letter to a distinct error. Use one entry per question or written part. For written parts supply empty traps. Never give this sidecar to a solver.
2. Save arrays in `condition/drafts/` with unique IDs, kind, topic, tier, types, any FRM opener and the two writer fields. Run `python condition/build.py`. The batch and callback paths use the same validation. In a local Apple silicon environment with mlx-lm, run `python condition/review.py MODEL condition/runs` then build again. The request digest covers the content and evidence. Only malformed responses can be retried, up to four attempts. A disagreement requires review or a new item.
3. Run `python condition/release.py --stage` to select independently solved records. Selection writes only to the ignored runs directory. Written responses require a separate alignment grade of at least 10/12. Use a new ID for a material change. Keep decisions and supporting facts local.
4. Before the full run, review two 20-item FRM pilots, each with a 4/12/4 tier split and 11–12 or 8–9 calculation items respectively. Resolve systematic defects. Keep pilot IDs and any tuning IDs out of the final sample. The pilot receipt in `pilot.json` records the writer hash, models, rows, reviews by model and ID, and resolution for each part.
5. Under `condition/runs/` save `models.json` mapping two distinct families to their local model digests (see `panel.model_digest`) and `excluded-ids.json` listing tuning IDs. Run `python condition/audit.py freeze condition/runs/selection.json`. This locks the seed, question hashes, reviewer protocol and sample. Use a fresh run folder after a change.

For each family run the following commands with its own model path and output directory.

```sh
python condition/panel.py condition/runs/selection.json MODEL OUTPUT
python condition/rotations.py condition/runs/selection.json condition/runs/sample.json MODEL OUTPUT
```

The first command assesses visible text without answer keys or difficulty labels. The second runs independent, closed-book contexts and preserves each choice across all three CFA and four FRM positions. Only the common prompt prefix can be cached. Save `panels.json` as a list of objects with `family`, `model` (digest), `entries` (summary.json) and `rotations` (rotations.json). Retain both sets of judgments. Format errors and missing results cannot count as successful trials.

## Review and release

* `evidence.editorial` checks an independent review per part. Record the shortest solution, interacting constraints for Hard, independent relationships for calculations, distractor plausibility and a counterfactual case check. Document each resolved signal, such as a suspiciously long answer or a possible single formula. Input counts are a triage aid. Dates and repeated numbers are poor evidence of depth.
* Use `comparators.json` keyed by model digest and track with matching protocol hash, independent sample size `n`, percentage `pct` and `independent` flag. An empty object leaves comparisons unverified. Never substitute a different model or pool the FRM parts. The optional offline command `python condition/baseline.py PACKAGE BANK_JSON` reads only selected data files, computes aggregate audit statistics and checks contiguous eight-word overlap per visible field. It does not execute imported code or export source questions.
* Run `python condition/audit.py report condition/runs/selection.json`. The 136-unit sample includes 36 CFA I questions and 20 units in each other track. Cases stay intact and the sample includes all three pathways. The 748 option rotations measure position sensitivity. They are repeated observations of 236 MCQs.
* The aggregate expected correctness target is 63–74%. Within each track the targets are 80–85% for Easy, 65–72% for Standard and 50–60% for Hard. Reviewers must each meet the calibration criteria and realism target of 82/100. Resolve all scope flags. The absolute gap to an eligible closed-book comparator must be below 12 percentage points. A passing overall mean cannot compensate for a failed tier.
* Save independent editorial receipts in `editorial.json`, keyed by unit ID. Run `python condition/release.py --check` before `python condition/release.py`. Both recompute the report and verify the selection, reviewer receipts, editorial findings and route plans before any public files change. Keep a fresh sample for the next audit after a model change, quarter boundary or 500 new questions.
