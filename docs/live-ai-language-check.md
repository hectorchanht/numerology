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
