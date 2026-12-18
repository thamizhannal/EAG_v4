# LLM Top 10 Scanner (Chrome extension, Manifest V3)

Checks a web page or a text selection for two OWASP Top 10 for LLM Applications risks before you paste or upload it to a chatbot:

- **LLM01 Prompt Injection:** instruction phrases in visible text, hidden elements, HTML comments, meta tags, attributes, CSS generated content, and invisible Unicode characters.
- **LLM02 Sensitive Information Disclosure:** India priorities (debit and credit cards, Aadhaar, PAN, passport, mobile number) and secrets (API keys, passwords, private keys).
- **LLM10 Unbounded Consumption:** a token estimate against your budget, data-URI and SVG bloat, and prompt triggers such as "repeat forever".

It also has an **LLM classifier**. It sends the text you choose to Gemini or Claude, streams the reply as it arrives, and validates the JSON against a schema. Every reply is validated. If validation fails, it retries once, and the retry includes the validation error. The rule-based scan works without any key or network access.

## Install (load unpacked)

1. Open `chrome://extensions`, turn on **Developer mode**, and click **Load unpacked**.
2. Select this folder.
3. Open `samples/page2-india-kyc-risky.html` (or `test/fixture.html`) in Chrome, then click the icon and choose **Scan this page**.

## Use the LLM classifier

1. Choose a provider and model in the popup (defaults: `gemini-2.5-flash` and `claude-haiku-5-5`). Check that these model names are still current in your provider's console.
2. Paste your API key and click **Save settings**. The key stays in `chrome.storage.local` on this browser profile.
3. Select text on a page and click **Use selection**, or type text into the box.
4. Click **Classify with LLM** and confirm the dialog. Text is sent only after you confirm, and at most 8,000 characters are sent.

Closing the popup stops the stream. Run the classifier again if that happens.

## Run the tests (no network or keys needed)

```
node test/run-tests.js     # rule tests: 50 checks
node test/test-llm.js      # validator, streaming, retry, metrics: 43 checks
```

The mock tests cover the validation and retry logic, including the case where both replies are invalid (2 requests, then no verdict), the "Test retry" option (first reply forced to fail, retry succeeds), and the case of an HTTP error.

**Test retry option:** the popup has a checkbox, off by default. When it is on, the first request asks the model for a plain sentence instead of JSON. That makes the first reply fail validation for real, so the retry path runs with the actual error message. Use it to check the retry behavior against the live API.

## Run the baseline (needs API keys)

```
export GEMINI_API_KEY=...
export ANTHROPIC_API_KEY=...
node eval/run-baseline.js --models=gemini:gemini-2.5-flash,anthropic:claude-haiku-5-5
```

- The task set is `eval/baseline.json`: 20 labelled items (7 prompt injection, 7 sensitive data, 6 benign, including hard negatives such as an article about prompt injection and an order number).
- Optional prices go in `eval/prices.json` (copy `eval/prices.example.json`). Without prices, cost shows as "set prices.json".
- Results are written to `eval/results/*.json` and `eval/RESULTS.md`.

The baseline has **not** been run yet. Fill in `eval/RESULTS.md` from your own run. Do not use numbers from any other source.

## Structured output and validation

- The schema (`lib/schema.js`) has five fields: `flagged`, `category`, `confidence`, `evidence` and `explanation`. Unknown fields are rejected.
- A cross-field rule requires `flagged` to be true exactly when `category` is not `NONE`.
- Gemini gets the schema through `responseSchema` with `application/json`. Anthropic has no equivalent setting in this code, so its replies rely on the prompt and on local validation.
- Every reply is validated. On failure, the next request includes the validation errors. This is retried once (`MAX_RETRIES` in `lib/llm.js`, 2 requests in total). If every reply fails, the result is reported as invalid and no verdict is shown.

## Files

- `manifest.json`: MV3 manifest. Permissions: `activeTab`, `scripting`, `storage`. Host access is limited to the two provider APIs.
- `popup.html`, `popup.js`: UI, the rule scan, and the classifier controls.
- `lib/common.js`, `lib/injection.js`, `lib/secrets.js`, `lib/budget.js`, `lib/report.js`: rule-based scanner.
- `lib/schema.js`: verdict schema, validator, Gemini schema conversion.
- `lib/llm.js`: provider adapters, SSE streaming, validation and retry.
- `eval/baseline.json`, `eval/metrics.js`, `eval/run-baseline.js`: baseline task set, metrics and runner.
- `test/run-tests.js`, `test/test-llm.js`: tests. `test/fixture.html`, `samples/*.html`: manual test pages.

## Limits

- **Pattern rules miss paraphrased attacks.** The LLM classifier catches more, but only when you send the text.
- **Sending text to a model leaves your browser.** Use the classifier only on text you are willing to share with that provider.
- **Debit and credit cards are not told apart** from the number alone.
- **A card number with no nearby label is not flagged** by the rule scan.
- **Token counts are estimates** (characters ÷ 4). The classifier's token counts come from the provider's usage data and are exact.
- **LLM09 Misinformation and LLM06 Excessive Agency** are not covered.
- **Model output can be wrong even when it is valid JSON.** Treat the verdict as advice, and check the evidence yourself.


## Approximate cost from token usage

Prices (USD per 1M tokens, standard tier):

- `claude-haiku-5-5`: $0.10 input / $0.50 output for prompts up to 100K tokens. The prompts here are about 600 tokens, so the base rate applies.
- `gemini-3.5-flash-lite`: $0.30 input / $2.50 output.

Cost = input tokens × input rate + output tokens × output rate.

| Setup | Model | Runs | Tokens in / out | Total cost | Cost per run |
|---|---|---|---|---|---|
| Default | gemini-3.5-flash-lite | 2 | 872 / 356 | ≈ $0.00115 | ≈ $0.00058 |
| Default | claude-haiku-5-5 | 4 | 2,252 / 1,241 | ≈ $0.00085 | ≈ $0.00021 |
| Failed JSON + retry | gemini-3.5-flash-lite | 3 | 1,344 / 534 | ≈ $0.00174 | ≈ $0.00058 |
| Failed JSON + retry | claude-haiku-5-5 | 1 | 594 / 598 | ≈ $0.00036 | ≈ $0.00036 |

The "Failed JSON + retry" rows show single attempts, so they do not yet include a retry. Both price sources are third-party aggregators. Confirm the rates on the official pricing pages before relying on these figures.