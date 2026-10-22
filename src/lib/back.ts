// A stack of "close" handlers so Android's back button closes the top-most
// sheet before leaving the app.
const stack: (() => void)[] = [];

export function pushBack(fn: () => void): () => void {
  stack.push(fn);
  return () => {
    const i = stack.lastIndexOf(fn);
    if (i >= 0) stack.splice(i, 1);
  };
}

/** Returns true if something handled the back press. */
export function handleBack(): boolean {
  const fn = stack[stack.length - 1];
  if (!fn) return false;
  fn();
  return true;
}
