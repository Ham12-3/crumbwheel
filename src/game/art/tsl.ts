/** three's shading language, untyped: its published types reject many valid node chains. */
import * as TSL from 'three/tsl';
/* eslint-disable @typescript-eslint/no-explicit-any */
export type Node = any;
export const T = TSL as any;
