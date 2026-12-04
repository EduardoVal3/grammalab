import type { PDA } from '../types';

/**
 * PDA canónico de L2 = { (^n )^n | n ≥ 0 }.
 * q0 apila cada "(", el primer ")" pasa a q1 y desapila; q1 sigue desapilando.
 * Solo se llega a q2 (aceptación) cuando el tope vuelve a ser Z.
 */
export const L2_PARENTHESES_PDA: PDA = {
  states: ['q0', 'q1', 'q2'],
  inputAlphabet: ['(', ')'],
  stackAlphabet: ['Z', '('],
  start: 'q0',
  initialStack: 'Z',
  accepting: ['q2'],
  acceptBy: 'FINAL_STATE',
  transitions: [
    { from: 'q0', input: '(', pop: 'Z', push: ['Z', '('], to: 'q0' },
    { from: 'q0', input: '(', pop: '(', push: ['(', '('], to: 'q0' },
    { from: 'q0', input: ')', pop: '(', push: [], to: 'q1' },
    { from: 'q1', input: ')', pop: '(', push: [], to: 'q1' },
    { from: 'q0', input: null, pop: 'Z', push: ['Z'], to: 'q2' },
    { from: 'q1', input: null, pop: 'Z', push: ['Z'], to: 'q2' },
  ],
};
