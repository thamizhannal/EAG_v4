# Models and Agents: Detailed Summary (with the Maths)

**Course:** EAG V4, Models and Agents
**Chapters covered:** 1 Tokens and Embeddings · 2 Attention · 3 Positional Encoding and the Transformer Block · 4 Pretraining · 5 Fine-tuning and Alignment · 6 Model APIs and Reasoning Limits · 7 Tool Use

**The one-line story:** A model turns text into numbers, mixes information between tokens (attention), is built from repeated blocks, is trained in two stages (pretraining, then fine-tuning), and is then used through an API. An agent is that model inside a loop that can call tools.

---

## How the chapters connect

| Stage | Chapter | Question it answers |
|---|---|---|
| Input | 1. Tokens and Embeddings | How does text become numbers? |
| Core mechanism | 2. Attention | How does each token gather information from others? |
| Architecture | 3. Positional Encoding and Block | How is order added, and how is the repeated block built? |
| Training | 4. Pretraining | How much data and compute do we need, and how is it spent? |
| Behaviour | 5. Fine-tuning | How does a base model learn to follow instructions? |
| Use | 6. Model APIs | How do programs call the model, and what do the numbers cost? |
| Agency | 7. Tool Use | How does a model act on the world? |

---

## Chapter 1: Tokens and Embeddings

### Key ideas
- A model reads **integers**, not letters. Text is first converted to **bytes** (UTF-8), then merged into **tokens**, and each token has an integer **id**.
- A byte is a number from 0 to 255. English letters take 1 byte. Devanagari letters take 3 bytes.
- **Byte pair encoding (BPE)** builds tokens by repeatedly merging the most frequent neighbouring pair.
- **Token fertility** is how many tokens a word or sentence needs. Languages that the tokenizer saw rarely cost more.
- Each token id is a **row** in the **embedding table**. Its size is vocabulary × d_model.
- **Cosine similarity** measures how close two embedding rows point in direction.

### Maths 1: UTF-8 bytes
```
len("भारत")           = 4 characters
len("भारत".encode())  = 12 bytes      (3 bytes per letter)
```
A 100-letter English sentence needs about 100 byte-steps. A 100-letter Hindi sentence needs about 300.

### Maths 2: BPE merges (worked example)
Corpus: hug (10), pug (5), pun (12), bun (4), hugs (5). Start with single letters.

| Step | Most frequent pair | Count | Count check | New token |
|---|---|---|---|---|
| 1 | u + g | 20 | hug 10 + pug 5 + hugs 5 = 20 | ug |
| 2 | u + n | 16 | pun 12 + bun 4 = 16 | un |
| 3 | h + ug | 15 | hug 10 + hugs 5 = 15 | hug |

After 3 merges, "hug" is one token instead of three. A real tokenizer runs tens of thousands of merges, in order, and applies them in the same order to new text.

### Maths 3: Token fertility and context
- A 4,096-token window with an average line of 53 tokens holds **4096 ÷ 53 = 77 lines** (rounded down).
- If the line costs 71 tokens instead: **4096 ÷ 71 = 57 lines**.
- The Hindi sentence "यह किताब मेरे घर में है।" has **62 bytes**. With only byte fallback it costs **62 tokens**. A good vocabulary can cut that a lot.

### Maths 4: Embedding table size
```
Parameters = vocabulary size × d_model

131,072 × 4,096 = 536,870,912  (about 536.9M)
32,000  × 4,096 = 131,072,000  (about 131.1M)
262,144 × 4,096 = 1,073,741,824 (about 1.07B)
```
Small vocabulary: long sequences, small table. Large vocabulary: short sequences, large table with many rare, weakly trained rows.

### Maths 5: Cosine similarity (worked example)
```
cos(a, b) = (a · b) / (|a| × |b|)

a = (3, 4), b = (4, 3)
a · b = 3×4 + 4×3 = 24
|a| = √(9 + 16) = 5,   |b| = √(16 + 9) = 5
cos = 24 / (5 × 5) = 0.96
```
Cosine ignores length. The vector (6, 8) also gives 0.96 with b, because it points the same way.

