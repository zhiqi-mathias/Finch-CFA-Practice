# Finch · CFA practice

[**Start a practice round**](https://finch-cfa-study.quick-badge-0539.chatgpt.site/)

Finch is a free, open-source study app for CFA Levels I, II and III. Pick a level and a topic, then answer ten multiple-choice questions. When you miss one, choose **Standard** for the reasoning and calculation or **Simple** for a short explanation in plain language. You can switch between them after checking your answer.

- **Practice** mixes topics or focuses on one subject. Each level keeps its own progress.
- **Tests** offers untimed sets of up to 40 questions, with a score and a chance to retry mistakes.
- **Review** collects missed questions and bookmarks. Answer a missed question correctly to clear it from the list.

On a keyboard, press **A**, **B** or **C** to select an answer. Press **Enter** to check it, then **Enter** again to continue. On a phone, use **Settings** to change levels, pathways, topics or explanations.

## Level III pathways

Select **Level III**, then choose **Portfolio Management**, **Private Markets** or **Private Wealth**. Each choice gives you 564 shared core exercises and 101 exercises for that pathway, including numerical variants.

Mixed rounds include 7 core questions and 3 from your pathway. Mixed tests use the same proportions. For focused practice, choose **Core only**, **Pathway only** or a specific core topic under **Topic**.

Change **Pathway** anytime to switch tracks. Finch remembers each pathway’s unfinished rounds, tests and test history in this browser. Review shows core questions and questions from the selected pathway. Choose **All pathways** to access all 867 Level III exercises and resume rounds started before pathway selection was introduced.

## Run locally

Download and extract the source ZIP, then open `index.html` in a browser. All assets are included. There are no required packages, API keys or build steps.

For a local development server, run this command in the extracted folder and open [localhost on port 8000](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Finch saves progress in the current browser's local storage. A new device, a different site address or a separately downloaded copy will have separate progress. Clearing site data removes saved rounds. The app has no account system or analytics.

## Question bank

| Level | Conceptual questions | Numerical variants | Total |
| --- | ---: | ---: | ---: |
| I | 58 | 960 | 1,018 |
| II | 51 | 816 | 867 |
| III | 51 | 816 | 867 |
| **All** | **160** | **2,592** | **2,752** |

The calculation section uses 54 templates with 48 input combinations each. This lets you practice a method with different numbers. Level III covers multiple-choice exercises only.

Finch is an independent study aid. CFA Institute has not reviewed or endorsed it. These are original exercises, and the scores do not predict exam results. Refer to the [CFA Program](https://www.cfainstitute.org/programs/cfa-program) for current exam details.

## Contribute

If you find a mistake, include the level, topic, question text and your reasoning in an issue or pull request. Use original exercises and avoid sharing confidential exam material.

- `bank.js` holds conceptual questions, answers and both explanations. Append new rows to the appropriate topic so existing saved question IDs stay stable.
- `drills.js` generates calculation questions. Append new templates and check the rounded choices for collisions.
- `app.js` selects rounds, scores responses and saves progress.
- `index.html`, `style.css` and `art.js` provide the interface and illustrations.

Run the checks with Node.js 20 or newer. They exercise the question bank, round selection, scoring, review and saved state. They do not establish that every explanation is financially accurate.

```sh
node test.cjs
```

## License

The [MIT license](LICENSE) covers Finch's code, original questions, explanations and illustrations. The bundled Nunito font is copyright 2014 The Nunito Project Authors and uses the [SIL Open Font License 1.1](OFL.txt).
