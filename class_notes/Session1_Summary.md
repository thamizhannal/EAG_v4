# Session 1: Project Kickoff, Foundations & the SDLC Baseline

**Course:** Agentic AI (EAG V4), Session 1
**Purpose of this session:** Set up the tools and mental models for the course, learn how a neural network learns, understand why Transformers changed AI, and introduce the Software Development Life Cycle (SDLC) as it applies to coding agents.

---

## 1. Course Orientation

### 1.1 Skills you should know (you do not need to master all of them)

| Area | Items |
|---|---|
| Languages | Python, JavaScript/TypeScript, SQL, Bash |
| Data formats | JSON, YAML, CSV, Markdown, HDF5, ONNX/GGUF |
| Core concepts | LLMs and Transformers (architecture, fine-tuning, LoRA, RAG); prompt engineering; memory systems (FAISS, Milvus); planning (ReAct, decision chains); tool use and function calling; REST and GraphQL APIs; gRPC |
| Engineering | Browser automation (Playwright, Puppeteer, Selenium); Docker; CI/CD pipelines; Gradio and FastAPI |

**Context:** The instructor's point is that these are human-designed and learnable. Topics are introduced as the course needs them.

**Added explanation:**
- **ONNX** is a portable model format. **GGUF** is a format for running quantised models locally, used by llama.cpp. **HDF5** stores large numeric arrays, often used for datasets and saved models.
- **LoRA** (Low-Rank Adaptation) fine-tunes a model by training small low-rank matrices added to its frozen weights.
- **RAG** (Retrieval-Augmented Generation) fetches relevant documents at query time and places them in the prompt.
- **ReAct** interleaves reasoning steps with tool actions and observations.
- **FAISS** and **Milvus** are vector databases that find the nearest stored embeddings to a query.

### 1.2 Tools for the course

- **Coding agents:** Claude Code, Cursor, Codex, and similar tools. Use them in *agent mode*, where the agent plans, edits files and runs commands, rather than as autocomplete.
- **Git:** Commit every time you make a meaningful change. Commits cost little and give you a record you can go back to.
- **LLM access:** Create a Google AI Studio account and get a Gemini Flash API key. The course will share LLM access for important sessions.

**Why commits matter:** Coding agents can lose track of what they were doing. A clean commit history is a reliable record of what changed and why.

### 1.3 Philosophy: consumers versus producers

The course aims to make you a **producer**: someone who builds agents, agentic frameworks and agentic SDLC pipelines, not only someone who uses them. The instructor notes that the work is hard and needs discipline.

---

## 2. How Code Is Written Now

- The instructor estimates that **95–99% of code is written by agents** today. This is an estimate from the instructor, not a measured statistic.
- Tools like Claude Code, Cursor and Codex are used for **full code writing** (sometimes called "vibe coding"), not only code completion. Code completion is the older use case.
- **Context loss:** Agents can forget what they were working on, especially during long sessions. This is why version control and written specifications matter.

---

## 3. How AI Models Learn: A Worked Example

### 3.1 The idea

An AI model is a set of numbers (parameters) that turns an input into an output. **Training** adjusts those numbers so that outputs match the desired answers. The method is **gradient descent**.

### 3.2 Problem setup

- Model: $y = mx + 4$. Here $m$ is the weight we learn and $4$ is a fixed bias.
- Data: two points $(1, 6)$ and $(2, 8)$.
- Goal: find $m$ that fits the data.
- Loss: L1 loss, $\text{Loss} = |y - y_{pred}|$.
- Learning rate: $\eta = 0.5$.

**Note:** Both points fit $m = 2$ exactly: $1 \cdot 2 + 4 = 6$ and $2 \cdot 2 + 4 = 8$. The worked example below uses only the first point, $(1, 6)$, so you can see the update clearly.

### 3.3 The update rule (math)

For one data point, let $y_{pred} = mx + 4$. The L1 loss is:
$$\text{Loss} = |y - y_{pred}| = |y - mx - 4|$$

The derivative with respect to $m$ is:
$$\frac{\partial \text{Loss}}{\partial m} = -x \cdot \text{sign}(y - y_{pred})$$

Gradient descent updates the weight by stepping against the gradient:
$$m' = m - \eta \frac{\partial \text{Loss}}{\partial m}$$