**Toy embedding check** (from the course table):
```
cat = [0.7, 0.1, -0.3]    dog = [0.6, 0.2, -0.2]    car = [-0.4, 0.8, 0.5]

cos(cat, dog): dot = 0.42 + 0.02 + 0.06 = 0.50
               |cat| = √0.59 = 0.768,  |dog| = √0.44 = 0.663
               cos = 0.50 / 0.509 = 0.98          → near

cos(cat, car): dot = -0.28 + 0.08 - 0.15 = -0.35
               |car| = √1.05 = 1.025
               cos = -0.35 / 0.787 = -0.44        → far
```

### Maths 6: Analogies (vector arithmetic)
```
vector(king) - vector(man) + vector(woman) ≈ vector(queen)
```
Find the word with the highest cosine to the result, leaving out the three input words. This works for some relations in trained embeddings, but it fails often and can copy bias.

---

## Chapter 2: Attention

### Key ideas
- Every token makes three vectors from its embedding using three learned matrices:
  - **Query (Q):** the question this token asks
  - **Key (K):** the label this token shows
  - **Value (V):** the content it hands over
- Attention mixes the values, weighted by how well each query matches each key.
- A **head** is one set of Q, K, V matrices. Several heads run in parallel.
- A **causal mask** stops a token from reading future tokens, so next-token training is honest.

### Maths 1: Dot product
```
[a, b] · [c, d] = a×c + b×d

[1, 1] · [0, 2] = 1×0 + 1×2 = 2
```
A larger dot product means the vectors point in a more similar direction.

### Maths 2: The formula
```
Attention(Q, K, V) = softmax( Q Kᵀ / √d_k ) · V
```
Four steps:
1. **Scores:** Q Kᵀ gives every query · every key. For n tokens, this is an n × n table.
2. **Scale:** divide each score by √d_k.
3. **Softmax:** for each row, weight = e^score ÷ sum of e^score over the row. Weights are positive and add to 1.
4. **Mix:** new vector for token i = sum of (weight × value vector).

### Maths 3: Full worked example ("barked" attends to "dog", d_k = 2)
```
q(barked) = [2, 2]
k(dog) = [2, 0]     v(dog) = [1, 0]
k(barked) = [0, 1]  v(barked) = [0, 1]

Scores:    q·k(dog)    = 2×2 + 2×0 = 4
           q·k(barked) = 2×0 + 2×1 = 2

Scale ÷ √2 (= 1.4142):  2.828 and 1.414

Softmax:   e^2.828 = 16.92,  e^1.414 = 4.11,  sum = 21.03
           weight(dog)    = 16.92 / 21.03 = 0.804
           weight(barked) =  4.11 / 21.03 = 0.196

Mix:       0.804 × [1, 0] + 0.196 × [0, 1] = [0.804, 0.196]
```
"Barked" takes 80% of its new content from "dog".

### Maths 4: Why divide by √d_k
- A dot product adds d_k products. If entries are about size 1, the score size grows like √d_k.
- With d_k = 64, typical scores are about √64 = 8.
- Scores [16, 8] give softmax weights:
  ```
  e^16 / (e^16 + e^8) = 1 / (1 + e^-8) = 1 / (1 + 0.000335) = 0.9997
  ```
  One token takes almost everything. The softmax is flat there, so gradients are near 0 and learning is slow.
- Dividing by √d_k keeps scores near size 1, so the weights spread out at the start of training.

### Maths 5: Causal mask
- Before softmax, set every score where the key comes after the query to **−∞**. Then e^(−∞) = 0.
- The softmax divides by the sum of what remains, so each row still adds to 1.
- For 4 tokens, token 3 reads tokens 1 to 3 only, giving a lower-triangular pattern.

