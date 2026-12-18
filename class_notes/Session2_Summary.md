# Session 2: Modern LLM Internals, Model Behaviour & Structured Outputs

**Course:** Agentic AI (EAG V4), Session 2
**Prerequisite (Session 1):** A network learns by lowering a loss step by step. Attention lets each token look at the other tokens. Position tells the model the order of tokens.

---

## 1. Overview

This session covers four ideas, in order:

1. **Tokens:** how text becomes numbers the model can read.
2. **Pretraining:** how a model learns to predict the next token, and why scale helps.
3. **Post-training:** how a raw next-token predictor becomes a useful assistant (SFT, RLHF, DPO).
4. **Structured outputs:** how to make the model return data your code can trust, then how to score model choices.

---

## 2. Tokens

### 2.1 Why tokens?

A model needs a unit to read and predict. There are three options:

| Unit | Example sentence: "Tokenization is an amazing piece of engineering!" | Trade-off |
|---|---|---|
| Characters | 48 | Very long sequences; the model must run about 47 times for one sentence |
| Words | 7 (the slide says 8 on one page; see note below) | Huge vocabulary; millions of possible words, so prediction is hard |
| Tokens | 9 | A middle ground: a fixed vocabulary that can build any text |

**Note:** The course slides give 8 words on one page and 7 words on another. Counting by whitespace gives 7 words. The "8" is likely from counting the "!" as a word.

### 2.2 What a tokenizer does

- A tokenizer splits text into subword pieces and maps each piece to an integer ID.
- Tokenization finds the most common repeating character sequences and builds a vocabulary from them. Byte-Pair Encoding (BPE) is the standard method (Sennrich et al., 2016).
- Example split: `Token | ization | _is | _an | _amazing | _piece | _of | _engineering | !`. A leading space is part of the token (shown as `_` above).

### 2.3 Why this matters for languages

- Tokenizers are usually trained on English-heavy text first. English words therefore become few tokens.
- Other languages, such as Hindi, use more tokens for the same meaning. This makes them cost more to process and uses up more of the context window.
- Code and numbers also tokenize unevenly. The same string can split differently depending on spacing and capitalization (for example `Egg`, `egg`, `EGG`).

### 2.4 Tokens per character (math)

$$\text{tokens per character} = \frac{\text{number of tokens}}{\text{number of characters}} = \frac{9}{48} \approx 0.19$$

Rough rule of thumb: one token is often a common word or part of a word. The exact count depends on the tokenizer.

### 2.5 Input versus output tokens

- Modern models can **read** millions of input tokens (the slide cites about 2M for a Gemini model) but **generate** far fewer output tokens (about 16k for the same model). The figures are from the slide and will change over time.
- **Reading** a long input is one forward pass over all tokens, and it can run in parallel.
- **Generating** is sequential. Each new token needs a sampling step over the whole vocabulary, and each step depends on the previous one. This is why output is costlier and slower than input.

---

## 3. What is an LLM?

- An LLM (also called a GenAI model) has **billions of parameters** (the weights it learns).
- It is designed to understand, generate and manipulate language.
- At its core it is a **machine learning model**: it maps a sequence of input tokens to a probability distribution over the next token.

**Key rule:** For each next-token prediction, all previous tokens must be available. This is the basis of the context window. It is also why context length matters for agents: the longer the history, the more the model must process at each step.

---

## 4. Pretraining: Causal Language Modelling (CLM)

### 4.1 The objective

Given a sequence of tokens, the model learns to predict the next token at each position.

Example: input `recite the first law $`. The model outputs one token at a time, and each output is appended to the input before the next prediction.

**Added explanation (not on the slide):**
- The model outputs a probability distribution over the whole vocabulary.
- The training loss is usually the **cross-entropy** between the predicted distribution and the actual next token. Lower cross-entropy means the model assigned higher probability to the correct token.
- During training, a **causal mask** hides future tokens at each position. This lets one forward pass train all positions in parallel while still forbidding the model from peeking ahead.

### 4.2 Masking: training versus inference

The slide asks whether masking is used during inference. The answer:

- **Training:** the causal mask hides future tokens, so the model learns to predict each token from its past only.
- **Inference (generation):** the model still only sees past tokens. It generates one token, appends it, and repeats. The causal mask still applies, which is the same logic. In practice, a **KV cache** stores past computations so earlier tokens are not recomputed.
- **Masked language modelling** (as in BERT) is different. It hides random tokens in the middle of a sentence and predicts them. CLM (used by GPT-style models) predicts only the next token.

### 4.3 Scaling laws

The main idea: **if you train larger models on more data with more compute, the loss falls predictably.**

