# Finch · 2027 CFA practice

[**Download the source from GitHub**](https://github.com/zhiqi-mathias/Finch-CFA-Practice/archive/refs/heads/main.zip) · [Browse the repository](https://github.com/zhiqi-mathias/Finch-CFA-Practice) · [Try the hosted demo](https://finch-cfa-study.quick-badge-0539.chatgpt.site/)

Finch is a free, open-source study app for CFA Levels I, II and III. Pick a level and a topic, then answer ten multiple-choice questions. When you miss one, choose **Standard** for the reasoning and calculation or **Simple** for a short explanation in plain language. You can switch between them after checking your answer.

- **Practice** mixes topics or focuses on one subject. Each level keeps its own progress.
- **Tests** offers untimed sets of up to 40 questions, with a score and a chance to retry mistakes.
- **Review** collects missed questions and bookmarks. Answer a missed question correctly to clear it from the list.

On a keyboard, press **A**, **B** or **C** to select an answer. Press **Enter** to check it, then **Enter** again to continue. On a phone, use **Settings** to change levels, pathways, topics or explanations.

## Practicing for 2027

Open **Settings → 2027 guide** for counts, exam topic weights and links to the official outlines. Under **Topic**, choose **2027 additions** for questions added to Finch in this release. Some of these exercises cover established topics. Existing rounds, scores, mistakes and bookmarks remain available in the same browser.

The 2027 edition adds 154 conceptual questions and 1,008 calculation variants from 21 new templates. Level I includes resampling, simulation, AI, portfolio optimization, financial forecasts and valuation. Level II includes model validation, bank analysis, equity valuation and portfolio risk. Level III adds institutional cases and practice for each pathway. All three levels include cases on each of the seven groups of ethical standards.

New mixed rounds and tests use target weights within the published exam ranges. A 40-question mix fits the ranges exactly. Shorter sets round to whole questions. Single-topic practice, core-only practice, additions and review have their own pools.

The [CFA Institute 2027 topic weights](https://www.cfainstitute.org/programs/cfa-program/candidate-resources/cbok) put Level I Ethics at 10–15% and Quantitative Methods at 11–14%. The in-app guide shows all three levels. The precise targets within each range are Finch’s choices.

Finch provides independent practice for selected learning outcomes. It uses standalone multiple-choice questions at every level. Use CFA Institute materials for full curriculum coverage, vignette sets, Level III written responses, practical skills modules and mock exams.

### CFA Institute references

- [2027 curriculum changes](https://www.cfainstitute.org/sites/default/files/curriculum-update-2027.pdf) and [exam topic weights](https://www.cfainstitute.org/programs/cfa-program/candidate-resources/cbok)
- [Level I outline](https://www.cfainstitute.org/sites/default/files/2027levelitopicoutline_online.pdf) and [Level II outline](https://www.cfainstitute.org/sites/default/files/docs/programs/cfa-program/2027-cfa_l2_topic_outline.pdf)
- Level III outlines for [Portfolio Management](https://www.cfainstitute.org/sites/default/files/2027leveliii-portfolio-management-pathwaytopicoutline_online.pdf), [Private Markets](https://www.cfainstitute.org/sites/default/files/2027leveliii-private-markets-pathwaytopicoutline_online.pdf) and [Private Wealth](https://www.cfainstitute.org/sites/default/files/2027leveliii-private-wealth-pathwaytopicoutline_online.pdf)
- [Code and Standards](https://www.cfainstitute.org/standards/professionals/code-ethics-standards) and [curriculum errata](https://www.cfainstitute.org/programs/candidate-resources/submit-errata)

## Level III pathways

Select **Level III**, then choose **Portfolio Management**, **Private Markets** or **Private Wealth**. Each choice gives you 837 exercises, including 681 shared core exercises and 156 exercises for that pathway.

Mixed rounds include 7 core questions and 3 from your pathway. Mixed tests use the same proportions. For focused practice, choose **Core only**, **Pathway only** or a specific core topic under **Topic**.

Change **Pathway** anytime to switch tracks. Finch remembers each pathway’s unfinished rounds, tests and test history in this browser. Review shows core questions and questions from the selected pathway. Choose **All pathways** to access all 1,149 Level III exercises and resume rounds started before pathway selection was introduced.

## Run locally

Extract the GitHub ZIP, then open `index.html` in a browser. All assets are included. There are no required packages, API keys or build steps.

The GitHub link above follows the latest `main` branch. For the exact version of the hosted demo, open **Your progress → Download Finch source**. The ZIP URL includes the Git commit ID. You can look up that ID in the [commit history](https://github.com/zhiqi-mathias/Finch-CFA-Practice/commits/main/).

For a local development server, run this command in the extracted folder and open [localhost on port 8000](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Finch saves progress in the current browser's local storage. A new device, a different site address or a separately downloaded copy will have separate progress. The app has no account system or analytics.

Click the streak or XP counter to open **Your progress**. **Reset progress** asks for confirmation before clearing Finch data for all levels in this browser. When an older save is incomplete, Finch keeps valid scores, settings and review entries. Bookmarks and mistakes for replaced questions move to equivalent practice. An incompatible round can restart without affecting recorded XP or test history.

## Question bank

| Level | Conceptual questions | Numerical variants | Total |
| --- | ---: | ---: | ---: |
| I | 134 | 1,536 | 1,670 |
| II | 87 | 1,008 | 1,095 |
| III | 93 | 1,056 | 1,149 |
| **All** | **314** | **3,600** | **3,914** |

The calculation section uses 75 templates with 48 input combinations each. Finch shuffles the answer buttons for each new question and varies the numerical rank of correct answers within each template. Level III counts the shared core once.

Finch is an independent study aid. CFA Institute has not reviewed or endorsed it. These are original exercises, and the scores do not predict exam results. Refer to the [CFA Program](https://www.cfainstitute.org/programs/cfa-program) for current exam details.

## Contribute

If you find a mistake, include the level, topic, question text and your reasoning in an issue or pull request. Use original exercises and avoid sharing confidential exam material.

- `bank.js` holds conceptual questions, answers and both explanations. Append new rows to the appropriate topic so existing saved question IDs stay stable.
- `drills.js` defines the original calculation templates and the generator. Keep their order and serial numbers stable.
- `curriculum.js` contains the 2027 sampling targets, source links and new cases and calculations. Append new templates after all existing ones to preserve saved question IDs.
- `app.js` selects rounds, scores responses and saves progress.
- `index.html`, `style.css` and `art.js` provide the interface and illustrations.

Read the [question and release checks](QUALITY.md) and register each new task in `objectives.txt`. Run the checks with Node.js 20 or newer. They exercise the question bank, round selection, scoring, review and saved state. They do not establish that every explanation is financially accurate.

```sh
node test.cjs
```

## License

The [MIT license](LICENSE) covers Finch's code, original questions, explanations and illustrations. The bundled Nunito font is copyright 2014 The Nunito Project Authors and uses the [SIL Open Font License 1.1](OFL.txt).
