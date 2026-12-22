"""Console output helpers for the `seed` command."""

from __future__ import annotations

import atelier_bench.rules as rules
from atelier_bench import METRICS, Dataset
from atelier_bench.contracts.metric_contract import MetricContract, MetricUnit

from .state import AppState


class OpenLabor(MetricContract):
    """Labour minutes on orders still open; a console figure, so it stays out of METRICS."""

    key = "open-labor"
    unit = MetricUnit.COUNT

    def compute(self, data: Dataset) -> float:
        return sum(order.labor_minutes for order in data.orders if order.is_open())


def summarize(state: AppState) -> str:
    data = state.data
    return ", ".join(
        [
            f"seeded: {len(data.customers)} customer(s)",
            f"{len(data.orders)} order(s)",
            f"{len(data.parts)} part(s)",
            f"revenue {data.revenue_cents()}c",
        ]
    )


def metric_lines(state: AppState) -> list[str]:
    return [f"{entry.key} = {entry.formatted(state.data)}" for entry in METRICS]


def workload_line(state: AppState) -> str:
    workload = OpenLabor()
    return f"{workload.key} = {workload.compute(state.data):.0f} min"


def rule_line(state: AppState) -> str:
    return f"rules: {len(rules.RuleRegistry.satisfied(state.data))}/{len(rules.RULES)} satisfied"