### 3.4 Iterations

| Step | $m$ | $y_{pred} = m + 4$ | Loss $\lvert 6 - y_{pred} \rvert$ | Gradient $-\text{sign}(6 - y_{pred})$ | Update $m' = m - 0.5 \times \text{gradient}$ |
|---|---|---|---|---|---|
| 1 | 0 | 4 | 2 | −1 | 0.5 |
| 2 | 0.5 | 4.5 | 1.5 | −1 | 1.0 |
| 3 | 1.0 | 5 | 1 | −1 | 1.5 |
| 4 | 1.5 | 5.5 | 0.5 | −1 | 2.0 |
| 5 | 2.0 | 6 | 0 | 0 | 2.0 |

**Explanation of each column:**
- **Loss** shows how far the prediction is from the target. Lower is better.
- **Gradient** is the direction and size of change that would reduce the loss. The gradient is the *error signal*. Backpropagation is the method for computing these gradients through many layers.
- **Update** moves $m$ a fixed distance in the direction that reduces loss.
- At step 5 the prediction is exact, so the loss is 0 and the gradient is 0. The update stops. Weights stop changing once the loss is minimised.

**Added explanation:** The source calls the final stop a "theoretical limitation". The real reason is simpler: the L1 loss has a minimum value of 0, and the weight has reached a point where it is achieved. Real models have many loss values that are never exactly zero, so training stops when the loss is low enough or when improvement levels off.

**Why it is a "sign" function:** The derivative of $|z|$ is $\text{sign}(z)$ wherever $z \neq 0$. At $z = 0$ the sign is conventionally 0. This is why the gradient vanishes at step 5.

**Scale-up:** An LLM repeats this update millions of times, with millions of parameters and many data points at once. The same idea applies.

---

## 4. Why Neural Networks Can Solve Hard Problems

### 4.1 Linear models are not enough

$y = mx + c$ is linear. Real problems need non-linear functions, such as:
- $x^2 + y^2 = 4$ (a circle)
- $f(x) = x^2$
- $f(x) = \sigma(x)$ (sigmoid)
- $f(x) = \max(0, x)$ (ReLU)

### 4.2 Universal Approximation Theorem (UAT)

The source describes UAT as showing that matrices with the right values and non-linear activations can represent any function. The precise statement, proved by Cybenko (1989) and Hornik (1989), is:

> A feedforward network with one hidden layer of non-linear units can approximate any continuous function on a bounded domain, to any desired accuracy, given enough hidden units.

**Two important limits:**
- UAT is an **existence** result. It says good weights exist. It does not say how to find them.
- It says nothing about how many units are needed, or whether training will find the solution.

This is why the training method, not just the architecture, matters.

### 4.3 History (added context)

- **1943:** McCulloch and Pitts proposed a mathematical model of an artificial neuron.
- **1960s–1974:** Backpropagation was developed and applied in control and optimisation. Its use for neural networks came later.
- **1986:** Rumelhart, Hinton and Williams showed that backpropagation can train multi-layer networks. This made it widely used.
- **Late 1980s:** Yann LeCun applied gradient-based training to convolutional networks for images.
- **1989:** UAT was proven.
- **2012:** AlexNet, by Krizhevsky, Sutskever and Hinton, won the ImageNet competition by a large margin using two NVIDIA GTX 580 GPUs.

**Correction and context:**
- The source says "Neural Networks were invented in 1943". The 1943 work was a model of neurons, and the networks trained with learning rules came later.
- The source says Sutskever was Israeli. He was born in Russia and grew up in Israel.
- The source's claim that Krizhevsky "received nothing" is the instructor's opinion. Treat it as a view, not a fact.
- The source notes that India is absent from the list of key contributors. This is the instructor's observation.

### 4.4 Why GPUs matter (added context)

Neural networks are mostly large matrix multiplications. GPUs were designed for graphics, which also needs many parallel matrix operations, so they turned out to fit neural networks well. AlexNet was the demonstration that this worked at scale.

**Memory limit:** Larger models need more memory. Training large models needs many GPUs connected together, and this is one reason hardware interconnects became important.

### 4.5 The 2016 problems

By 2016, the field had four limits:
1. Text, images and audio each needed different neural networks.
2. Data had to be labelled and annotated by people.
3. Models could not be made bigger for images and audio.
4. Models could not handle long texts (hundreds of words at most).