### Maths 6: Memory of the attention tables
```
Table entries per head = n × n
Bytes per layer = n² × heads × bytes per entry

Example: n = 1,000, 8 heads, 2 bytes:
  1,000 × 1,000 × 8 × 2 = 16,000,000 bytes = 16 MB per layer

Lab task: n = 4,096, 32 heads, 2 bytes:
  4,096² × 32 × 2 = 16,777,216 × 64 = 1,073,741,824 bytes ≈ 1.07 GB per layer
```
Doubling n quadruples the cost.

### Efficiency ideas
- **Grouped-query attention (GQA):** several query heads share one key and value head, which cuts memory.
- **KV caching:** store keys and values of processed tokens, so they are not recomputed for each new token.

---

## Chapter 3: Positional Encoding and the Transformer Block

### Why order is needed
Attention compares vectors and ignores position. Shuffling "dog bites man" to "man bites dog" gives the same token vectors, so the attention outputs just move places. This property is **permutation equivariance**. Order must be added on purpose.

### Maths 1: Sinusoidal encoding
```
PE(pos, 2i)   = sin( pos / 10000^(2i/d) )
PE(pos, 2i+1) = cos( pos / 10000^(2i/d) )
```
Worked example, d = 8, position 3, dimension 2:
```
dimension 2 is even → sine, and i = 1
divisor = 10000^(2/8) = 10000^0.25 = 10
angle = 3 / 10 = 0.3 radians
sin(0.3) = 0.2955
```
Low dimensions have a small divisor and swing quickly. High dimensions change slowly.

Lab check: PE(5, 3). Dimension 3 is odd → cosine, i = 1, divisor 10, angle 0.5:
```
cos(0.5) = 0.878
```

### Maths 2: RoPE (rotary position embedding)
- RoPE rotates query and key vectors, not the token embedding.
- Position m rotates by m × θ, and position n rotates by n × θ.
- The dot product depends only on the difference:
  ```
  extra angle = (m − n) × θ
  ```
- Example with θ = 0.3 and m − n = 3: extra angle = 3 × 0.3 = **0.9 radians**, the same for any pair with that offset.

### Maths 3: RMSNorm
```
RMS(x) = √( mean(x²) + ε )
y_i    = g_i × x_i / RMS(x)

x = [3, 4], g = 1, ignore ε:
mean(x²) = (9 + 16) / 2 = 12.5
RMS = √12.5 = 3.5355
y = [3 / 3.5355, 4 / 3.5355] = [0.8485, 1.1314]
```
The direction is kept, and the size is steady.

### Maths 4: SwiGLU MLP
```
MLP(x) = W_down( SiLU(W_gate · x) ∗ (W_up · x) )
SiLU(z) = z × sigmoid(z) = z / (1 + e^-z)

SiLU(1)  = 1 / (1 + e^-1)  = 0.7311
SiLU(-1) = -1 / (1 + e)    = -0.2689
```
Large positive inputs pass almost unchanged. Negative inputs are pushed toward zero. The gate decides how much of the up output goes through.

### Maths 5: The block (pre-norm)
```
h = x + Attention( RMSNorm(x) )
y = h + MLP( RMSNorm(h) )
```
Residual connections keep the original information available at every depth and let gradients flow through a deep stack.

### Maths 6: Parameter count (30B lab model)

Model: d_model = 5,120, 40 query heads of size 128, 8 key/value heads of size 128, MLP inner size 16,384, 96 layers, vocabulary 131,072.

```
Q projection:  5,120 × 5,120  = 26,214,400
K projection:  5,120 × 1,024  =  5,242,880     (8 × 128 = 1,024)
V projection:  5,120 × 1,024  =  5,242,880
O projection:  5,120 × 5,120  = 26,214,400
Attention total = 62,914,560

SwiGLU (3 matrices): 3 × (5,120 × 16,384) = 251,658,240

One layer = 62,914,560 + 251,658,240 = 314,572,800
96 layers  = 96 × 314,572,800 = 30,198,988,800

Embedding  = 131,072 × 5,120 = 671,088,640
(output head shares this table, so it is counted once)

Grand total = 30,198,988,800 + 671,088,640 = 30,870,077,440  ≈ 30.9B  ("30B")
```
Norm weights add 2 × 5,120 = 10,240 per layer, under 0.004% of a layer, so the lab ignores them. The MLP holds about four-fifths of each layer.

