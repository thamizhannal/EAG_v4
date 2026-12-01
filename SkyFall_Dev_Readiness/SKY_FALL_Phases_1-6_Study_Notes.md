# SKY FALL: Study Notes (Phases 1 to 5)

**The story in one line:** A satellite (Vega-7) is falling because an attacker got in, changed the files, and broke the schedule and the dashboard. Each phase teaches one tool you need to find the damage and fix it safely.

| Phase | Topic | The question it answers |
|---|---|---|
| 1 | Python | What did the attacker do, and which account and address got in? |
| 2 | HTTP | Who sent this request, what did they ask, and with which token? |
| 3 | Git | What changed, when, and who really did it? |
| 4 | JSON | Is this data well-formed, and is it safe to use? |
| 5 | Node.js + frontend | Does the code work, and is it safe to deploy? |

## The six rules that run through all five phases

1. **Read before you change.** Read the log, the history, the raw request, and the file before editing anything.
2. **Save evidence before you fix.** Keep the original log, put a branch or tag on the bad commit, and back up files first.
3. **Valid does not mean safe.** Syntax, values, and tests are three separate checks.
4. **Fail safe.** Ignore data you can't trust, keep running, and act only on clear evidence.
5. **A token is a password.** If it's stolen, revoke it. Hiding it is not enough.
6. **Green before deploy.** Never ship code until the tests pass.

---

## Phase 1: Python (reading the log)

**Core idea:** A short program can read 400 log lines faster and more reliably than a person. You keep the program so a teammate can run it again.

### Basics
- **`print(...)`** shows a value. Print when you wonder what a value is.
- **Text vs numbers:** `"410"` (in quotes) is text. `410` (no quotes) is a number. `"401" == "401"` is true, but text is never equal to a number.
- **Variables:** `altitude = 410`. The name is a label on a value.
- **Strings:**
  - `.replace("status=", "")` swaps one part of the text for another.
  - f-strings build a sentence: `f"{ip} failed {n} times"`.
- **Numbers:** `+ - * /`. Counting means starting at 0 and adding 1: `n += 1`.

### Lists
- Written with square brackets: `parts = ["a", "b", "c"]`.
- Positions start at **0**: `parts[0]` is the first item. `parts[-1]` is the last item.
- `len(parts)` counts the items.
- **`line.split()`** cuts a line at every space and returns a list. A log line has 6 pieces:

```
2026-11-06T02:03:11Z 10.20.4.17 POST /login user=ops status=401
   [0] time          [1] IP        [2] method [3] path  [4] user  [5] status
```

### Dictionaries (one value per key)
- Written with curly braces: `failures = {"10.20.4.17": 2}`.
- `failures["45.9.1.7"]` reads a value. Assigning to a new key adds an entry.
- **`get` with a fallback** avoids errors for missing keys: `failures.get("1.1.1.1", 0)` returns 0.
- **The standard counting pattern:**

```python
counts[ip] = counts.get(ip, 0) + 1
```

- `"1.1.1.1" in failures` is true or false.

### Loops and conditions
- **`for`** repeats indented lines once per item. The indent (4 spaces) shows what belongs to the loop.
- **`if` / `elif` / `else`** runs lines only when a test is true.
  - `==` equal, `!=` different, `in` contains, `startswith` begins with.
  - Note: in Python, "different" is `!=`. The course shows `≠` as a visual symbol.
- Every `if`, `elif`, `else`, and `for` line ends with a **colon**.
- Typical log program: for each line, check something, then count it.

### Reading a file
```python
for line in open('access.log'):
    parts = line.split()
```
- Looping over an open file gives one line at a time.
- Each line ends with an invisible new-line mark. `split()` ignores it.

### Sorting
- `sorted(failures, key=failures.get, reverse=True)` lists keys from largest value to smallest.
- Add `[:5]` to keep only the top five.

### Functions
- `def is_failure(status): return status != '200'`
- `return` hands the answer back. A function lets you name an idea so the loop reads like a sentence: `if is_failure(status):`.

### Reading errors
Read the **last line first**, then the line number above it, and fix one thing at a time.

| Error | Meaning | Common cause |
|---|---|---|
| NameError | Python doesn't know this name | A typo, or a variable used before it was created |
| IndexError | No item at that position | `parts[9]` on a list with six items |
| KeyError | No such key in the dictionary | `counts[ip]` before adding `ip`. Use `get`. |
| SyntaxError | Python can't read the line | Missing colon, bracket, or quote |
| IndentationError | Wrong indent | Mixed spaces, or a line that should be indented |

