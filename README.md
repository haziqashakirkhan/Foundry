# Foundry: AI Startup Strategy Advisor

A multi-agent system that turns a startup idea into an investor-ready strategy. Six specialised agents run as a
LangGraph workflow with shared state, structured (Pydantic) outputs, retries, logging, session memory and a
human approval gate. The UI is a plain HTML/JS app served by FastAPI, with an inbox-and-approval layout
inspired by lemni.com.

## Architecture

```mermaid
flowchart LR
  UI[Web UI] -->|REST| API[FastAPI]
  API -->|background run| G
  subgraph G[LangGraph + shared state]
    V[Idea Validation] --> M[Market Research] --> C[Competitor Analysis] --> B[Business Model] --> F[Financial Planning]
    F --> H{Human approval}
    H -->|approve| P[Investor Pitch] --> R[Report Compiler]
  end
  G --> LLM[Groq / Gemini / OpenAI]
  API --> DB[(sessions.json + app.log)]
```

- **Shared state:** each agent reads earlier outputs and writes its own key (`backend/agents.py`).
- **Structured outputs:** every agent returns a Pydantic schema (`backend/schemas.py`).
- **Deterministic finance:** the Financial agent proposes assumptions; code computes the 24-month forecast and break-even.
- **Human approval:** the graph pauses before the Investor Pitch agent (`interrupt_before` + checkpointer). Approve or decline in the UI.
- **Error handling:** 3 retries per agent, failed steps are surfaced in the UI. Logs go to `backend/logs/app.log`.
- **Session memory:** sessions and follow-up chat persist in `backend/data/sessions.json`.
- **Extras:** SWOT, Business Model Canvas, chat history, PDF export (browser print).

## Run locally

```bash
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                   # add one API key, set LLM_PROVIDER
cd backend && uvicorn main:app --reload
```

Open http://localhost:8000. Interactive API docs: http://localhost:8000/docs.
Set `LLM_MODEL` in `.env` if your provider's default model name has changed.

## API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/sessions` | Start a run `{ "idea": "..." }` |
| GET | `/api/sessions` | List sessions (chat history) |
| GET | `/api/sessions/{id}` | Status, step progress, results, report |
| POST | `/api/sessions/{id}/approve` | `{ "approve": true/false }` |
| POST | `/api/sessions/{id}/ask` | Follow-up question about the report |