---

## Chapter 4: Pretraining

### Key ideas
- Pretraining is the most expensive stage. The budget decides model size, tokens and data mix.
- The same budget buys a larger model on fewer tokens, or a smaller model on more tokens.
- Each dataset has a fixed number of unique tokens. A run can read it up to 4 times usefully. More passes add almost nothing.
- The data mix sets the model's skill profile, and this profile is the ceiling for fine-tuning.

### Maths 1: Compute from budget
```
Budget $10M ÷ $2 per H100 hour = 5 million GPU hours

Effective speed = 40% × 989 TFLOP/s = 395.6 TFLOP/s per GPU

Total compute ≈ 5,000,000 h × 3,600 s/h × 395.6 × 10¹² FLOP/s
             ≈ 7.1 × 10²⁴ FLOP
```

### Maths 2: Compute to tokens
```
Compute ≈ 6 × N × D
N = parameters, D = training tokens
```
Example, 30B model on 23T tokens:
```
6 × 30×10⁹ × 23×10¹² = 4.1 × 10²⁴ FLOP   (fits within the ~7.1 × 10²⁴ budget)
```
Example, 8B model on 70T tokens:
```
6 × 8×10⁹ × 70×10¹² = 3.4 × 10²⁴ FLOP
```
The Chinchilla rule of about 20 tokens per parameter would give 30B × 20 = 600B tokens for the 30B model. Labs train far beyond that, because a smaller model costs less every time someone uses it.

### Maths 3: Passes over a dataset
```
Passes = (dataset share × total tokens) ÷ dataset size

Example: FineWeb (raw web), 46% share, 23T total tokens, 15T unique:
  0.46 × 23T = 10.6T tokens read
  10.6T ÷ 15T = 0.7 passes
```
If any dataset goes above 4 passes, the extra repeats are worth very little.

### Maths 4: Scaling-law loss
```
loss = 1.69 + 406.4 / N^0.34 + 410.7 / D^0.28

Example, N = 30×10⁹, D = 23×10¹²:
  N^0.34 ≈ 3,653     → 406.4 / 3,653 ≈ 0.111
  D^0.28 ≈ 5,527     → 410.7 / 5,527 ≈ 0.074
  loss ≈ 1.69 + 0.111 + 0.074 ≈ 1.875
```
Loss falls as N or D grows, but each doubling helps less than the one before.

---

## Chapter 5: Fine-tuning and Alignment

### Key ideas
- **Supervised fine-tuning (SFT):** trains on prompt and answer pairs. It uses far less data than pretraining and changes behaviour more than knowledge.
- **Preference learning (RLHF, DPO):** trains on which of two answers is preferred. It shapes tone, helpfulness and safety.
- **Reinforcement learning on checkable tasks:** a program checks maths or code answers and gives a reward. It raises reasoning, code and agentic skill.
- **Pretraining sets the ceiling.** Fine-tuning cannot add a skill that the base lacks.
- **Alignment tax:** heavy training on one skill can lower others, so every change must be checked on all skills.

### Maths 1: Elicitation rule
```
final skill = base skill × elicitation factor
elicitation rises from 35% toward 100% as fine-tuning data grows

Example: base agentic skill = 40
  at 35% elicitation: final = 40 × 0.35 = 14
  at 100% elicitation: final = 40 × 1.00 = 40 (the ceiling)
```
If the base has almost no agent data, fine-tuning on agent data lifts the score only a little.

### Maths 2: Mix weights and shares
```
share_i = weight_i ÷ sum of all weights
```
Example: weights 30, 10, 10, 10, 15, 10, 10, 5 (sum 100) give shares 30%, 10%, 10%, 10%, 15%, 10%, 10%, 5%.

