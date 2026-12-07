# Gemini free-tier test setup
1. Visit https://aistudio.google.com/apikey and create a key in a dedicated project with free-tier access. Do not enable Cloud billing or attach a paid account for this project.
2. In Supabase > Edge Functions > Secrets, add GEMINI_API_KEY. Paste the value directly into Supabase, never chat or source control.
3. FieldHero uses gemini-3.5-flash-lite via generateContent. No separate model secret is needed. Previous OpenAI secrets are unused. No fallback to paid OpenAI is possible.
4. Sign in as the existing FieldHero platform administrator in an active trial/Enterprise workspace with manager permissions. Open /assistant. Use a fictional prompt and check consent. Verify response and review output. A 429 can mean free quota is exhausted/unavailable. Check AI Studio project usage; no automatic retries.
5. Keep customer AI disabled until production data processing and funding are reviewed. Free-tier prompts and responses may be used for product improvement. Never send real personal/confidential business data.
