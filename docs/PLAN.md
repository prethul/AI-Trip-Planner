# VromonAI implementation plan
1. Establish a Next App Router UI, local geography catalog, Supabase sign-in and private trip storage.
2. Connect a bilingual planner to FastAPI over streamed events. Separate deterministic money calculations from Gemini and map providers.
3. Integrate Places, Routes and Open-Meteo with explicit missing data states.
4. Orchestrate research, structured scheduling and validation in LangGraph. Keep model output separate from user-authorized changes.
5. Add shared versioned trips, offline copies, expense division and exports.
6. Review admin access, run API, browser and production build checks and document release gaps.

The API owns mutations. PostgreSQL stores durable user content. SQLite is the local adapter. External provider responses remain transient. The browser handles opt-in location and display.
