# Shutdown check

Finds the AI model names in your code that are switched off, or will be soon, and says what their makers suggest instead.

The next dates from OpenAI's own page: `tts-1` and `gpt-4o-mini-tts` end on January 6, 2027. `gpt-4o`, `gpt-4o-mini`, `gpt-4.1` and `gpt-4.1-mini` end on January 14.

```
npx github:flintglade-tools/shutdown-check
```

```
tts-1  ends in 9 days (2027-01-06), OpenAI suggests gpt-realtime-2.1-mini
  The listed replacement does not work at /v1/audio/speech, so changing the name alone fails.
  src/speak.py:89  model="tts-1",
```

There is also [a web page](https://shutdown-check.flintglade-tools.workers.dev/) that checks a GitHub repository, a folder or pasted code in your browser.

## Every week on GitHub

Save this as `.github/workflows/shutdowns.yml`. The run fails when your code names a model that ends within 90 days, so GitHub emails you.

```yaml
on:
  schedule: [{ cron: "0 8 * * 1" }]
  workflow_dispatch:
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: flintglade-tools/shutdown-check@v1
        with: { within: 90, fail: true }
```

| Input | Default | What it does |
|---|---|---|
| `within` | `90` | How many days ahead to look |
| `fail` | `false` | Fails the run when code names such a model. Tests, examples and documents never fail it |
| `path` | `.` | The folder to look in |

On the command line these are `--within 90`, `--strict` and the folder's name. `--json` gives the findings as data, and `--offline` uses the dates in this repository instead of fetching the latest.

## Keep the old answers

After a model is switched off nobody can ask it anything again. `keep.py` saves its answers first, with your own API key, and then compares them with the new model. It is one file and needs only Python 3.9.

```
curl -LO https://raw.githubusercontent.com/flintglade-tools/shutdown-check/main/keep.py
export OPENAI_API_KEY=your-key

python keep.py record prompts.jsonl --model gpt-4o --times 3
python keep.py compare kept/gpt-4o --model gpt-6-luna
python keep.py speak lines.txt --model tts-1 --voice nova --voice onyx
```

- **record** saves each prompt's full replies, settings, time and request number in `kept/gpt-4o/answers.jsonl`, and a checksum of each file in `manifest.json`. A line of `prompts.jsonl` can be plain text, `{"id": "refund-1", "messages": [...], "temperature": 0}`, or a line from an OpenAI Batch file.
- **compare** asks the new model the same questions and writes `report.html` with both answers side by side, the biggest changes first. Add `--drop temperature` if the new model refuses a setting.
- **speak** saves one recording for each line of text and each voice.

It says how many requests it will send and waits for your yes. If it is interrupted, run the same command again and it carries on.

**If your paper used one of these models,** record your published prompts now, several times each, and put the folder beside your code or data.

## The dates

[`dates.json`](dates.json) is read once a day from the deprecation pages of [OpenAI](https://developers.openai.com/api/docs/deprecations), [Anthropic](https://platform.claude.com/docs/en/about-claude/model-deprecations) and [Google](https://ai.google.dev/gemini-api/docs/deprecations). It holds only announced end dates. A date given as "not sooner than" is left out. The same file is at `https://shutdown-check.flintglade-tools.workers.dev/dates.json`, and as [a calendar](https://shutdown-check.flintglade-tools.workers.dev/shutdowns.ics) you can subscribe to.

Azure, Amazon Bedrock and other companies that resell these models set their own dates, which are not included.

## What to change

- [Leaving tts-1](https://flintglade.com/ai-shutdowns/openai-tts-1/)
- [Leaving gpt-4o and gpt-4.1](https://flintglade.com/ai-shutdowns/gpt-4o/)
- [Leaving whisper-1](https://flintglade.com/ai-shutdowns/whisper-1/)

MIT licence. Made by [Flintglade](https://flintglade.com).