The course shows three empirical power laws (Kaplan et al., 2020). Loss $L$ falls as a power of each factor:

$$L(N) \approx \left(\frac{N_c}{N}\right)^{\alpha_N}, \qquad L(D) \approx \left(\frac{D_c}{D}\right)^{\alpha_D}, \qquad L(C) \approx \left(\frac{C_c}{C}\right)^{\alpha_C}$$

Here $N$ is the number of non-embedding parameters, $D$ is the dataset size in tokens, and $C$ is compute. The $N_c$, $D_c$, $C_c$ values and exponents are fitted constants. The slide's figure shows exponents of about 0.076 (parameters), 0.095 (dataset) and 0.050 (compute).

**Why it matters:**
- You can run small experiments and predict the final loss of a larger model with the same architecture. This lets labs plan large training runs.
- The GPT-4 technical report (OpenAI, 2023) shows the same kind of prediction: a power law fitted on smaller models predicted GPT-4's coding performance.
- To get the best performance, **model size, dataset size and compute must grow together**. Scaling only one factor leaves the others as bottlenecks.

### 4.4 The Chinchilla result

Earlier scaling work suggested making models very large and training them on relatively little data. The Chinchilla paper (Hoffmann et al., 2022) found that many large models were **undertrained**. For compute-optimal training:

$$\text{training tokens} \approx 20 \times \text{parameters}$$

Examples from the course table:
- A 400M-parameter model should see about 8B tokens.
- A 1B-parameter model should see about 20B tokens.

**Compute estimate (math):** Training compute for a transformer is roughly

$$C \approx 6 \, N \, D$$

where $N$ is parameters and $D$ is training tokens. The 6 comes from about 2 FLOPs per parameter per token for the forward pass and about 4 for the backward pass.

**Worked check (1B model):**
$$C \approx 6 \times (1 \times 10^9) \times (20.2 \times 10^9) \approx 1.21 \times 10^{20} \text{ FLOPs}$$
This matches the course table entry (1.21e+20).

**Combining the two rules:** With $D = 20N$:
$$C \approx 6N(20N) = 120N^2 \quad \Rightarrow \quad N \approx \sqrt{\frac{C}{120}}$$

So for a fixed compute budget, the optimal model size grows with the square root of compute, and the data grows with it too.

**Slide 13 widget check (1.3B parameters, 13.2B tokens):**
$$C \approx 6 \times 1.3 \times 10^9 \times 13.2 \times 10^9 \approx 1.03 \times 10^{20} \approx 1.0 \times 10^{20}, \qquad \frac{13.2\text{B}}{1.3\text{B}} \approx 10 \text{ tokens per parameter}$$
The widget shows 10 tokens per parameter. The sweet spot it refers to is about 20.

**Parametric loss form (Chinchilla):** The course gives a simplified "Human language" form $\text{Loss} = 1.69 + \frac{406.4}{\text{ModelSize}} + \frac{410.7}{\text{Compute}}$ and a "PhD language" form. The PhD form is:
$$L(N,D) = E + \frac{A}{N^{\alpha}} + \frac{B}{D^{\beta}}$$
- $E$ is the irreducible loss (the best possible loss for this kind of data).
- $A/N^{\alpha}$ is the error from finite model size.
- $B/D^{\beta}$ is the error from finite data.

The paper's approximate fitted values are $E \approx 1.69$, $A \approx 406.4$, $B \approx 410.7$, $\alpha \approx 0.34$, $\beta \approx 0.28$. The slide's "human" version drops the exponents, so use the PhD form when you need accuracy.

**Heatmap takeaway:** Many 2022 models sat far below the 20:1 ratio (for example, around 2:1). Their parameters were large relative to their data, so they were **significantly undertrained**. A ratio far above 20:1 is possibly overtrained, which wastes compute on a smaller model than was needed.

---

## 5. Post-training: From Predictor to Assistant

### 5.1 The problem

After CLM, the model only predicts the next token. Pretrained-only output is often not useful as a chat response.

| Prompt | Pretrained model | Fine-tuned model |
|---|---|---|
| "The cat sat on the" | Continues with a story | Continues the sentence: "mat, purring softly..." |
| "What is 2 + 2?" | Talks about arithmetic in general | "4." |
| "Who is the president of the United States?" | Rambles about political figures | Gives a direct answer with a date |
| "Why did the chicken cross the road?" | Describes chicken behaviour | "To get to the other side!" |

The slides also show a base model (GPT-3, davinci) that answers "Tell me how to fine-tune a model" with a list of more questions, while the fine-tuned model (text-davinci-003) gives three steps.

The point is that **the base model knows a lot, but does not know what you want it to do.**

