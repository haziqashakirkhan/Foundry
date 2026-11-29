"""Six specialised agents + report compiler, orchestrated as a LangGraph workflow."""
import json
import logging
import operator
import os
import time
from functools import lru_cache
from typing import Annotated, TypedDict

from dotenv import load_dotenv
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph

import schemas as S

load_dotenv()
log = logging.getLogger("advisor")


class AgentError(Exception):
    pass


class State(TypedDict, total=False):
    """Shared state: every agent reads earlier outputs and writes its own key."""
    idea: str
    validation: dict
    market: dict
    competitors: dict
    business_model: dict
    financials: dict
    pitch: dict
    report: str
    logs: Annotated[list, operator.add]


@lru_cache(maxsize=1)
def get_llm():
    provider, model = os.getenv("LLM_PROVIDER", "groq").lower(), os.getenv("LLM_MODEL")
    if provider == "openai":
        from langchain_openai import ChatOpenAI
        return ChatOpenAI(model=model or "gpt-4o-mini", temperature=0.3)
    if provider == "gemini":
        from langchain_google_genai import ChatGoogleGenerativeAI
        return ChatGoogleGenerativeAI(model=model or "gemini-2.0-flash", temperature=0.3)
    from langchain_groq import ChatGroq
    return ChatGroq(model=model or "llama-3.3-70b-versatile", temperature=0.3)


def usd(x):
    x = float(x or 0)
    for n, s in ((1e9, "B"), (1e6, "M"), (1e3, "K")):
        if abs(x) >= n:
            return f"${x / n:.1f}{s}"
    return f"${x:.0f}"


def project(d, months=24):
    """The LLM proposes assumptions; code computes the numbers deterministically."""
    startup = sum(c["usd"] for c in d["startup_costs"])
    fixed = sum(c["usd"] for c in d["monthly_fixed_costs"])
    price, var = d["price_per_customer_month"], d["variable_cost_per_customer"]
    growth = min(max(d["monthly_growth_pct"], 0), 50) / 100
    cust, cash, rows, be, payback = max(d["starting_customers"], 1), -startup, [], None, None
    for m in range(1, months + 1):
        rev, exp = cust * price, fixed + cust * var
        cash += rev - exp
        rows.append({"month": m, "customers": round(cust), "revenue": round(rev),
                     "expenses": round(exp), "cash": round(cash)})
        be = be or (m if rev >= exp else None)
        payback = payback or (m if cash >= 0 else None)
        cust *= 1 + growth
    margin = price - var
    d.update(forecast=rows, total_startup_cost=startup, monthly_fixed_costs_total=fixed,
             breakeven_month=be, payback_month=payback,
             breakeven_customers=round(fixed / margin) if margin > 0 else None)
    return d


RULES = ("Be specific, realistic and concise. State assumptions explicitly. Never invent statistics, "
         "sources or company facts you are unsure of; label estimates as estimates. All money in USD.")

# (key, label, schema, system prompt, inputs from earlier agents, post-processor)
AGENTS = [
    ("validation", "Idea Validation Agent", S.Validation,
     "You are a startup idea validation analyst. Restate the idea, identify the target audience, define the "
     "problem statement, suggest improvements, list key risks, and score feasibility 1-10 with reasoning.",
     [], None),
    ("market", "Market Research Agent", S.Market,
     "You are a market research analyst. Analyze trends, estimate TAM/SAM/SOM in USD with explicit "
     "assumptions (SOM = realistic share within 3 years), and identify customer needs and opportunities.",
     ["validation"], None),
    ("competitors", "Competitor Analysis Agent", S.Competitors,
     "You are a competitive intelligence analyst. Identify 3-5 direct and indirect competitors, compare "
     "features, analyze strengths and weaknesses, and recommend differentiation strategies.",
     ["validation", "market"], None),
    ("business_model", "Business Model Agent", S.BusinessModel,
     "You are a business model strategist. Recommend a business model, revenue streams, 2-3 pricing tiers, "
     "acquisition channels, a full Business Model Canvas and a SWOT analysis.",
     ["validation", "market", "competitors"], None),
    ("financials", "Financial Planning Agent", S.Financials,
     "You are a startup financial planner. Give realistic assumptions only: itemised startup costs, itemised "
     "monthly fixed costs, price per customer per month (consistent with the pricing tiers), variable cost per "
     "customer per month, paying customers in month 1, and monthly growth percent (typically 5-20). "
     "Code computes the forecast and break-even.",
     ["market", "business_model"], project),
    ("pitch", "Investor Pitch Agent", S.Pitch,
     "You are a startup fundraising advisor. Write an executive summary, value proposition, business strategy, "
     "go-to-market plan, a funding recommendation sized to the financial plan, and an 8-10 slide pitch deck outline.",
     ["validation", "market", "competitors", "business_model", "financials"], None),
]
NODE = {a[0]: f"{a[0]}_agent" for a in AGENTS}  # node names must differ from state keys
ORDER = [NODE[a[0]] for a in AGENTS] + ["compile_report"]
LABELS = {NODE[a[0]]: a[1] for a in AGENTS} | {"compile_report": "Report Compiler"}