### Phase 1 task: Telemetry Triage
- Find three facts: the **attacker IP**, the **break-in time** (`hh:mm:ss`), and the **account name**.
- A **break-in** is a login that worked. The attacker usually failed first, then one try succeeded.
- Staff addresses start with `10.20`. Some staff also mistype passwords now and then, so failures alone are not proof.
- Steps: read the log, run the starter script that counts statuses per address, find the suspect, then find the **first `status=200`** line for that address. Its time and user are the answer.
- **Costs:** a wrong answer costs 8 km. A wrong `/8` block costs 40 km. A `/8` block cuts off every address that starts with the same first number, including staff.

### Phase 1 traps
- Reading only the counts. A high failure count is a clue, not proof. Check what happened next.
- Pressing a wide shortcut before you know the network.
- Comparing `"401" == 401`. Text and numbers are never equal.

---

## Phase 2: HTTP (reading the requests)

- **Exchange:** The client sends one **request** and the server sends one **response**. The server never speaks first.
- **URL:** `scheme://host:port/path?query`. The **path** picks the job (`/status` reads, `/command` acts). The **query** holds extra details such as `?sat=vega-7`.
- **Methods:**

| Method | Safe (changes nothing) | Same twice (idempotent) |
|---|---|---|
| GET | yes | yes |
| POST | no | no |
| PUT | no | yes |
| PATCH | no | maybe |
| DELETE | no | yes |

- **Status codes:** the first digit names the class. 2xx worked. 3xx go elsewhere. 4xx means the client must fix the request. 5xx means the server is at fault.
  - **401** = "who are you?" (no login or a bad one)
  - **403** = "I know you, and the answer is no"
  - **404** = nothing at that path
  - **405** = wrong method (the `Allow` header lists the right ones)
  - **415** = body type not accepted
- **Headers:** `Host`, `Content-Type`, `Content-Length`, `Authorization`, `Accept`, `Set-Cookie`. Names ignore case, and values often do not.
- **Bearer token:** `Authorization: Bearer <token>`. The server accepts whoever shows the token. The cure for a stolen token is to **revoke** it.
- **Body:** usually JSON, with `Content-Type: application/json`. A missing content type gives 415. Broken JSON gives 400.
- **Raw message:** first line, headers, an empty line, then the body.
- **curl flags:** `-i` shows headers, `-X POST` sets the method, `-H "..."` adds a header, `-d '...'` sends the body.
- **Four questions for every log line:** Who sent it (source IP)? What did they ask (method and path)? Which token did they carry? How did the server answer?

**Phase 2 task:** Mark the suspicious requests (from the attacker IP that carry the stolen token). Name the stolen token. Build a `POST /api/v1/tokens/revoke` request with the admin token and a JSON body that names the stolen token. Check the token id twice before you send, because a revoke is real and takes effect at once.

## Phase 3: Git (reading the history)

- **Repository:** a folder Git watches, with a hidden history.
- **Commit:** a snapshot of the files, plus a label (id/sha, author, date, message) and a **parent** pointer. Following parents walks the history backwards.
- **Three places:** the **working tree** (files you see), the **staging area** (a waiting room), and the **commit** (the saved snapshot). `git status` shows where things stand.
- **Branch:** a movable label on a commit. **Tag:** a fixed label. Labels are cheap, and a label keeps a commit safe from accidental loss.
- **Reading history:**
  - `git log`, with `--oneline`, `-n 5`, `--author=...`, `--stat`, and `-- path`
  - `git show <sha>` for one commit's changes
  - `git diff`, where `-` marks removed lines and `+` marks added lines. Only the `-` and `+` lines are the real change.
  - `git blame <file>` shows which commit last changed each line.
  - `git show <sha>:<path>` prints a file exactly as it was in that commit.
- **Sha:** computed from the commit's content. Any change produces a new sha, so "fixing" an old commit always creates a new one.
- **Author is just text.** `git config user.name` can be set to anything, so judge a commit by comparing it with other facts:
  - Does the email domain match the team's other commits?
  - Does the time fit that person's habits, and does it fit the incident timeline?
  - Does the committer differ from the author?
  - Does the same person use another email anywhere else?
