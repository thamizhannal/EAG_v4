# Session 2: Modern LLM Internals, Model Behaviour and Structured Outputs

Study notes based on the Session 2 lesson (EAG V4). The lesson's own text and widgets are summarised here, with extra explanations added where a concept needs more room. Items marked Check are points in the lesson that are simplified, inconsistent, or need care.

### Contents

1. [Tokens and tokenization](#s1)
2. [What an LLM does: next-token prediction](#s2)
3. [Reading vs generating (input vs output tokens)](#s3)
4. [Pretraining and the CLM objective](#s4)
5. [Scaling laws and Chinchilla](#s5)
6. [Pretrained vs fine-tuned models](#s6)
7. [Supervised fine-tuning (SFT)](#s7)
8. [RLHF and DPO: teaching taste](#s8)
9. [Model landscape and choosing a model](#s9)
10. [What models still get wrong](#s10)
11. [Structured outputs and validation](#s11)
12. [Assignment and baseline scoring](#s12)
13. [Glossary](#s13)
14. [Interview questions](#s14)

## 1. Tokens and tokenization

A model cannot read raw text. Text must first be cut into pieces called **tokens**, and each token is mapped to an integer ID. The model works only with those IDs and learns a vector for each one.

### Why not characters or words?

The lesson compares three options using the sentence *"Tokenization is an amazing piece of engineering!"*

| Unit | Count for the sentence | Problem |
| --- | --- | --- |
| Characters | 48 | Sequences become very long. Predicting one character at a time needs many more steps (about 47 here). |
| Words | 7 (the widget) / lesson text says 8 Check | Vocabulary is huge (millions of words, names, typos, and new coinages). Unknown words are a problem. |
| Tokens (sub-words) | 9 | A middle ground: common words are one token, rare words are split into familiar pieces. Vocabulary stays manageable (roughly 50k to 200k entries). |

**Tokens per character in the example: 0.19.** A token is often a common word or a piece of a word.

Nine tokens for the example sentence. The lesson's widget shows the same split.

### How tokenizers are built: BPE in one paragraph

Most tokenizers use **Byte Pair Encoding (BPE)**. Start with single characters (or bytes). Count which adjacent pair appears most often in a large training corpus, merge that pair into a new token, and repeat thousands of times. The final list of merges is the vocabulary. Frequent words end up as single tokens; rare words stay as several pieces. The lesson's phrase "finding the most common repeating characters that come together" describes exactly this loop.

**Extra explanation: why this matters.** The tokenizer is fixed before training starts. Its vocabulary decides how many tokens any text costs, so it decides cost, context usage, and speed. Any change to the tokenizer means the model must be trained again.

### Why Hindi (and other languages) cost more tokens

The lesson shows a Hindi sentence that produces many more tokens than the English one. The reason is the tokenizer's training data: if English dominates the corpus, English words become single tokens while Devanagari text is broken into many small byte-level pieces. The lesson summarises this as "all tokenizers start with English words, then focus on the remainder languages." Practical result: the same meaning costs more tokens, more money, and more of the context window in those languages.

Source-code example from the lesson: a FizzBuzz snippet tokenizes reasonably well because keywords and common symbols are frequent in training data.

## 2. What an LLM does: next-token prediction

All modern LLMs (GPT-style, Gemini, Claude and others) do one basic thing: **given a sequence of tokens, predict the next token.** Everything else (chat, code, summaries) is built on top of that loop.

The generation loop. One forward pass produces one new token; that token becomes part of the next input.

**Key rule from the lesson:** for every next-token prediction, "all of the previous tokens must be available." This is why context length matters, and it becomes central when we discuss agents and how they handle long conversations.

### Inside the model (at a high level)

- **Huge number of parameters**, running into billions. Parameters are the learned numbers (weights).
- **Designed to understand, generate and manipulate language.**
- **At their core, machine learning models.** Training means adjusting parameters to reduce a loss, the same idea as Session 1.

Session 1 covered attention (each token looks at other tokens) and position (the order of tokens). Those two ideas are the engine of the Transformer block that repeats many times inside the model.

## 3. Reading vs generating: input tokens vs output tokens

The lesson notes that models like Gemini advertise millions of input tokens but only thousands of output tokens. Two facts explain the gap:

- **Processing (reading) is parallel.** All input tokens are known in advance, so the model can process them together in large matrix operations.
- **Generation is sequential.** Each new token needs the previous one first, and each choice means computing a probability over the whole vocabulary and picking one. This is slower and more costly per token.

**Extra explanation: KV cache.** When generating, the model stores the attention keys and values of earlier tokens (the KV cache) so it does not recompute them on every step. The cache grows with context length and takes memory, which is one reason long outputs and very long contexts are expensive.

**Check:** the lesson's figures (for example 2M input and 16k output) are examples of published limits at the time of writing. Verify current numbers in the provider's documentation before quoting them.

## 4. Pretraining and the CLM objective

**Causal Language Modeling (CLM)**, also called "next-token prediction," is the pretraining objective. The model reads huge amounts of text and is penalised whenever its predicted next token is wrong. Training uses a cross-entropy loss: a low loss means the model gave high probability to the token that actually came next.

All positions are trained in one pass. The mask stops each position from peeking at the answer.

### Masking in training vs inference (the lesson's question)

|  | Training | Inference (chat, generation) |
| --- | --- | --- |
| Sequence | Whole text is known, so all next-token predictions are computed in one parallel pass. | Tokens do not exist yet; they are produced one at a time. |
| Causal mask | Used, to stop each position from seeing the tokens that come after it. | The same causal rule holds, but there are no future tokens to hide, because generation only appends to the end. |
| Purpose | Efficient learning: one pass gives a loss for every position. | Produce output one token at a time. |

**Short answer:** yes, the causal (attention) mask is part of the model's computation in both phases, but during inference it has nothing to hide. Masking is a training trick that makes parallel learning possible. Inference is the sequential loop from section 2.

**Note on "infinite data":** the lesson says "we now have infinite data." This is a figure of speech. Data is large but finite, and it is a key constraint in the scaling section below.

## 5. Scaling laws and Chinchilla

The lesson calls scaling laws "the reason why" large investments were made. The core statement is simple: **if we train larger models over more data, we get predictable performance.**

### Kaplan-style power laws (Figure 1 in the lesson)

Three plots show test loss falling as a power law with each of three factors: **compute**, **dataset size (tokens)**, and **parameters (non-embedding)**. On log-log axes these look like straight lines. For best results all three must be scaled together; if one is held fixed, the others stop helping (a "bottleneck").

**Why this is useful:** you can run cheap experiments on a small model, fit the curve, and predict the final loss of a much larger model with the same architecture. This is how labs decide whether a bigger run is worth the cost.

### Predicting capability (Figure 2 in the lesson)

The lesson shows smaller models on a coding benchmark, a power-law fit through them, and a prediction for GPT-4 that matched its measured result. Treat the figure as an example of the method: fit on small runs, predict a large run.

### Chinchilla: how much data per parameter?

The Chinchilla result (Hoffmann et al., 2022) changed the rule of thumb. Earlier large models were trained on relatively little data for their size. The finding was that for a fixed compute budget, parameters and training tokens should grow **together**, at about **20 training tokens per parameter**.

```
num_training_tokens = 20 * total_parameter_count
# 400M model -> ~8B tokens
# 1B model   -> ~20B tokens
```

Compute for training is commonly estimated as:

```
Training FLOPs  ~=  6 * N * D
N = number of parameters
D = number of training tokens
```

Check with the lesson's widget values: N = 1.3B and D = 13.2B gives 6 × 1.3e9 × 13.2e9 ≈ **1.0e20 FLOPs**, matching the widget. Tokens per parameter is about 10 there, so the widget labels it as under the sweet spot of about 20.

| Parameters | Compute-optimal tokens (lesson Table 3) |
| --- | --- |
| 400 million | 8.0 billion |
| 1 billion | 20.2 billion |
| 67 billion | 1.5 trillion |
| 175 billion | 3.7 trillion |
| 1 trillion | 21.2 trillion |

The lesson's heatmap shows that many models were trained with far too few tokens for their size.

**Check: the "Human Language" formula.** The lesson shows a formula of the form Loss = 1.69 + 406.4/ModelSize + 410.7/Compute, labelled as a human-language version. This is a teaching analogy, not a published law. The real Chinchilla parametric form is `L(N, D) = E + A/N^α + B/D^β`, with E, A, B, α, β fitted to data. Use the second form when you quote the paper.

## 6. Pretrained vs fine-tuned models

After pretraining, the model is a **base model**. It is good at continuing text but not at following instructions. The lesson shows the same prompt answered by both:

| Prompt | Pretrained (base) model | Fine-tuned model |
| --- | --- | --- |
| The cat sat on the | "window, watching the birds outside as the sun began to set." | "mat, purring softly as the sun warmed its fur." |
| What is 2 + 2? | "a common arithmetic problem often taught to young students." | "4." |
| Why did the chicken cross the road? | Explains chicken behaviour. | "To get to the other side!" |
| Write a Python function to add two numbers. | Talks about Python instead of writing code. | `def add(a, b): return a + b` |

The base model is not "wrong" about language; it is answering a different question. It continues the text it was trained to imitate. The lesson's GPT-3 example shows a base model completing a prompt with a list of more questions, while the fine-tuned model writes actual steps.

## 7. Supervised fine-tuning (SFT)

SFT changes the training data from random internet pages to **instruction and response pairs** written by people:

| Input instruction | Ideal response |
| --- | --- |
| Summarize this article for a 5th grader | Clear, age-appropriate summary |
| Write Python code to sort a list | Correct, efficient code with explanations |
| Explain photosynthesis to a beginner | Concise, scientifically accurate explanation |

### Datasets named in the lesson

| Dataset | What it is | What it adds |
| --- | --- | --- |
| OpenAssistant Conversations (2023) | About 161k crowd-sourced dialogues | Real, diverse human queries |
| Dolly 2.0 (Databricks, 2023) | About 15k human-written instruction-response pairs | Business, coding and reasoning tasks |
| Anthropic HH-RLHF SFT data | About 100k dialogue examples annotated for helpfulness and harmlessness | Alignment with helpful and safe behaviour |
| FLAN Collection (Google, 2022-23) | Hundreds of task types (summarisation, reasoning, translation) | Breadth across task formats |
| InstructGPT dataset (OpenAI, 2022) | Proprietary human demonstrations used to tune GPT-3 | Direct instruction-following |

### How much compute does post-training need?

- Pretraining: about **98%** of total compute (hundreds of GPU-years for models like GPT-4 and LLaMA 3, per the lesson).
- Post-training (SFT + RLHF): about **2%**.

This is why SFT is described as an efficient way to unlock abilities already present in the pretrained model. The knowledge is mostly learned earlier; SFT teaches the format and behaviour for using it.

## 8. RLHF and DPO: teaching taste

SFT teaches the model to follow instructions, but many answers can follow an instruction and some are better than others. Two further steps teach which answers people prefer.

|  | RLHF (Reinforcement Learning from Human Feedback) | DPO (Direct Preference Optimization) |
| --- | --- | --- |
| Human input | People rank answers | Same kind of human preferences, as pairs |
| Extra model | A reward model learns to score answers from the rankings | No reward model |
| Training | The language model is tuned with reinforcement learning to earn higher scores | Trained directly on pairs of chosen and rejected answers |
| Trade-off | Powerful but more complex and costlier | Simpler and cheaper |

The three-stage recipe: knowledge, manners, taste.

## 9. Model landscape and choosing a model

The lesson groups models by what they are good for, not by name, because new models appear every month:

- **Frontier reasoning models.** They think before they answer. Slower and costlier, but they solve harder problems.
- **Fast, low-cost models.** Quick and cheap; good for simple tasks that run many times.
- **Open-weight models.** You can run them on your own machine, so your data stays with you.
- **Multi-modal models.** They read images, audio and documents, not only text.

| If the task needs most... | Type to try first | Speed | Cost |
| --- | --- | --- | --- |
| Deep reasoning (planning, tricky code, analysis) | Frontier reasoning model | Slow | High |
| Speed and low cost | Fast, low-cost model | Fast | Low |
| Privacy | Open-weight local model | Medium | None per call |
| Images or audio | Multi-modal model | Medium | Medium |

**Practical rule:** the table is a first guess. The final choice comes from running your own task set on two or three models and comparing success, speed and cost.

## 10. What models still get wrong

Because a model predicts the next token, several limits follow naturally:

- **Letters and counting.** The model sees tokens, not letters. Counting letters in a word can fail.
- **Exact arithmetic.** The model writes numbers that look right. For sums and calculations, let a tool compute.
- **Confident mistakes (hallucination).** A false fact can be stated in a calm voice. Ask for sources and check them.
- **Long inputs.** The model can read millions of tokens but may miss a detail in the middle.
- **Different answers each time.** Sampling adds variety. Your code must expect this.

**Rule:** when a task must be exact, use code or a tool for the exact part, and use the model for the language part.

### Extra explanation: sampling and temperature

At each step the model gives a probability for every candidate token. A sampler picks one. *Temperature* controls how sharp the choice is: low temperature favours the most likely token (more repeatable), high temperature spreads probability (more varied). Setting temperature to 0 is close to greedy decoding, though not always perfectly deterministic on every provider.

## 11. Structured outputs and validation

Structured outputs make the model's reply machine-readable. The lesson calls them the basis of every agentic application: a program can only act on data it can parse. JSON is the common format.

```
{
  "Title": "The Cuckoo's Calling",
  "Author": "Robert Galbraith",
  "Genre": "classic crime novel",
  "Detail": {
    "Publisher": "Little Brown",
    "Publication_Year": 2013,
    "ISBN-13": "9781408704004",
    "Language": "English",
    "Pages": 494
  },
  "Price": [
    { "type": "Hardcover", "price": 16.65 },
    { "type": "Kindle Edition", "price": 7.03 }
  ]
}
```

Notice the building blocks: objects (`{}`), arrays (`[]`), strings (quoted), numbers (unquoted).

The four-step loop. Never trust a reply you have not checked.

### Worked example: the invoice schema from the lesson

```
Schema:  { "invoice_id": string, "amount": number, "status": "paid" | "open" }

Reply A: Sure! Here is the data: {"invoice_id":"INV-204","amount":1250,"status":"paid"}
         -> FAIL: extra text before the JSON. Parsing the whole reply fails.

Reply B: {"invoice_id":"INV-204","amount":"1250","status":"paid"}
         -> FAIL: wrong type. amount is a string, not a number.

Reply C: {"invoice_id":"INV-204","amount":1250,"status":"pending"}
         -> FAIL: bad value. "pending" is not in the allowed set.

Reply D: {"invoice_id":"INV-204","amount":1250,"status":"paid"}
         -> PASS.
```

A minimal validator in Python, using the standard library only:

```
import json

ALLOWED_STATUS = {"paid", "open"}

def validate_invoice(text: str) -> dict:
    data = json.loads(text)                  # fails on extra text, as in Reply A
    if not isinstance(data.get("invoice_id"), str):
        raise ValueError("invoice_id must be a string")
    if not isinstance(data.get("amount"), (int, float)) or isinstance(data.get("amount"), bool):
        raise ValueError("amount must be a number")
    if data.get("status") not in ALLOWED_STATUS:
        raise ValueError("status must be 'paid' or 'open'")
    return data

def get_invoice(ask_model, prompt, max_tries=3):
    error = None
    for _ in range(max_tries):
        msg = prompt if error is None else f"{prompt}\nYour last reply was invalid: {error}. Return only JSON."
        reply = ask_model(msg)               # ask_model is your call to the LLM
        try:
            return validate_invoice(reply)
        except (json.JSONDecodeError, ValueError) as e:
            error = str(e)
    raise RuntimeError(f"No valid reply after {max_tries} tries: {error}")
```

### Streaming and validation

- **Streaming** shows text while it arrives, so the user does not wait. But **validate only when the reply is complete**; a half-received JSON object is not valid yet.
- Many model APIs can enforce a JSON schema for you. Still validate in your own code, because the schema enforcement can differ by provider and your code is the last line of defence.

## 12. Assignment and baseline scoring

From Session 1 you created a baseline task set for a customer-operations assistant. In this session you use it:

1. Open your Session 1 Chrome extension (or make a new one).
2. Connect it to a free model, such as Gemini Flash or a local Ollama model.
3. Add streaming.
4. Make the model return JSON that follows a schema. Validate every reply, and retry once with the error message when validation fails.
5. Run the baseline task set on **two models**. Record success, valid-JSON rate, latency and cost.
6. Record a short demo video, and put the results table in your repository.

| Measure | How to record it |
| --- | --- |
| Success | Tasks passed, out of the total |
| Valid JSON | Replies that passed validation on the first try (rate = that count ÷ total) |
| Latency | Seconds from request to complete reply |
| Cost | Tokens in and out, times the price per token |

Keep these numbers. Later sessions will compare every new feature against them.

## 13. Glossary

| Term | Meaning |
| --- | --- |
| Token | A piece of text (word, sub-word or symbol) mapped to an integer ID. |
| Tokenizer / BPE | The fixed procedure that splits text into tokens, built by repeatedly merging frequent pairs. |
| Vocabulary | The full list of tokens a model knows (tens of thousands to hundreds of thousands). |
| Parameters (weights) | The learned numbers inside the model; "1B" means about one billion of them. |
| Context window | The maximum number of tokens the model can take into account at once. |
| Next-token prediction (CLM) | Pretraining objective: predict each token from the ones before it. |
| Causal mask | Attention rule that stops a position from seeing later tokens. |
| Loss (cross-entropy) | How wrong the model's predicted probabilities were for the true next token. Training lowers it. |
| Scaling law | A predictable, usually power-law relation between loss and compute, data and parameters. |
| Chinchilla-optimal | About 20 training tokens per parameter for a given compute budget. |
| Base (pretrained) model | Model that continues text but does not yet reliably follow instructions. |
| SFT | Supervised fine-tuning on instruction and response pairs. |
| RLHF | Learn a reward model from human rankings, then tune the model to earn higher reward. |
| DPO | Train directly on chosen-versus-rejected answer pairs; no separate reward model. |
| Reasoning model | A model that spends extra computation thinking before it answers. |
| Open-weight model | A model whose weights you can download and run yourself. |
| Multi-modal | Accepts or produces more than text (images, audio, documents). |
| Sampling / temperature | How the next token is chosen from the probabilities; temperature controls randomness. |
| KV cache | Stored attention keys and values for earlier tokens, so generation does not recompute them. |
| Hallucination | A fluent but false output, stated with confidence. |
| JSON schema | A description of the fields, types and allowed values a JSON reply must have. |
| Streaming | Sending the reply to the user as tokens are generated, instead of waiting for the end. |

## 14. Interview questions

Answers are short model answers. Practise saying them in your own words.

### Tokens and tokenization

Q1. Why do LLMs use tokens instead of characters or words?

Characters make sequences too long and need many more prediction steps. Whole words give a huge vocabulary and cannot handle unseen words. Sub-word tokens balance both: common words are single tokens, and rare words are built from smaller pieces, so the vocabulary is bounded and any text can be represented.

Q2. How does Byte Pair Encoding work?

Start from single characters or bytes. Repeatedly find the most frequent adjacent pair in the training corpus and merge it into a new token. Stop after a fixed number of merges. The learned merges form the vocabulary and the splitting rule.

Q3. Why does the same sentence cost more tokens in Hindi than in English?

The tokenizer is trained on a corpus that is mostly English, so English words become single tokens while other scripts get split into many smaller pieces. The result is more tokens for the same meaning, which means higher cost and more context used.

Q4. Why is tokenization a problem for counting letters?

The model operates on tokens, not letters. A token such as "strawberry" may be split into pieces that hide the individual letters, so letter-level questions are harder. Tools or code are more reliable for exact character counts.

### Next-token prediction and generation

Q5. What is the core objective of an LLM during pretraining?

Causal language modelling: given the tokens so far, predict the next token. Training minimises the cross-entropy loss across all positions of a large text corpus.

Q6. Why are input tokens cheap to process but output tokens expensive?

Input tokens are known in advance and can be processed in parallel. Output tokens are generated one at a time; each step needs the previous token, a full forward pass, and sampling from the vocabulary. The KV cache also grows with output length.

Q7. Do we use masking during inference? What is the difference between masking and inference?

Masking is a training technique that lets one forward pass produce a prediction at every position, while each position is blocked from seeing future tokens. Inference is the autoregressive generation loop: produce one token, append it, and repeat. The causal rule still applies, but there are no future tokens to hide during generation, so the mask is effectively the normal left-to-right behaviour.

Q8. Why must all previous tokens remain available at every step?

Each prediction is conditioned on the whole prefix. If earlier tokens are dropped or truncated, the model loses information it needs. This is why context management is central in agents: long histories must be summarised, trimmed or retrieved carefully.

Q9. What is temperature, and what happens at 0?

Temperature rescales the probability distribution before sampling. Low values make the most likely token dominate, giving more repeatable output; high values flatten the distribution for more variety. At 0 the model is close to greedy decoding, though providers may not guarantee identical output every time.

### Scaling laws

Q10. What is a scaling law and why do labs care?

A scaling law is an empirical relation, usually a power law, between training loss and compute, dataset size and parameter count. Labs care because it lets them run small experiments and predict the loss of a much larger run before spending the full budget.

Q11. What did Chinchilla change?

It showed that for a fixed compute budget, models were often too large for the data they were trained on. The compute-optimal rule is to scale parameters and training tokens together, roughly 20 tokens per parameter. Many earlier models were undertrained.

Q12. Estimate training compute for a 7B-parameter model trained on 140B tokens.

Use 6 × N × D = 6 × 7e9 × 1.4e11 = 5.88e21 FLOPs. Note that 140B tokens is 20 tokens per parameter, which is the compute-optimal ratio.

Q13. What is the risk of training on too much data for a small model ("200:1")?

The model is potentially overtrained: extra data gives diminishing returns for its size, and the same compute could have produced a larger model that does better. It can also make the model harder to adapt, though this depends on the case.

### Pretraining, SFT, RLHF, DPO

Q14. What is the difference between a base model and an instruction-tuned model?

A base model continues text in the style of its training data, so a question may be answered with more questions. An instruction-tuned model has been trained on instruction and response pairs, so it treats the input as a task and answers it.

Q15. Why is SFT cheap compared to pretraining?

SFT uses a much smaller, curated dataset and far fewer training steps. Most knowledge is already in the pretrained weights; SFT teaches format and behaviour. The lesson puts post-training at about 2% of total compute.

Q16. What is the difference between RLHF and DPO?

Both use human preferences. RLHF trains a separate reward model from rankings and then optimises the language model with reinforcement learning against it. DPO skips the reward model and trains the language model directly on chosen-versus-rejected pairs, which is simpler and cheaper.

Q17. Pretraining gives knowledge, SFT gives manners, preference training gives taste. Explain each in one sentence.

Pretraining learns language and facts by predicting text. SFT teaches the model to respond as an assistant to instructions. Preference training teaches which of several acceptable answers people like better.

Q18. Why might a fine-tuned model still hallucinate?

Fine-tuning shapes how the model answers, but it does not guarantee factual accuracy. The model still produces the most probable continuation, and a plausible wrong answer can have high probability. Grounding (retrieval, tools, citations) and checking are needed.

### Model choice and behaviour

Q19. How would you choose a model for a new product?

Start from the task's main need (reasoning, speed and cost, privacy, or multi-modal input) to pick a model type. Then run your own task set on two or three candidates and compare success rate, valid output rate, latency and cost. Choose on measured results, not on names.

Q20. When would you use an open-weight local model?

When data must stay on your own infrastructure, when you need predictable cost at high volume, or when you need control over the model. The trade-off is that you manage hardware, updates and often accept lower capability than the best hosted models.

Q21. Which tasks should not be left to a model alone?

Exact arithmetic, exact counts, lookups in authoritative data, and anything that must be reproducible. Use code or tools for the exact part and the model for language, explanation and orchestration.

### Structured outputs and validation

Q22. Why are structured outputs important for agentic applications?

An agent has to parse the model's reply and act on it: call a function, store a field, trigger a step. Free text cannot be reliably parsed. A schema makes the reply predictable, so the program can check and use it.

Q23. Describe the validate-and-retry loop.

Send the prompt and schema, parse the reply as JSON, validate each field's presence, type and allowed values, and if it fails, send the error message back and ask again. Stop after a small fixed number of attempts and handle the failure explicitly, for example by falling back or logging it.

Q24. If the API can enforce a schema, why still validate?

Enforcement may not cover every rule (for example value ranges or cross-field checks), may differ between providers or model versions, and can change over time. Your code is the last line of defence, and it is cheap to run.

Q25. Why should you validate only after streaming completes?

A partial JSON object is not valid JSON, so validation would fail on text that is still arriving. Stream the text to the user for responsiveness, then parse and validate the full reply.

Q26. Design a retry policy for invalid JSON.

Retry once or twice, include the specific validation error in the next prompt, keep the schema in the prompt, and lower the temperature if the output is inconsistent. After the limit, return a controlled error instead of passing bad data downstream. Track the valid-JSON rate so regressions show up.

### Evaluation

Q27. How would you compare two models fairly?

Use the same task set, the same prompts and the same validation rules. Run each task several times because outputs vary. Record success, valid-JSON rate on the first try, latency (median and tail), and cost from input and output token counts. Compare on all four, not on one.

Q28. Why record the valid-JSON rate on the first try?

Retries hide failures and add latency and cost. The first-try rate shows how reliable the model is on its own, which is the number that affects user experience and cost in production.

## Sources

Lesson: "Session 2 - Modern LLM Internals, Model Behaviour & Structured Outputs" (EAG V4, course material). External references mentioned: Kaplan et al. (2020), scaling laws for neural language models; Hoffmann et al. (2022), Chinchilla, training compute-optimal large language models; Rafailov et al. (2023), Direct Preference Optimization; Andrej Karpathy's tokenization video (linked in the lesson).