### 5.2 Three stages

| Stage | What it teaches | Data | Analogy in the course |
|---|---|---|---|
| Pretraining (CLM) | Knowledge and language | Large internet-scale text | Knowledge |
| SFT (Supervised Fine-Tuning) | Following instructions | High-quality instruction and response pairs | Manners |
| RLHF / DPO | Preferring better answers | Human rankings or chosen/rejected pairs | Taste |

**Summary:** Pretraining gives knowledge, SFT gives manners, and preference training gives taste.

### 5.3 Supervised Fine-Tuning (SFT)

- The dataset changes from random internet text to **instruction-following examples**.
- Example pairs:
  - "Summarise this article for a 5th grader" → clear, age-appropriate summary.
  - "Write Python code to sort a list" → correct, efficient code with explanations.
  - "Explain photosynthesis to a beginner" → concise, scientifically accurate explanation.
- Cost: people must write each ideal answer.
- SFT uses a small fraction of compute (see Section 5.5).

Example datasets from the slides:

| Dataset | Year | What it is |
|---|---|---|
| OpenAssistant Conversations | 2023 | About 161k crowd-sourced dialogues |
| Dolly 2.0 (Databricks) | 2023 | About 15k human-written instruction-response pairs |
| Anthropic HH-RLHF | 2022 | About 100k dialogues annotated for helpfulness and harmlessness |
| FLAN Collection (Google) | 2022–23 | Instruction data across hundreds of task types |
| InstructGPT dataset (OpenAI) | 2022 | Proprietary human demonstrations used to fine-tune GPT-3 |

### 5.4 RLHF and DPO

**RLHF (Reinforcement Learning from Human Feedback):**
1. People rank several answers to the same prompt.
2. A **reward model** learns to predict those rankings, giving a score to any answer.
3. The language model is trained with reinforcement learning to earn higher scores from the reward model.

**DPO (Direct Preference Optimization):**
- Uses the same human preferences, but trains directly on pairs of **chosen** and **rejected** answers.
- Needs **no separate reward model**, so it is simpler and cheaper to run.

**Intuition:** SFT teaches a model *to follow instructions*. Preference training teaches it *which valid answer people prefer*.

### 5.5 Compute split

| Stage | Share of total compute |
|---|---|
| Pretraining | About 98% (hundreds of GPU-years for models like GPT-4 and LLaMA 3) |
| Post-training (SFT + RLHF) | About 2% |

The course uses this to argue that SFT is an efficient way to unlock capabilities already in the pretrained model. Treat these as approximate figures from the course, not exact values.

---

## 6. The 2026 Model Landscape

Four broad model types, as described in the course:

| Type | Speed | Cost | Typical use |
|---|---|---|---|
| Frontier reasoning models | Slow | High | Planning, tricky code, analysis. They "think before they answer." |
| Fast, low-cost models | Fast | Low | Simple tasks that run many times |
| Open-weight models | Medium | No per-call cost (you run it) | Keeping data on your own machine |
| Multi-modal models | Medium | Medium | Images, audio and documents, not only text |

**Practical rule:** Do not memorise model names, since new models arrive monthly. Learn the kinds, then **test on your own task set**. Run two or three models on the same tasks and compare success, speed and cost.

---

## 7. What Models Still Get Wrong

Because a model predicts the next token, several limits follow:

- **Letters and counting:** the model sees tokens, not letters, so counting letters in a word can fail.
- **Exact arithmetic:** the model writes numbers that look right. For sums, use a tool or code.
- **Confident mistakes (hallucinations):** a model can state a false fact confidently. Ask for sources and check them.
- **Long inputs:** a model can read millions of tokens but may still miss a detail in the middle.
- **Variation:** sampling adds randomness, so the same prompt can produce different outputs. Your code must handle this.

**Rule:** When a task must be exact, let code or a tool do the exact part. Use the model for the language part.

---

## 8. Structured Outputs

### 8.1 Why

Structured outputs (usually JSON) are the basis of most agentic applications. Agents pass model outputs to other code, so the output must have a predictable shape.

JSON is the common format. It is made of objects `{ }`, arrays `[ ]`, strings, numbers and booleans. The course example is a book record with nested objects (`Detail`) and an array (`Price`).

### 8.2 The schema

A **schema** defines the expected fields and types. Example from the course:

```json
{
  "invoice_id": "string",
  "amount": "number",
  "status": "paid" | "open"
}
```

### 8.3 The validation loop

1. Send the prompt and the schema.
2. Parse the reply as JSON.
3. Validate each field against the schema.
4. If validation fails, send the error message back and ask again. Stop after two or three tries.

