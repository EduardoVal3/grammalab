import type {
  ClassificationJustificationOption,
  ExerciseDifficulty,
  ExerciseMode,
  GeneratedExerciseSpec,
  Grammar,
  GrammarType,
  PDA,
} from '../types';
import { createMembershipChecker } from '../common/membership';
import { findMinimalCorrection } from '../diagnostics/correction';
import { generateNearMissStrings, generateValidStrings } from './strings';

export interface GenerateExerciseOptions {
  mode: ExerciseMode;
  difficulty: ExerciseDifficulty;
  /** Semilla numérica para selección/mezcla determinista. */
  seed?: number;
  /** PDA opcional (ej. `pdaConfig` de L2). */
  pda?: PDA;
  /** Nombre legible del lenguaje/gramática para enriquecer el enunciado. */
  grammarTitle?: string;
}

const CHOMSKY_OPTIONS: GrammarType[] = ['REGULAR', 'CONTEXT_FREE'];

/** PRNG determinista simple (Mulberry32) para mezclar opciones de ejercicios con semilla. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  const rand = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function difficultyMaxLength(difficulty: ExerciseDifficulty): number {
  if (difficulty === 'BASIC') return 4;
  if (difficulty === 'INTERMEDIATE') return 6;
  return 8;
}

function displayWord(word: string): string {
  return word === '' ? 'ε' : word;
}

/**
 * Genera un ejercicio parametrizado (`MEMBERSHIP`, `CLASSIFICATION` o `CORRECTION`)
 * y verifica su solución determinísticamente con `@grammalab/formal-engine`.
 * Respeta el mismo formato de `payloadJson` y `expectedJson` que `seed-exercises.ts`.
 */
