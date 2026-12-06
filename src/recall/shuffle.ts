// A shuffle, shared by a Choice card's meanings and a review's order.

/** `items` in a new order, Fisher-Yates, drawing from `random` (0 to 1), so a seeded one gives the same order. */
export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
