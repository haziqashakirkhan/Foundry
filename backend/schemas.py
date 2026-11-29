from pydantic import BaseModel


class SWOT(BaseModel):
    strengths: list[str]
    weaknesses: list[str]
    opportunities: list[str]
    threats: list[str]


class Validation(BaseModel):
    refined_idea: str
    target_audience: list[str]
    problem_statement: str
    improvements: list[str]
    risks: list[str]
    feasibility_score: int  # 1-10
    feasibility_reasoning: str


class Market(BaseModel):
    trends: list[str]
    tam_usd: float
    sam_usd: float
    som_usd: float
    sizing_assumptions: str
    customer_needs: list[str]
    opportunities: list[str]


class Competitor(BaseModel):
    name: str
    kind: str  # direct | indirect
    strengths: list[str]
    weaknesses: list[str]


class FeatureRow(BaseModel):
    feature: str
    our_product: str
    competitors_typical: str


class Competitors(BaseModel):
    competitors: list[Competitor]
    feature_comparison: list[FeatureRow]
    differentiation: list[str]


class Tier(BaseModel):
    name: str
    price_usd_month: float
    features: list[str]


class Canvas(BaseModel):
    key_partners: list[str]
    key_activities: list[str]
    key_resources: list[str]
    value_propositions: list[str]
    customer_relationships: list[str]
    channels: list[str]
    customer_segments: list[str]
    cost_structure: list[str]
    revenue_streams: list[str]


class BusinessModel(BaseModel):
    model: str
    rationale: str
    revenue_streams: list[str]
    pricing: list[Tier]
    acquisition_channels: list[str]
    canvas: Canvas
    swot: SWOT


class CostItem(BaseModel):
    item: str
    usd: float


class Financials(BaseModel):
    startup_costs: list[CostItem]
    monthly_fixed_costs: list[CostItem]
    price_per_customer_month: float
    variable_cost_per_customer: float
    starting_customers: int
    monthly_growth_pct: float
    notes: str


class Slide(BaseModel):
    title: str
    bullets: list[str]


class Pitch(BaseModel):
    executive_summary: str
    value_proposition: str
    business_strategy: str
    go_to_market: list[str]
    funding_ask_usd: float
    funding_use: list[str]
    funding_recommendation: str
    deck: list[Slide]
