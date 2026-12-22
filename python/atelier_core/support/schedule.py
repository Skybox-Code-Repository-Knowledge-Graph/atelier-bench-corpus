"""
Technician schedule: a `@property` with a setter, a private set, and the
methods `next_slot` / `book_slot` that Technician forwards to through
`__getattr__` (see concerns/forwards_to_schedule.py). CounterBoard turns a slot
index into the time the counter tells a customer.
"""

from __future__ import annotations

from dataclasses import dataclass


class Schedule:
    DEFAULT_CAPACITY = 16

    def __init__(self, capacity: int = DEFAULT_CAPACITY) -> None:
        self._capacity = capacity
        self._booked: set[int] = set()

    @property
    def capacity(self) -> int:
        return self._capacity

    @capacity.setter
    def capacity(self, value: int) -> None:
        self._capacity = max(value, len(self._booked))

    def next_slot(self) -> int | None:
        """First free slot index, or None when fully booked."""
        for slot in range(self._capacity):
            if slot not in self._booked:
                return slot
        return None

    def book_slot(self, slot: int) -> bool:
        if slot >= self._capacity or slot in self._booked:
            return False
        self._booked.add(slot)
        return True

    def booked_count(self) -> int:
        return len(self._booked)


@dataclass(frozen=True)
class OpeningHours:
    """When slot 0 starts, in minutes after midnight, and how long a slot lasts. Frozen: boards share one."""

    opens: int = 480
    slot_minutes: int = 30


class CounterBoard:
    """Names a slot by its start time."""

    def __init__(self, hours: OpeningHours = OpeningHours()) -> None:
        self.hours = hours

    def time_of(self, slot: int) -> str:
        minutes = self.hours.opens + slot * self.hours.slot_minutes
        return f"{minutes // 60:02d}:{minutes % 60:02d}"


def next_opening(schedule: Schedule) -> str | None:
    """Start time of the first free slot in the shop's usual hours, or None when fully booked."""
    slot = schedule.next_slot()
    return None if slot is None else CounterBoard().time_of(slot)
