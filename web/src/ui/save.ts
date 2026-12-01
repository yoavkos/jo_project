// Saving from a form or pop-up: run the writes, redraw, and turn a problem into a message to show.
import { useState } from "preact/hooks";
import { useApp } from "../app/context";
import { FormError } from "../forms";

export function useSave(onDone?: () => void) {
  const { changed, failed } = useApp();
  const [error, setError] = useState<string | null>(null);
  async function run(writes: () => Promise<unknown> | unknown) {
    try {
      await writes();
      setError(null);
      changed();
      onDone?.();
    } catch (problem) {
      setError(problem instanceof FormError ? problem.key : failed(problem));
    }
  }
  return { error, setError, run };
}
