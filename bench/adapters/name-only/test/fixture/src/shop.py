# def commented(): pass
from other import total as alias

RATE: int = 1
low, high = 1, 2
RATE == 2


class Order(Base):  # an order
    reference: str
    total = 0

    @property
    def price(self) -> int:
        local = 1
        self.attribute = local
        return local

    async def total(self): ...


type Pair[T] = tuple[T, T]

"""A docstring line that starts with
class is no declaration.
"""