### Task targets (from the course)
- Agentic score within 3 points of the best model target.
- No other skill below 40.

---

## Chapter 6: Model APIs and Reasoning Limits

### Key ideas
- A model API takes a **request** (model name, list of messages, settings) and returns a **response** (one new assistant message plus usage counts).
- Message **roles**: `system` (rules), `user` (the question), `assistant` (what the model said earlier), `tool` (result of a function the program ran).
- The model has **no memory** between requests. The program sends the whole message list every time.
- **Tokens** are the unit of cost and of limits.
- **Temperature** and **top_p** control sampling. **max_tokens** and **stop sequences** end the reply. **finish_reason** says what ended it.
- **Reasoning tokens** buy accuracy on multi-step problems and cost money, time and window space.

### Maths 1: Usage fields
```
total_tokens = prompt_tokens + completion_tokens
Example: 26 + 8 = 34
```

### Maths 2: Cost
```
cost = (input tokens × input price) + (output tokens × output price)
(prices per token, here given per million tokens)

Example: $0.50 per million input, $2.00 per million output
  3,000 input tokens:  3,000 × 0.50 / 1,000,000 = $0.0015
    500 output tokens:   500 × 2.00 / 1,000,000 = $0.0010
  total = $0.0025  (= 2,500 micro-dollars)
```
Output tokens usually cost more than input tokens.

### Maths 3: Context window
```
prompt + max_tokens ≤ context window

Example: window 8,192, prompt 7,500
  room for answer = 8,192 − 7,500 = 692 tokens

Failure example: window 8,192, prompt 7,500, max_tokens 1,000
  7,500 + 1,000 = 8,500 > 8,192  → request rejected
```

### Maths 4: Temperature (softmax with a divisor)
```
p_i = e^(score_i / T) / sum over all words of e^(score_j / T)

Scores: Paris 2.0, Lyon 1.0, Rome 0.5

T = 0.5 (divide scores by 0.5 → 4.0, 2.0, 1.0):
  e^4 = 54.6,  e^2 = 7.39,  e^1 = 2.72,  sum = 64.7
  Paris 84%, Lyon 11%, Rome 4%

T = 1 (scores unchanged → 2.0, 1.0, 0.5):
  e^2 = 7.39,  e^1 = 2.72,  e^0.5 = 1.65,  sum = 11.76
  Paris 63%, Lyon 23%, Rome 14%

T = 2 (scores ÷ 2 → 1.0, 0.5, 0.25):
  e^1 = 2.72,  e^0.5 = 1.65,  e^0.25 = 1.28,  sum = 5.65
  Paris 48%, Lyon 29%, Rome 23%
```
Lower temperature sharpens the choice. Higher temperature flattens it.

### Maths 5: top_p (nucleus cut-off)
```
Sort words by probability, keep the shortest list whose sum ≥ top_p, then renormalise.

top_p = 0.7, T = 1:
  Paris 63% < 70%, so keep Lyon too: 63% + 23% = 86% ≥ 70%
  Rome is cut
  Renormalise: Paris 63 ÷ 86 = 73%,  Lyon 23 ÷ 86 = 27%
```

### Maths 6: Reasoning budget
- The chance of a correct answer rises with the reasoning budget and then levels off.
- Cost of a reply grows with reasoning tokens: a reply with 8,000 reasoning tokens takes far longer than one with 100.
- Reasoning tokens count toward the window: a 16,384 budget does not fit an 8,192 window.
- Choose the lowest budget that solves your sample of problems.

---

## Chapter 7: Tool Use

### Key ideas
- An **agent** is a model inside a loop. The model either answers in plain text or asks to call a tool with arguments.
- The **program** runs the tool, adds the result to the conversation as a `tool` message, and asks the model again. The loop ends on a plain-text answer.
- The model never runs anything. The program decides, which is where permission checks happen.
- A **tool definition** has a name, a plain-language description, and a JSON Schema for its arguments.
- The tool list is the whole of what the agent can do.
- Every tool definition is sent with every request, so it costs context tokens each time. Long lists also make wrong choices more likely.