---

## 5. Attention Is All You Need (2017)

The Transformer paper by Vaswani et al. (2017) solved these problems:

1. **No labelled dataset needed** for pretraining. The model learns from the data itself. This is self-supervised learning.
2. **One architecture for many problems.** The same design works for text, images, audio and more.
3. **Scalable.** The architecture can be made larger, limited mainly by compute and money.
4. **Simple architecture and training strategy.**
5. **Interpretability (overstated in the source).** Attention weights show which tokens the model focused on, which helps. But Transformers are still hard to interpret fully. Treat this point as partial.

**Instructor's intuition:** When researchers let the model learn features instead of hand-coding human intuition, it often leads to breakthroughs. Examples the instructor lists:

| Year | Method |
|---|---|
| 2003 | Word embeddings |
| 2014 | Neural architecture search (see note) |
| 2014 | Adam optimiser |
| 2015 | Batch normalisation |
| 2015 | Attention |
| 2017 | Transformers |
| 2017 | VQ-VAE |
| 2018–2020 | RLHF |
| 2020 | Diffusion models |
| 2021 | CLIP |
| 2021 | LoRA |

**Note:** Neural architecture search is usually dated to Zoph and Le (2016). Treat the 2014 date in the source as uncertain.

---

## 6. Inside a Transformer

### 6.1 Inputs

A Transformer takes a sequence of tokens. The input can be:
- **Text:** words or subword tokens (tokens are covered in Session 2)
- **Images:** patches of the image
- **Audio:** a spectrogram, such as a mel-spectrogram
- **Video:** sequences of patches from frames
- **Time series:** time-stamped numbers
- **DNA:** sequences of base pairs (A, C, G, T)
- **Code:** sequences of words and symbols

### 6.2 Embeddings

Each input item must become a vector of numbers. A single number carries too little information, so each item is represented as a vector with many dimensions.

- Example: 15 can be written as a single number, while an embedding might look like $[0.1, -0.56, 0.00012, -0.5423, \ldots]$.
- The model learns what each dimension means. Modern models use embeddings with hundreds or thousands of dimensions.
- Embeddings for similar meanings sit close together in the vector space.

**Distance (math):** Closeness is often measured with cosine similarity:
$$\text{cos}(a, b) = \frac{a \cdot b}{\lVert a \rVert \, \lVert b \rVert}$$

### 6.3 Position encoding

Attention does not know word order by itself. Position encoding adds a position signal to each embedding.

The original Transformer used sinusoidal encodings:
$$PE_{(pos, 2i)} = \sin\left(\frac{pos}{10000^{2i/d}}\right), \qquad PE_{(pos, 2i+1)} = \cos\left(\frac{pos}{10000^{2i/d}}\right)$$

Here $pos$ is the position in the sequence, $i$ indexes the dimension pair, and $d$ is the embedding dimension. Many modern models use learned or rotary (RoPE) position encodings instead.

### 6.4 Attention

Attention lets each token look at the other tokens and decide which ones matter for its meaning.

**Example from the source:**
- "Dhoni is nothing less than a tiger. And this tiger won India a world cup!" The word *tiger* has a different meaning in each sentence.
- "I went to the **bank**, which was next to the **bank** of Ganges, and on the left was a **banking** road." Attention uses the surrounding words to tell the two meanings apart.

**Math (scaled dot-product attention):** Each token's embedding is projected into three vectors: a query $Q$, a key $K$ and a value $V$.
$$\text{Attention}(Q, K, V) = \text{softmax}\left( \frac{Q K^{T}}{\sqrt{d_k}} \right) V$$

- $QK^{T}$ measures how strongly each token's query matches each token's key.
- Dividing by $\sqrt{d_k}$ keeps the values in a range where softmax works well.
- Softmax turns the scores into weights that sum to 1.
- The output is a weighted mix of the values, so each token's new representation includes context from the others.

**Added explanation:** This is "self-attention" when $Q$, $K$ and $V$ all come from the same sequence. The source says the attention mechanism "has neural networks inside". Those are the learned projections that create $Q$, $K$ and $V$.

### 6.5 Multi-head attention

