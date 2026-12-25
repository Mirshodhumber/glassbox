"""Static from a seed, the same in Python and in the browser.

The page lets a visitor pick "static number 42" and see the same picture the tests saw, so both
sides need the same random numbers. Mulberry32 (a small, well-known 32-bit generator) gives evenly
spread numbers, and the Box-Muller method turns each pair into two bell-curve ones.
``apps/web/src/lib/pictures/random.ts`` is the copy that runs on the page.
"""

import math

import numpy as np
import numpy.typing as npt

_MASK = 0xFFFFFFFF


def _imul(a: int, b: int) -> int:
    """32-bit multiplication, as JavaScript's Math.imul does it (result kept unsigned)."""
    return (a * b) & _MASK


class Static:
    def __init__(self, seed: int) -> None:
        self.state = seed & _MASK
        self.spare: float | None = None

    def even(self) -> float:
        """A number from 0 up to (not including) 1."""
        self.state = (self.state + 0x6D2B79F5) & _MASK
        t = self.state
        t = _imul(t ^ (t >> 15), t | 1)
        t = (t + _imul(t ^ (t >> 7), t | 61)) & _MASK ^ t
        return ((t ^ (t >> 14)) & _MASK) / 4294967296

    def bell(self) -> float:
        """A number from the bell curve with average 0 and spread 1."""
        if self.spare is not None:
            value, self.spare = self.spare, None
            return value
        radius = math.sqrt(-2.0 * math.log(1.0 - self.even()))
        angle = 2.0 * math.pi * self.even()
        self.spare = radius * math.sin(angle)
        return radius * math.cos(angle)

    def picture(self, pixels: int) -> npt.NDArray[np.float64]:
        return np.array([self.bell() for _ in range(pixels)], dtype=np.float64)