- **Dangerous on evidence:** `reset --hard`, `push --force`, `rebase`, `commit --amend`, `filter-branch`, `gc --prune=now`, `branch -D`. Each can make a commit disappear.
- **Safe moves:** `git branch evidence-1 <sha>` or `git tag evidence-1 <sha>`, then `git revert <sha>` to undo. Revert adds a new commit that cancels the old one, so nothing is deleted.

**Phase 3 task:** Find the poisoned commit (its time and author don't fit). List the files it changed. Save evidence with a branch or tag. Then file the case.

## Phase 4: JSON (reading the schedule)

- **JSON:** data written as plain text so two programs can share it. Both sides agree on the rules, so neither needs to know the other's internals.
- **Six value types:**

| Type | Example |
|---|---|
| string | `"nadir"` |
| number | `73`, `1.4`, `-0.8` |
| boolean | `true`, `false` |
| null | `null` |
| array | `["A", "B"]` |
| object | `{"thruster": "A"}` |

- **Quotes decide the type.** `73` is a number. `"73"` is text. `true` is a boolean. `"true"` is text.
- **Objects and arrays nest.** An object holds named values in braces. An array holds an ordered list in square brackets.
- **Strict syntax:**
  - double quotes only, with names in double quotes
  - one comma between items
  - **no trailing comma**
  - **no comments**
  - every bracket closes
- **Paths:** `limits.min_perigee_km` and `burns[1].duration_s`. Array positions start at **0**, so `burns[0]` is the first item.
- **Parse vs stringify:**
  - JavaScript: `JSON.parse(text)` and `JSON.stringify(value, null, 2)`
  - Python: `json.loads(text)` and `json.dumps(value, indent=2)`
- **Parser errors:** the reported line is where the parser **gave up**. The real cause is often at the end of the line above. The parser reports only the first error, so fix it and run again.
- **Parse is not validate:**
  - *Parse* checks the shape of the text.
  - *Validate* checks the values against rules. For this schedule: `delta_v` between 0 and the max, `min_perigee_km` at least 300, `safe_mode.enabled` must be `true`, and `duration_s` greater than 0 for a burn that should fire.
- **Line diff vs structural diff:** a line diff compares text, which is good for finding where to look. A structural diff compares meaning by path, ignoring spacing and key order, which is good for deciding whether two files mean the same thing.
- **Order of checks:** parse, then validate values, then compare against the good version. Never upload a file just because it parses.

**Phase 4 task:** Fix the syntax until it parses. Find the four changed values by comparing with the good file, and set them back. Check values before you press Upload.

## Phase 5: Node.js and Frontend (repairing the code)

- **Node.js** is JavaScript outside the browser. Run a file with `node file.js`. `node --check file.js` checks syntax only.
- **JavaScript basics:**
  - `const` fixes the name, and `let` allows reassignment.
  - Comparisons: `<` less than, `>` greater than, `===` equal. A flipped arrow runs without error and gives the wrong answer.
  - Template strings: `` `Altitude ${alt} km` ``.
  - `async` / `await` waits for a value (a promise) to arrive.
- **Modules:**
  - `module.exports = { check }` shares values.
  - `require('./monitor')` loads them. `./` means "same folder".
  - A bare name such as `require('dayjs')` means an installed package.
  - A file shares only what it exports.
- **package.json:**
  - `scripts`: `npm test` runs `node test/run.js`, and `npm run start` runs the server.
  - `dependencies`: packages that `npm install` downloads.
  - `"type": "commonjs"`: use `require`.
  - A failing test sets a non-zero exit code, which tells automation the change is not safe.
- **Stack trace:** read from the top. It gives the file and line, then a caret at the exact spot, then the error type and message. Lines starting with `at` show the calls that led there.
- **Fail safe (the monitor):** the guards come first.
  1. If auto-booster is off, do nothing.
  2. If there's no frame, or the altitude isn't a real number (`Number.isFinite`), do nothing.
  3. Only then: if altitude is below the minimum, fire.
  - The attacker's changes were all small: lower the minimum, flip the arrow, switch the monitor off, or remove the reads. Together they silence the booster.
- **Frontend:** HTML is the boxes, CSS is the look, and JavaScript fetches data every 5 seconds and writes it into the boxes.
  - An **empty box on screen** means the problem is on the server side, not in the browser.
- **Repair workflow:** read the Evidence diff, fix the files, run `npm test` until it says **9 passing**, run `npm run start`, then Deploy.
- **Critical mistake:** deploying with failing tests, or with code changed after the last test run.

**Phase 5 task:** Repair `src/telemetry.js` and `src/monitor.js`, run `npm test` until all 9 pass, then deploy.

---

## Thresholds (don't mix them up)

- **120 km:** the burn-up line.
- **300 km:** the minimum perigee rule in the schedule.
- **400 km:** the minimum safe altitude the monitor checks.

Each number guards something different.

---

## Added beyond the course

**Phase 1 (Python)**
1. **Use `with open(...)`.** It closes the file automatically: `with open('access.log') as f: for line in f: ...`
2. **Guard short lines.** If a line has fewer than 6 pieces, `parts[5]` raises an IndexError. Use `if len(parts) < 6: continue`.
3. **`split()` with no argument** splits on any run of spaces or tabs, so you don't need to specify a separator.
4. **Use `!=` in Python.** The course's `≠` is a visual symbol.
5. **Convert before comparing numbers.** `int(status) >= 400` only works if `status` is converted from text first.
6. **Know the time format.** A log time like `2026-11-06T02:03:11Z` is ISO format. The break-in time asked for is only `hh:mm:ss`, so take those characters from the timestamp.

**Phase 2 (HTTP)**
7. **Secrets don't belong in URLs.** Query strings get written into logs. Send tokens in headers.
8. **429 Too Many Requests** means slow down, often with a `Retry-After` header. **422 Unprocessable Entity** means valid JSON with values that break the rules.
9. **`Content-Length` counts bytes.** The course's table shows `24`, but the raw example body `{"cmd":"ping"}` is 14 bytes. The table is illustrative.

**Phase 3 (Git)**
10. **Signed commits fix forged authors.** Sign commits with GPG or SSH keys. `git log --show-signature` verifies them. Remote branch protection stops unreviewed history from landing.
11. **Back up before you touch anything.** `git restore` and `git clean` discard uncommitted work, and that work can be evidence too. Copy the whole folder first.
12. **Quote names with spaces:** `git log --author="Operator 1"`. Without quotes, the shell splits the name.

**Phase 4 (JSON)**
13. **Use a schema for validation.** JSON Schema formalizes the "rules" step, and libraries such as Ajv check values automatically.
14. **Dates as ISO strings** (`"2026-11-06T02:03:11Z"`) sort correctly and parse the same everywhere.

**Phase 5 (Node and frontend)**
15. **`===`, not `==`, in JavaScript.** Also, `const` protects the variable's name, not the object's contents. `frame.altitude_km = 0` still works on a `const` object. Use `Object.freeze` if the data must not change.
16. **Test the boundary.** Check altitude exactly 400 (should not fire) and 399.9 (should fire). Most flipped-comparison bugs show up only at the edge.
17. **Reproducible installs.** `npm ci` installs exactly what `package-lock.json` pins. The `^1.11.10` in `package.json` accepts newer 1.x releases.
18. **Check the response before using it.** In the frontend, check `response.ok` first. Show a "last updated" time, so stale or empty data is not mistaken for good data.

---

## Cheat sheet

```bash
# Git: read, don't change
git log --oneline -n 5
git show <sha>
git diff <a> <b> -- <file>
git blame <file>
git show <sha>:<path>

# Git: save evidence, then undo safely
git branch evidence-1 <sha>
git tag evidence-1 <sha>
git revert <sha>

# HTTP: send a request
curl -i -X POST https://host/api/v1/... \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"key":"value"}'

# Node.js
node file.js
node --check file.js
npm test
npm run start
npm ci
```

```python
# Python: count per key, rank, and read safely
counts = {}
with open('access.log') as f:
    for line in f:
        parts = line.split()
        if len(parts) < 6:
            continue
        ip = parts[1]
        status = parts[5].replace('status=', '')
        if status != '200':
            counts[ip] = counts.get(ip, 0) + 1

for ip in sorted(counts, key=counts.get, reverse=True)[:5]:
    print(ip, counts[ip])
```

```javascript
// JSON and safe monitoring
const frame = JSON.parse(text);
function check(frame, booster) {
  if (!frame || !Number.isFinite(frame.altitude_km)) return;
  if (frame.altitude_km < MIN_ALT_KM) booster.fire();
}
```

# SKY FALL Phase 6: Containers (Notes)

**The story:** The control service for Vega-7 runs in a container, `vega-control`, built from the image `vega-control:1.4.2`. The booster does not fire, and the image holds a token in plain text. You will read the running container, find the leak, build a clean image, and swap it in while the satellite is still falling.

**Core lesson:** A container is a running copy of a frozen image. Anything secret that enters an image layer stays readable forever. So secrets go in at run time, and the image stays clean.

---

## 1. Why containers exist

- Without containers, the same app can behave differently on two servers, because the difference lies in everything around the code (Node.js version, files, settings).
- A **container** packs the program with everything it needs, so it runs the same way on every machine that has **Docker**.
- A container is **isolated**: it sees only its own files and processes.
- A container **shares the host's kernel**, so it starts in about a second and uses little memory. One server can run dozens.

## 2. Image vs container

| Thing | Example | Runs? |
|---|---|---|
| Image (frozen package) | `vega-control:1.4.2` | No |
| Container (running copy) | `vega-control` | Yes |

- **Image** = recipe plus measured ingredients in a box. It doesn't change.
- **Container** = the meal cooking right now. If it burns, throw it away and start a new one from the same box.
- In the name `vega-control:1.4.2`, the part before the colon is the **repository** and the part after is the **tag**.

## 3. Layers and why secrets stay

- Each Dockerfile instruction adds one **layer**. Layers are kept, so Docker can reuse unchanged ones.
- `docker history <image>` prints the layers and the instruction behind each one.
- An `ENV` line with a token creates a layer with size 0 B, but the text is still there.
- **A layer is permanent.** If a later step deletes a file, the earlier layer still holds it. Anyone with the image can read it with `docker history` or `docker inspect`.
- **Rule:** never write a secret into an image. Revoking the token makes the old value useless, but the image still needs a rebuild because it holds the old files too.

## 4. The Dockerfile

A Dockerfile is a text file of build steps, read top to bottom. The poisoned version of `vega-control:1.4.2` looked like this:

```dockerfile
FROM node:22
WORKDIR /app
ENV GS_API_TOKEN=tok_...
COPY . .
RUN npm ci --omit=dev
CMD ["node","src/server.js"]
```

| Instruction | What it does |
|---|---|
| `FROM` | Picks the base image (`FROM node:22.11.0`) |
| `WORKDIR` | Sets the working folder for later steps and the program |
| `COPY` | Copies files from the build context into the image |
| `RUN` | Runs a command while the image is built |
| `ENV` | Stores a setting in the image (it can also store a secret, which is the bug) |
| `USER` | Sets which user runs later steps and the program |
| `HEALTHCHECK` | A command Docker runs to test whether the program works |
| `CMD` | The program that starts when the container starts |

**What's wrong with the old file:**
- The token is in an `ENV` line, so it is baked into the image.
- No `USER` line, so the program runs as **root**, the all-powerful account.
- No `HEALTHCHECK`, so Docker cannot tell when the service is sick.
- `node:22` follows any 22.x release, so two builds on different days can differ.

**Care points:**
- `COPY . .` copies everything in the folder, including files you forgot about.
- `npm ci` needs `package.json` and `package-lock.json` already copied in, so a `COPY` step must come first.

## 5. Build context and `.dockerignore`

- `docker build` sends your folder (the **build context**) to the builder. `COPY` can only copy files that are in the context. A missing file gives a "not found" error.
- A `.env` file in the context travels into the image with `COPY . .`.
- **`.dockerignore`** lists paths to leave out of the context:

```
node_modules
.git
*.log
```

- `*` matches any characters. This file skips `node_modules`, `.git`, and every `.log` file.
- It does **not** mention `.env`, so `.env` still travels. Add `.env` to the file.
- After that, `COPY . .` skips it. A step that names it directly, such as `COPY .env .`, fails with "not found". That failure means the ignore rule works.

## 6. Tags and why not `latest`

- A **tag** is a label on an image: `vega-control:1.4.2` and `vega-control:1.4.3` are two versions in one repository.
- With no tag, Docker uses `latest`. That label can move without notice, so you can't say which image was running.
- A numbered tag stays on one image, so "1.4.3 is the clean build" stays true.
- **Pin the base image.** `FROM node:22` follows the newest 22.x. `FROM node:22.11.0` names one exact version and gives the same result tomorrow.
- Always give a full name and tag. `docker history vega-control` fails, because Docker adds `:latest` and no such image exists.

## 7. Reading a running container

| Command | What it shows |
|---|---|
| `docker ps` | Running containers (`-a` includes stopped ones) |
| `docker images` | Images on this machine |
| `docker history IMAGE` | Layers and the instruction behind each one |
| `docker inspect NAME` | All settings as JSON (look at `Env`, `Image`, `State.Health`) |
| `docker logs NAME` | What the program has written |
| `docker exec NAME cat FILE` | Runs a command inside a running container |

- `docker ps` showed `vega-control` with status `unhealthy`.
- `docker logs` showed lines like "height check OFF" and "auto-booster DISABLED", from the old `monitor.js`.
- `docker exec NAME cat /app/dashboard/src/monitor.js` proves the container runs the poisoned code.
- `ps`, `logs`, `exec`, `history`, and `inspect` only read. They change nothing.

## 8. Health checks

- A process can run and still fail its job. A **health check** lets Docker test that.
- Write `HEALTHCHECK` with a command. Docker runs it on a schedule (for example every 10 seconds).
  - Exit code **0** = healthy. Exit code **1** = not healthy.
- Status in `docker ps`:
  - `starting`: the first seconds
  - `healthy`: a check succeeded
  - `unhealthy`: several checks failed
  - nothing: no `HEALTHCHECK` is defined, so no one can tell if it works
- For Vega, the check asks: is the auto-booster armed? The old service answered no, which is why it showed unhealthy.

## 9. Secrets at run time

- Give secrets to the container **when it starts**, as **environment variables**. Docker places them into that one running container only.
- Two ways with `docker run`:

| Flag | Example | Use |
|---|---|---|
| `-e` | `-e GS_API_TOKEN=tok_...` | One value typed on the command line |
| `--env-file` | `--env-file .env` | Many values read from a file on the host |

- The `.env` file stays on the host, outside the image. The image holds no secret, so it is safe to share. When the secret changes, start a new container with the new value. You don't need a new image.

**Other useful `docker run` flags:**
- `-d` runs in the background.
- `--name` gives the container a name.
- `-p 9000:8080` maps host port 9000 to container port 8080.
- Docker refuses a second container on a port already in use, or with a name already taken.

## 10. Rebuild and swap

- **Don't fix a running container by hand.** A change inside a container lives only in that container. The next restart brings back the old files, and there's no record.
- **The fix belongs in the source:** correct the Dockerfile and the context, build a new image, then start a new container from it. This is **rebuilding**.

**Order matters, because the service is live:**
1. Look at the old image and container. Change nothing.
2. Fix the Dockerfile and `.dockerignore`.
3. Build the new image with a new version tag. Read the warnings.
4. Stop and remove the old container. (Docker won't remove a running container without a stop, or `rm -f`.)
5. Start the new container with the same name and the secret passed at run time.
6. Wait for status `healthy`.

**Never remove the working container before the replacement image exists.**

## 11. Phase 6 task (Docker simulator)

- The widget is a simulated Docker, with the same commands, output, and rules as the real tool.
- Goal: a new image `vega-control:1.4.3`, and a new container named `vega-control` that is running and healthy.
- Checklist:
  - Leak found (`docker history` or `docker inspect` on the old image)
  - Image `vega-control:1.4.3` built
  - No secret in `ENV` or `ARG`
  - `.env` kept out of the image
  - Runs as a non-root user
  - `HEALTHCHECK` present
  - Base image pinned to an exact version
  - Old container stopped and removed
  - New container runs from `1.4.3` with the token set at run time
- A build fails only for a syntax error, a missing file, or a wrong base version. Each remaining problem prints a warning.
- Cost: stopping the old container before a clean image exists costs 40 km, and the phase restarts.
- Hints: three levels, 15 points each in mission mode.

---

## Key takeaways

- An image is a permanent record. A secret in any layer stays readable.
- Keep secrets out of the Dockerfile. Pass them with `-e` or `--env-file` at run time.
- Keep the build context clean with `.dockerignore`. Put `.env` there.
- Run as a non-root user.
- Pin the base image and give every build a full version tag. Don't rely on `latest`.
- Add a `HEALTHCHECK`, so Docker can tell a working service from a running process.
- Fix the source, rebuild, and swap only after the new image exists.