- The embedding dimension can be in the thousands. Processing it all in one attention step is expensive.
- The embedding is split into several smaller pieces called **heads**, and each head attends separately.
- **Math:** if the model dimension is $d_{model}$ and there are $h$ heads, each head has $d_k = d_{model}/h$. For example, $d_{model} = 512$ and $h = 8$ gives $d_k = 64$.
- **Note:** the source says pieces of "128, or 258". The usual number is 256 (or 64 in the original paper). The source's "258" is likely a typo.

Benefits: heads can focus on different relationships at the same time, and the work runs in parallel.

### 6.6 The other blocks

| Block | Purpose |
|---|---|
| **Add** | Residual connection: $x + \text{Sublayer}(x)$. Lets information skip a block and helps training stay stable. |
| **Norm** | Layer normalisation. Rescales each vector to a stable range so the next layer works well. |
| **Feed Forward** | A small neural network applied to each token separately. It mixes features and adds capacity. |
| **Nx** | The block is repeated $N$ times. |
| **Linear** | A final linear layer that maps the model's hidden vector to a score for every token in the vocabulary. |
| **Softmax** | Converts the scores into probabilities. |

**Feed forward (math):** A typical form is
$$\text{FFN}(x) = \max(0, xW_1 + b_1)\, W_2 + b_2$$

**Normalisation note:** The source's example converts $(1.4, -1.3, 1.2)$ into $(1, -1, 0.85)$. This is an illustration of rescaling, not the exact method. Layer normalisation standardises each vector to mean 0 and variance 1, then applies learned scale and shift parameters.

### 6.7 Output probabilities (softmax math)

Given raw scores (logits) $z_i$, softmax gives:
$$P(i) = \frac{e^{z_i}}{\sum_j e^{z_j}}$$

**Worked example from the source:** scores $(5, 0.4, 1, 2.3, 4.5)$.

| Score | $e^{z}$ | Probability |
|---|---|---|
| 5 | 148.41 | 0.5875 |
| 0.4 | 1.49 | 0.0059 |
| 1 | 2.72 | 0.0108 |
| 2.3 | 9.97 | 0.0395 |
| 4.5 | 90.02 | 0.3563 |
| **Sum** | **252.61** | **1.0000** |

**Correction:** The source lists the first probability as 0.58. The correct value is 0.5875, which rounds to 0.59. With 0.59, the five values sum to 1.00. With 0.58 they sum to about 0.99.

---

## 7. The SDLC With Agents

### 7.1 What the SDLC is

The Software Development Life Cycle is the path software takes from an idea to a release: **plan, specify, build, test, review, release and maintain**. The course uses it as the process that coding agents must follow. A classic description is Royce's (1970) paper on managing large software projects, which popularised the "waterfall" model. Modern teams use iterative variants.

### 7.2 What changes when agents write the code

| Step | Before agents | With agents |
|---|---|---|
| Specify | Written for people who can ask questions | Written for a reader with no memory, who follows it literally |
| Build | One person, hours | Many agents in parallel, minutes |
| Test | The author writes the tests | An agent may write tests that agree with its own mistakes |
| Review | A few hundred lines | Thousands of lines a day |
| Decide | Lives in people's heads | Needs a written decision log |

### 7.3 Seven problems that appear

1. **The bottleneck moves.** Writing is fast; reading, testing and deciding are slow. Review becomes the constraint.
2. **Agents only know what you give them.** A missing requirement leads to confident, wrong code.
3. **Parallel agents collide.** They can edit the same file, make different assumptions, or duplicate work.
4. **Code that looks right can be wrong.** If the same agent writes the code and the tests, both can share one mistake, and all tests can still pass.
5. **Small errors grow.** A wrong early assumption becomes a large structure, and fixing it later costs more.
6. **Nobody owns the decision.** Without a record, scope can change quietly.
7. **Checking must be independent.** The author should not be the only checker.

### 7.4 The skill that matters

Code is now cheap. Correct software is still expensive. The scarce skill is to:
- specify clearly,
- split the work,
- check each part independently, and
- record every decision.

This is engineering management, applied to agents.

**Practical ways to do this:** keep a written spec, use acceptance criteria as tests, keep a decision log (for example, Architecture Decision Records), use small pull requests, and run tests and reviews that are separate from the code author. Google's *Software Engineering at Google* (Winters, Manshreck and Wright, 2020) covers code review and large-team practices.