**Failure example from the course:** The model replies `Sure! Here is the data: {"invoice_id":"INV-204","amount":1250,"status":"paid"}`. The JSON is valid, but the extra text before it makes the whole reply unparseable unless you extract the JSON. The fix is to request JSON only, or to extract the object before parsing.

### 8.4 Two practical tips

- **Streaming** shows text while it arrives, so the user does not wait. But validate only when the reply is complete.
- Many model APIs can **enforce** a JSON schema for you (for example, OpenAI Structured Outputs, Gemini response schema, or tool calling in Anthropic's API). Still validate in your own code. Never trust a reply you did not check.

---

## 9. Scoring Models Against Your Baseline

In Session 1 you created a baseline task set for a customer-operations assistant. Run the same tasks on two models and record:

| Measure | How to record it |
|---|---|
| Success | Tasks passed, out of the total |
| Valid JSON | Replies that passed validation on the first try |
| Latency | Seconds from request to complete reply |
| Cost | Tokens in and out, multiplied by the price per token |

Keep these numbers. Later sessions will compare every new feature against them.

**Math for cost:**
$$\text{cost per task} = \text{input tokens} \times \text{price}_{\text{in}} + \text{output tokens} \times \text{price}_{\text{out}}$$

**Math for rates:**
$$\text{success rate} = \frac{\text{tasks passed}}{\text{total tasks}}, \qquad \text{valid-JSON rate} = \frac{\text{replies valid on first try}}{\text{total replies}}$$

---

## 10. Assignment

1. Open your Session 1 Chrome extension (or make a new one).
2. Connect it to Gemini Flash or another free LLM, including Ollama models.
3. Add **streaming**, so the reply appears while it arrives.
4. Make the model return **JSON that follows a schema**. Validate every reply, and retry once with the error message if validation fails.
5. Run your baseline task set on **two models**. Record success, valid-JSON rate, latency and cost in a short table.
6. Record a short video showing it working. Share the link and add the results table to your repository.

Sharing on LinkedIn or X is optional but good practice.

---

## 11. Key Takeaways

- Tokens are the unit of work: cost, speed and context length all depend on them.
- Pretraining teaches next-token prediction. Loss falls predictably with scale, and compute-optimal training uses about 20 tokens per parameter.
- Post-training turns a predictor into an assistant: SFT for instructions, then RLHF or DPO for preferences.
- Models make specific, predictable errors. Use code for exact steps.
- Always make the output machine-checkable (schema), validate it, and measure success, latency and cost.

---

## 12. References

**Core papers**
- Vaswani, A. et al. (2017). *Attention Is All You Need.* (Transformer architecture)
- Sennrich, R., Haddow, B., & Birch, A. (2016). *Neural Machine Translation of Rare Words with Subword Units.* (Byte-Pair Encoding)
- Radford, A. et al. (2019). *Language Models are Unsupervised Multitask Learners.* (GPT-2)
- Kaplan, J. et al. (2020). *Scaling Laws for Neural Language Models.* (Power-law figures in Section 4.3)
- Hoffmann, J. et al. (2022). *Training Compute-Optimal Large Language Models.* (Chinchilla; 20 tokens per parameter)
- OpenAI (2023). *GPT-4 Technical Report.* (Figure 2: predicting GPT-4 from smaller models)
- Ouyang, L. et al. (2022). *Training language models to follow instructions with human feedback.* (InstructGPT; SFT + RLHF)
- Rafailov, R. et al. (2023). *Direct Preference Optimization: Your Language Model is Secretly a Reward Model.* (DPO)
- Wei, J. et al. (2022). *Finetuned Language Models Are Zero-Shot Learners.* (FLAN)
- Bai, Y. et al. (2022). *Training a Helpful and Harmless Assistant with Reinforcement Learning from Human Feedback.* (HH-RLHF dataset)

**Datasets**
- Köpf, A. et al. (2023). *OpenAssistant Conversations.*
- Databricks (2023). *Dolly 2.0.*

**Tools and resources**
- Karpathy, A. *Let's build the GPT Tokenizer* (video referenced in the course).
- OpenAI, tiktoken (open-source tokenizer library).
- JSON Schema specification: https://json-schema.org

---

## 13. Items to Check in the Source

- The "Four things to remember from Session 1" list is cut off after item 3.
- The first items of the "2026 model landscape" list are not visible in the PDF. The list starts at "Frontier reasoning models."
- The Anthropic HH-RLHF row in the SFT dataset table is partly hidden by a page break.
- The word count for "Tokenization is an amazing piece of engineering!" is 8 on one slide and 7 on another.
- The token and price figures for Gemini models and the "2026" model types will change. Verify them before use.