export function generateExercise(
  grammar: Grammar,
  options: GenerateExerciseOptions,
): GeneratedExerciseSpec {
  const { mode, difficulty, pda } = options;
  const seed = options.seed ?? 42;
  const label = options.grammarTitle ? `«${options.grammarTitle}»` : 'la gramática dada';

  const checker = createMembershipChecker(grammar, { pda });

  if (mode === 'CLASSIFICATION') {
    const chomskyType = checker.validation.chomskyType;

    if (difficulty === 'BASIC') {
      return {
        mode,
        difficulty,
        prompt: `Clasifica ${label} según la Jerarquía de Chomsky (Tipo 3 Regular o Tipo 2 Libre de Contexto).`,
        payloadJson: { options: CHOMSKY_OPTIONS },
        expectedJson: { chomskyType },
      };
    }

    let correctJustification: ClassificationJustificationOption;
    let distractors: ClassificationJustificationOption[];

    if (chomskyType === 'REGULAR') {
      const isLeft = checker.validation.regularLinearity === 'LEFT_LINEAR';
      correctJustification = {
        id: isLeft ? 'LEFT_LINEAR' : 'RIGHT_LINEAR',
        text: isLeft
          ? 'Todas las producciones son lineales izquierdas (A → Bw o A → w), por lo que el lenguaje es regular.'
          : 'Todas las producciones son lineales derechas (A → wB o A → w), por lo que el lenguaje es regular.',
      };
      distractors = [
        {
          id: 'NESTED_NONTERMINAL',
          text: 'Al menos una producción encierra un no terminal entre terminales, exigiendo memoria de pila.',
        },
        {
          id: 'NEEDS_STACK',
          text: 'El lenguaje requiere contar anidamientos arbitrarios mediante un Autómata con Pila (PDA).',
        },
      ];
    } else {
      const sampleRule = checker.validation.nonRegularProductions[0]?.rule;
      const isMixed =
        checker.validation.nonRegularProductions.length > 0 &&
        checker.validation.nonRegularProductions.every((d) => d.reason.includes('mezclar'));

      correctJustification = isMixed
        ? {
            id: 'MIXED_LINEARITY',
            text: `La gramática mezcla producciones lineales derechas e izquierdas${sampleRule ? ` (como ${sampleRule})` : ''}, rompiendo la forma regular.`,
          }
        : {
            id: 'NESTED_NONTERMINAL',
            text: sampleRule
              ? `La producción ${sampleRule} no es lineal en un extremo (tiene un no terminal interno o más de uno).`
              : 'Existen producciones con no terminales en el interior o múltiples no terminales en el lado derecho.',
          };

      distractors = [
        {
          id: 'RIGHT_LINEAR',
          text: 'Todas las producciones son de la forma A → wB o A → w (lineal derecha).',
        },
        {
          id: 'NO_EMPTY_RULES',
          text: 'No existen producciones ε, lo que garantiza automáticamente que sea Tipo 3.',
        },
      ];
    }

    const justifications = deterministicShuffle(
      [correctJustification, ...distractors],
      seed + 17,
    );

    return {
      mode,
      difficulty,
      prompt: `Clasifica ${label} según la Jerarquía de Chomsky y selecciona la justificación estructural correcta.`,
      payloadJson: {
        options: CHOMSKY_OPTIONS,
        justifications,
      },
      expectedJson: {
        chomskyType,
        justificationId: correctJustification.id,
      },
    };
  }

  // Para MEMBERSHIP y CORRECTION generamos conjuntos verificados de cadenas válidas y near-miss.
  const maxLength = difficultyMaxLength(difficulty);
  const validPool = generateValidStrings(grammar, {
    maxLength,
    validCount: 14,
    includeEmpty: true,
    pda,
  });
  const nearMissPool = generateNearMissStrings(grammar, validPool, {
    maxLength,
    nearMissCount: 14,
    includeEmpty: true,
    pda,
  });

  if (mode === 'MEMBERSHIP') {
    const nonEmptyValid = validPool.filter((s) => s.length > 0);
    const nonEmptyInvalid = nearMissPool.filter((s) => s.length > 0);

    if (difficulty === 'BASIC') {
      const rand = mulberry32(seed);
      const pickValid = nonEmptyValid.length > 0 && (nonEmptyInvalid.length === 0 || rand() < 0.5);
      const pool = pickValid
        ? nonEmptyValid
        : nonEmptyInvalid.length > 0
          ? nonEmptyInvalid
          : validPool.length > 0
            ? validPool
            : nearMissPool;

      if (pool.length === 0) {
        throw new Error('No se pudieron generar cadenas candidatas para esta gramática.');
      }

      const chosen = pool[Math.floor(rand() * pool.length)];
      const accepted = checker.accepts(chosen);
      return {
        mode,
        difficulty,
        prompt: `¿La cadena «${displayWord(chosen)}» pertenece al lenguaje generado por ${label}?`,
        payloadJson: { input: chosen },
        expectedJson: { accepted },
      };
    }

    // INTERMEDIATE (5 candidatas) / CHALLENGE (6 candidatas con cadenas más largas/trampas)
    const targetTotal = difficulty === 'CHALLENGE' ? 6 : 5;
    const validCandidatesSource =
      difficulty === 'CHALLENGE'
        ? [...nonEmptyValid].sort((a, b) => b.length - a.length)
        : nonEmptyValid;
    const invalidCandidatesSource =
      difficulty === 'CHALLENGE'
        ? [...nonEmptyInvalid].sort((a, b) => b.length - a.length)
        : nonEmptyInvalid;

    const shuffledValid = deterministicShuffle(
      validCandidatesSource.length > 0 ? validCandidatesSource : validPool,
      seed + 3,
    );
    const shuffledInvalid = deterministicShuffle(
      invalidCandidatesSource.length > 0 ? invalidCandidatesSource : nearMissPool,
      seed + 11,
    );

    const validTake = Math.min(shuffledValid.length, Math.ceil(targetTotal / 2));
    const invalidTake = Math.min(shuffledInvalid.length, targetTotal - validTake);

    const combined = Array.from(
      new Set([
        ...shuffledValid.slice(0, validTake),
        ...shuffledInvalid.slice(0, invalidTake),
      ]),
    );

    if (combined.length === 0) {
      throw new Error('No se pudieron generar cadenas candidatas para esta gramática.');
    }

    const candidates = deterministicShuffle(combined, seed + 29);
    const validStrings = candidates.filter((c) => checker.accepts(c));

    return {
      mode,
      difficulty,
      prompt: `Selecciona todas las cadenas que pertenecen al lenguaje generado por ${label}.`,
      payloadJson: { candidates },
      expectedJson: { validStrings },
    };
  }

  // CORRECTION: seleccionar una cadena near-miss verificada como rechazada con corrección mínima válida.
  const orderedInvalid = nearMissPool
    .filter((s) => s.length > 0)
    .sort((a, b) =>
      difficulty === 'BASIC'
        ? a.length - b.length
        : difficulty === 'CHALLENGE'
          ? b.length - a.length
          : Math.abs(a.length - 4) - Math.abs(b.length - 4),
    );

  const pool = orderedInvalid.length > 0 ? orderedInvalid : nearMissPool;
  if (pool.length === 0) {
    throw new Error('No se encontró una cadena inválida (near-miss) para generar un ejercicio de corrección.');
  }

  const rotated = deterministicShuffle(pool.slice(0, Math.min(pool.length, 6)), seed + 7);
  let chosenInput = rotated[0];
  let exampleCorrection: string | null = null;

  for (const candidate of rotated) {
    const suggestion = findMinimalCorrection(grammar, candidate, { pda });
    if (suggestion && checker.accepts(suggestion.symbols)) {
      chosenInput = candidate;
      exampleCorrection = suggestion.text;
      break;
    }
  }

  if (exampleCorrection === null) {
    throw new Error('No se encontró una corrección válida para el ejercicio generado.');
  }

  return {
    mode,
    difficulty,
    prompt: `La cadena «${displayWord(chosenInput)}» no pertenece al lenguaje de ${label}. Corrígela con el menor cambio posible.`,
    payloadJson: { input: chosenInput },
    expectedJson: { exampleCorrection },
  };
}