---

## 8. The Course Project

Across the course you will build a **customer-operations assistant**. It:
- answers invoice and status enquiries,
- reconciles records, and
- proposes actions for a person to approve.

In Session 1 you create its starting point:
1. A specification
2. A repository
3. An issue board
4. Acceptance criteria
5. A baseline task set

From Sessions 16 to 19, you will return to the SDLC and run the project with parallel coding agents.

---

## 9. Key Takeaways

- Learn the concepts, not every tool. Tools change monthly.
- Training is repeated gradient updates: compute the loss, compute the gradient, step against it.
- Neural networks can represent complex functions (UAT), and backpropagation with GPUs made them trainable.
- Transformers removed the need for labelled data, made one architecture work for many data types, and scaled well.
- Attention lets each token use its context to determine its meaning.
- Coding agents are fast, so the bottleneck moves to specification, review and decision-making.
- Your job as a producer is to specify clearly, check independently, and record decisions.

---

## 10. Things to Watch in the Source

- The "Try it" section refers to a simulator ("Where the time goes", "Where it breaks"). The simulator is not in the document, so you need the course link to use it.
- The "Attention" widget and the "Transformer" diagram are referenced but not included in the text.
- The "Today 95–99% code is written by agents" figure is the instructor's estimate.
- Some points are presented as facts but are opinions or simplifications (for example, the Hinton and Krizhevsky story, and "models are interpretable").
- The source gives 1943 as when neural networks were "invented". The 1943 work is a neuron model, and trainable networks came later.
- The dimension example "128, or 258" is probably 128 or 256.

---

## 11. References

**Foundations**
- McCulloch, W. S., & Pitts, W. (1943). *A logical calculus of the ideas immanent in nervous activity.*
- Rumelhart, D. E., Hinton, G. E., & Williams, R. J. (1986). *Learning representations by back-propagating errors.* Nature.
- Cybenko, G. (1989). *Approximation by superpositions of a sigmoidal function.* Mathematics of Control, Signals and Systems.
- Hornik, K. (1989). *Multilayer feedforward networks are universal approximators.* Neural Networks.
- LeCun, Y. et al. (1989). *Backpropagation applied to handwritten zip code recognition.* Neural Computation.

**Deep learning milestones**
- Krizhevsky, A., Sutskever, I., & Hinton, G. (2012). *ImageNet Classification with Deep Convolutional Neural Networks.* (AlexNet)
- Bengio, Y., Ducharme, R., Vincent, P., & Jauvin, C. (2003). *A Neural Probabilistic Language Model.* (Word embeddings)
- Kingma, D. P., & Ba, J. (2014). *Adam: A Method for Stochastic Optimization.*
- Ioffe, S., & Szegedy, C. (2015). *Batch Normalization.*
- Bahdanau, D., Cho, K., & Bengio, Y. (2014/2015). *Neural Machine Translation by Jointly Learning to Align and Translate.* (Attention)
- Zoph, B., & Le, Q. (2016). *Neural Architecture Search with Reinforcement Learning.*

**Transformers and modern models**
- Vaswani, A. et al. (2017). *Attention Is All You Need.*
- van den Oord, A., Vinyals, O., & Kavukcuoglu, K. (2017). *Neural Discrete Representation Learning.* (VQ-VAE)
- Ouyang, L. et al. (2022). *Training language models to follow instructions with human feedback.* (RLHF)
- Ho, J., Jain, A., & Abbeel, P. (2020). *Denoising Diffusion Probabilistic Models.*
- Radford, A. et al. (2021). *Learning Transferable Visual Models From Natural Language Supervision.* (CLIP)
- Hu, E. J. et al. (2021). *LoRA: Low-Rank Adaptation of Large Language Models.*

**Software engineering**
- Royce, W. W. (1970). *Managing the Development of Large Software Systems.*
- Winters, T., Manshreck, T., & Wright, H. (2020). *Software Engineering at Google.* O'Reilly.

**Visual and interactive resources**
- Vaswani et al. (2017) and the Harvard NLP "Annotated Transformer" (annotated code walkthrough of the paper).
- 3Blue1Brown, *Neural networks* video series (intuition for gradient descent and backpropagation).
- Learn Git Branching (the interactive Git game linked in the source).
