/**
 * A tiny signal: "the home's data changed" (a task was done, an appliance deleted...).
 * The app listens to it to update the alerts planned on the phone.
 */
type Listener = () => void;
const listeners = new Set<Listener>();

export function notifyDataChanged() {
  listeners.forEach((listener) => listener());
}

export function onDataChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Passes a save's result through, and signals the change once it succeeded. */
export function changed<T>(save: Promise<T>): Promise<T> {
  return save.then((value) => {
    notifyDataChanged();
    return value;
  });
}
