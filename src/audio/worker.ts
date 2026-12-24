/** Makes the sounds away from the main thread, so the ride never stutters for them. */
import { NAMES, makeSound } from './synth.ts';

const send = postMessage as (message: unknown, transfer: Transferable[]) => void;
for (const name of NAMES) {
  const data = makeSound(name);
  send({ name, data }, [data.buffer]);
}
send({ done: true }, []);
