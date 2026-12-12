'use client';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

// Varje flik har en egen stapel av öppnade vyer. Stäng tar bort den översta och
// visar vyn under, som ligger kvar orörd (scroll, filter och sök kvar).
export type View =
  | { kind: 'record'; recordId: string }
  | { kind: 'edit'; recordId: string }
  | { kind: 'friend'; friendId: string }
  | { kind: 'compare'; friendId: string }
  | { kind: 'profile' }
  | { kind: 'import' };

interface StackCtx {
  stack: View[];
  push: (v: View) => void;
  pop: () => void;
  /** Ta bort vyer ovanifrån tills villkoret inte längre gäller (t.ex. efter radering). */
  popWhile: (f: (v: View) => boolean) => void;
}
const Ctx = createContext<StackCtx | null>(null);

export function StackProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<View[]>([]);
  const push = useCallback((v: View) => setStack((s) => [...s, v]), []);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const popWhile = useCallback(
    (f: (v: View) => boolean) =>
      setStack((s) => {
        const n = [...s];
        while (n.length && f(n[n.length - 1])) n.pop();
        return n;
      }),
    [],
  );
  const value = useMemo(() => ({ stack, push, pop, popWhile }), [stack, push, pop, popWhile]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStack() {
  const c = useContext(Ctx);
  if (!c) throw new Error('StackProvider saknas');
  return c;
}