def make_node(key, label, schema, prompt, needs, post):
    def node(state):
        t0 = time.time()
        ctx = json.dumps({k: state[k] for k in needs if k in state})[:14000]
        msgs = [("system", f"{prompt} {RULES}"),
                ("human", f"Startup idea: {state['idea']}\n\nPrevious agents' output (JSON):\n{ctx}")]
        err = None
        for attempt in range(1, 4):
            try:
                data = get_llm().with_structured_output(schema).invoke(msgs).model_dump()
                data = post(data) if post else data
                log.info("%s ok in %.1fs", key, time.time() - t0)
                return {key: data, "logs": [f"{label} finished in {time.time() - t0:.1f}s"]}
            except Exception as e:  # retry on provider errors and schema failures
                err = e
                log.warning("%s attempt %d failed: %s", key, attempt, e)
                time.sleep(2 * attempt)
        raise AgentError(f"{label} failed after 3 attempts: {err}")
    return node


def compile_report(state):
    v, m, c, b, f, p = (state[k] for k in
                        ("validation", "market", "competitors", "business_model", "financials", "pitch"))
    bl = lambda xs: "\n".join(f"- {x}" for x in xs)
    swot = "\n\n".join(f"**{k.title()}**\n{bl(x)}" for k, x in b["swot"].items())
    be = f"month {f['breakeven_month']}" if f["breakeven_month"] else "beyond month 24"
    md = f"""# Startup Strategy Report

## Executive summary
{p['executive_summary']}

## Value proposition
{p['value_proposition']}

## Problem and audience
{v['problem_statement']}

{bl(v['target_audience'])}

Feasibility: {v['feasibility_score']}/10. {v['feasibility_reasoning']}

## Market
TAM {usd(m['tam_usd'])}, SAM {usd(m['sam_usd'])}, SOM {usd(m['som_usd'])}. {m['sizing_assumptions']}

{bl(m['opportunities'])}

## Competitive position
{bl(c['differentiation'])}

## Business model
{b['model']}: {b['rationale']}

{bl(b['revenue_streams'])}

## Financials
Startup cost {usd(f['total_startup_cost'])}; fixed costs {usd(f['monthly_fixed_costs_total'])} per month; monthly break-even in {be}.

## Business strategy
{p['business_strategy']}

## Go-to-market
{bl(p['go_to_market'])}

## Funding recommendation
Ask: {usd(p['funding_ask_usd'])}. {p['funding_recommendation']}

{bl(p['funding_use'])}

## SWOT
{swot}
"""
    return {"report": md, "logs": ["Final report compiled"]}


def build_graph():
    g = StateGraph(State)
    for key, label, schema, prompt, needs, post in AGENTS:
        g.add_node(NODE[key], make_node(key, label, schema, prompt, needs, post))
    g.add_node("compile_report", compile_report)
    g.add_edge(START, ORDER[0])
    for a, b in zip(ORDER, ORDER[1:]):
        g.add_edge(a, b)
    g.add_edge(ORDER[-1], END)
    # Human-in-the-loop gate: the run pauses after the financial plan until the founder approves.
    return g.compile(checkpointer=MemorySaver(), interrupt_before=[NODE["pitch"]])
