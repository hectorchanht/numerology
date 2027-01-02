# Live check: AI reports come back in the chosen language

Run after adding a language, changing a prompt, or changing the default model. Interface tests say nothing about what the model writes: on 2027-01-02 they were green while Korean reports came back in Chinese.

```sh
node scripts/ai-language-check.mjs                                             # live site
node scripts/ai-language-check.mjs https://<branch>.numerology-7v4.pages.dev 1985-03-02T09
```

- It asks for four report sections each in Japanese and Korean, in parallel (up to about 100 s). Exit code 0 is a pass.
- `18/37` means 18 of 37 lines have almost no kana or hangul. Data lines made only of stems, branches and stars count here, so a section fails only above half. Read the first such line, printed after the count.
- Answers are cached. Use a birth time nobody has asked for to test a new prompt; each new one spends a little of the Workers AI budget.
- Check a branch preview before shipping to `main`.
- A new language needs its script in `OWN` in the script.

# Live check: the term explainer agrees with the glossary

```sh
node scripts/ai-explain-check.mjs [base URL]
```

- A selected glossary term is answered from the glossary itself, in all five languages, with no model. Given the entry, the free model still changed it on 2027-01-02 (傷官, which the Day Master produces, came back as "produces the Day Master").
- A longer selection that contains a term: the route returns the entry word for word in `facts` (shown above the answer) and asks the site's free model only about the rest. Model sentences about what produces or controls the Day Master, or about polarity, and sentences that define the term again, are removed when the entry already covers that (`apps/web/lib/explainGuard.ts`). If nothing is left, the entry is the answer.
- The script asks each of five phrases three times. It fails when the entry is missing or the model's part states the relation the wrong way round. Its patterns are written out per term, separate from the route's filter, so one blind spot does not hide the other. They do not check other facts, so read those answers.
- It fails on Simplified-only characters in a Japanese answer. About 40 s: the model calls start 1.5 s apart, because the budget counter is one KV key that takes one write a second.
