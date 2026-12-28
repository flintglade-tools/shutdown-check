# Shutdown check

Finds the AI model names in your code that are switched off, or will be soon, and says what to use instead.

`tts-1` and `gpt-4o-mini-tts` end on January 6, 2027. `gpt-4o`, `gpt-4o-mini`, `gpt-4.1` and `gpt-4.1-mini` end on January 14.

```
npx --allow-git=all github:flintglade-tools/shutdown-check
```

```
tts-1  ends in 9 days (2027-01-06), OpenAI suggests gpt-realtime-2.1-mini
  The listed replacement does not work at /v1/audio/speech, so changing the name alone fails.
  src/speak.py:89  model="tts-1",
```

[Check a repository or a folder in your browser](https://shutdown-check.flintglade-tools.workers.dev/)

## Every week on GitHub

Save this as `.github/workflows/shutdowns.yml`. GitHub emails you when your code names a model that ends within 90 days.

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

| Input | Command line | Default | |
|---|---|---|---|
| `within` | `--within 90` | `90` | Days ahead to look |
| `fail` | `--strict` | `false` | Fail when code names such a model. Tests, examples and documents don't count |
| `path` | the folder's name | `.` | Folder to look in |
| | `--json` | | Findings as JSON |
| | `--offline` | | Use the dates in this repository |

## Keep the old answers

After a model is switched off nobody can ask it anything again. `keep.py` saves its answers first, with your own API key. It needs Python 3.9.

```
curl -LO https://raw.githubusercontent.com/flintglade-tools/shutdown-check/main/keep.py
export OPENAI_API_KEY=your-key

python keep.py record prompts.jsonl --model gpt-4o --times 3
python keep.py compare kept/gpt-4o --model gpt-6-luna
python keep.py speak lines.txt --model tts-1 --voice nova --voice onyx
```

- **record** saves the full replies, settings and times in `kept/gpt-4o/answers.jsonl`, and checksums in `manifest.json`. A line of `prompts.jsonl` is plain text, `{"id": "refund-1", "messages": [...], "temperature": 0}`, or a line from an OpenAI Batch file.
- **compare** asks the new model the same questions and writes `report.html` with both answers side by side, the biggest changes first. Add `--drop temperature` if the new model refuses a setting.
- **speak** saves a recording of each line of text in each voice.

If it stops halfway, run the same command again.

**If your paper used one of these models,** record your published prompts now, several times each, and put the folder beside your code or data.

## Dates

[JSON](https://shutdown-check.flintglade-tools.workers.dev/dates.json), [calendar](https://shutdown-check.flintglade-tools.workers.dev/shutdowns.ics), [table](https://flintglade.com/ai-shutdowns/)

Sources: [OpenAI](https://developers.openai.com/api/docs/deprecations), [Anthropic](https://platform.claude.com/docs/en/about-claude/model-deprecations), [Google](https://ai.google.dev/gemini-api/docs/deprecations). Azure, Amazon Bedrock and other resellers set their own dates.

## What to change

- [Leaving tts-1](https://flintglade.com/ai-shutdowns/openai-tts-1/)
- [Leaving gpt-4o and gpt-4.1](https://flintglade.com/ai-shutdowns/gpt-4o/)
- [Leaving whisper-1](https://flintglade.com/ai-shutdowns/whisper-1/)

[MIT](LICENSE)