### Example: tool definition
```json
{
  "type": "function",
  "function": {
    "name": "read_file",
    "description": "Read a file from the workspace. Optional line range.",
    "parameters": {
      "type": "object",
      "properties": {
        "path": {"type": "string"},
        "offset": {"type": "integer"},
        "limit": {"type": "integer"}
      },
      "required": ["path"]
    }
  }
}
```

### Maths: Context cost of a long tool list
```
cost per request = tool definitions tokens + messages tokens + expected answer tokens

Example: 30 tools at about 100 tokens each = 3,000 tokens sent on every request,
before the task even starts.
```
Most coding agents keep about a dozen core tools and add more only when a task needs them.

---

## Cross-chapter takeaways (the maths in one table)

| Idea | Formula | Where it appears |
|---|---|---|
| Embedding table size | vocab × d_model | Ch 1 |
| Cosine similarity | a·b ÷ (‖a‖‖b‖) | Ch 1 |
| Attention | softmax(QKᵀ/√d_k)·V | Ch 2 |
| Attention memory | n² × heads × bytes | Ch 2 |
| Sinusoidal position | sin/cos(pos / 10000^(2i/d)) | Ch 3 |
| RMSNorm | g·x / √(mean(x²)+ε) | Ch 3 |
| Parameter count | sum of rows × cols per matrix | Ch 3 |
| Compute budget | ≈ 6·N·D FLOP | Ch 4 |
| Scaling law | 1.69 + 406.4/N^0.34 + 410.7/D^0.28 | Ch 4 |
| Elicitation | final = base × elicitation | Ch 5 |
| API cost | input × price + output × price | Ch 6 |
| Context check | prompt + max_tokens ≤ window | Ch 6 |
| Temperature | softmax(score / T) | Ch 6 |
| top_p | keep smallest set with mass ≥ p, renormalise | Ch 6 |

---

## Key takeaways

1. **Text → bytes → tokens → ids → embedding vectors.** Everything after this works on numbers.
2. **Attention = weighted mixing.** Query · key gives the score, softmax turns it into weights, and the weights mix the values. Divide by √d_k so softmax does not saturate.
3. **Order must be added.** Sinusoidal encoding adds it, and RoPE makes attention depend on the distance between tokens.
4. **Parameter counts follow matrix shapes.** For the 30B lab model, the MLP and attention projections across 96 layers hold almost all of the 30.9B parameters.
5. **Compute ≈ 6·N·D.** A fixed budget trades model size against training tokens, and unique data runs out after about 4 passes.
6. **Fine-tuning shapes behaviour, and pretraining sets the ceiling.** Check every skill after each change.
7. **APIs are stateless.** The program resends the message list, and cost and limits are counted in tokens.
8. **Tools define the agent.** A short, well-chosen tool list is cheaper and more accurate.

---

## Glossary

| Term | Meaning |
|---|---|
| Byte | A number from 0 to 255; the unit of UTF-8 text |
| Token | One entry of the vocabulary, with an integer id |
| Embedding | The row of the embedding table for a token id |
| d_model | Width of the model's internal vectors |
| Query / Key / Value | The three vectors each token makes for attention |
| Head | One parallel set of Q, K, V matrices |
| Causal mask | Blocks attention to future tokens |
| Residual stream | The running sum of token vectors through the blocks |
| GQA | Several query heads share one key/value head |
| KV cache | Stored keys and values of processed tokens |
| Logits | Raw scores for each vocabulary token, before softmax |
| Temperature | Divides scores before softmax; higher means more random |
| top_p | Keeps the smallest set of likely tokens whose probabilities reach p |
| Context window | Maximum tokens the model holds at once (prompt + answer) |
| Reasoning tokens | Hidden working steps billed as output tokens |
| Elicitation | Fraction of a base skill that fine-tuning brings out |
| Alignment tax | Loss on some skills caused by training hard on others |
| Tool definition | Name, description and JSON Schema for a callable function |
