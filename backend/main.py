import json
import logging
import threading
import time
import uuid
from pathlib import Path

from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

import agents as A

ROOT = Path(__file__).parent
for d in ("logs", "data"):
    (ROOT / d).mkdir(exist_ok=True)
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s",
                    handlers=[logging.StreamHandler(), logging.FileHandler(ROOT / "logs/app.log")])
log = logging.getLogger("advisor")

DB, lock = ROOT / "data/sessions.json", threading.Lock()
GRAPH = A.build_graph()
SESSIONS: dict[str, dict] = {}
PITCH = A.NODE["pitch"]


def save():
    try:
        with lock:
            DB.write_text(json.dumps(SESSIONS, default=str))
    except Exception:
        log.exception("could not persist sessions")


if DB.exists():  # chat history survives restarts; interrupted runs are marked failed
    for k, v in json.loads(DB.read_text()).items():
        if v["status"] in ("running", "awaiting_approval"):
            v["status"], v["error"] = "failed", "The server restarted during this run. Start it again."
        SESSIONS[k] = v

app = FastAPI(title="AI Startup Strategy Advisor", description="Multi-agent startup strategy API (LangGraph).")


class IdeaIn(BaseModel):
    idea: str = Field(min_length=15, max_length=2000)


class Decision(BaseModel):
    approve: bool


class AskIn(BaseModel):
    question: str = Field(min_length=2, max_length=1000)


def get(sid):
    if sid not in SESSIONS:
        raise HTTPException(404, "Session not found.")
    return SESSIONS[sid]


def execute(sid: str, resume: bool = False):
    s, cfg = SESSIONS[sid], {"configurable": {"thread_id": sid}}
    first = PITCH if resume else A.ORDER[0]
    s["status"], s["steps"][first]["status"] = "running", "running"
    log.info("session %s: %s", sid, "resumed" if resume else "started")
    try:
        for chunk in GRAPH.stream(None if resume else {"idea": s["idea"], "logs": []}, cfg, stream_mode="updates"):
            for node, upd in chunk.items():
                if node not in s["steps"]:
                    continue
                s["result"].update({k: v for k, v in upd.items() if k not in ("logs", "report")})
                s["report"] = upd.get("report", s["report"])
                s["logs"] += upd.get("logs", [])
                s["steps"][node]["status"] = "done"
                i = A.ORDER.index(node)
                if i + 1 < len(A.ORDER) and A.ORDER[i + 1] != PITCH:
                    s["steps"][A.ORDER[i + 1]]["status"] = "running"
        s["status"] = "awaiting_approval" if GRAPH.get_state(cfg).next else "completed"
    except Exception as e:
        log.exception("session %s failed", sid)
        for st in s["steps"].values():
            if st["status"] == "running":
                st["status"] = "failed"
        s["status"], s["error"] = "failed", str(e)
    save()


@app.post("/api/sessions")
def create(body: IdeaIn, bg: BackgroundTasks):
    sid = uuid.uuid4().hex[:10]
    SESSIONS[sid] = {"id": sid, "idea": body.idea.strip(), "created": time.time(), "status": "running",
                     "steps": {n: {"label": A.LABELS[n], "status": "idle"} for n in A.ORDER},
                     "result": {}, "report": "", "logs": [], "chat": [], "error": None}
    bg.add_task(execute, sid)
    return SESSIONS[sid]


@app.get("/api/sessions")
def list_sessions():
    rows = [{k: s[k] for k in ("id", "idea", "status", "created")} for s in SESSIONS.values()]
    return sorted(rows, key=lambda r: -r["created"])


@app.get("/api/sessions/{sid}")
def read(sid: str):
    return get(sid)


@app.post("/api/sessions/{sid}/approve")
def decide(sid: str, d: Decision, bg: BackgroundTasks):
    s = get(sid)
    if s["status"] != "awaiting_approval":
        raise HTTPException(409, "This session is not waiting for approval.")
    if d.approve:
        s["status"] = "running"
        bg.add_task(execute, sid, True)
    else:
        s["status"] = "declined"
        for n in (PITCH, "compile_report"):
            s["steps"][n]["status"] = "skipped"
        save()
    return s


@app.post("/api/sessions/{sid}/ask")
def ask(sid: str, body: AskIn):
    s = get(sid)
    if not s["report"]:
        raise HTTPException(409, "Finish the report before asking follow-up questions.")
    msgs = [("system", "You are the founder's startup strategy advisor. Answer from the report and the chat "
                       "history only; say so if something is not covered.\n\nREPORT:\n" + s["report"][:14000])]
    msgs += [(m["role"], m["text"]) for m in s["chat"][-10:]] + [("human", body.question)]
    try:
        answer = A.get_llm().invoke(msgs).content
    except Exception as e:
        log.exception("ask failed")
        raise HTTPException(502, f"The language model request failed: {e}")
    s["chat"] += [{"role": "human", "text": body.question}, {"role": "ai", "text": str(answer)}]
    save()
    return s


app.mount("/", StaticFiles(directory=ROOT.parent / "frontend", html=True), name="ui")
