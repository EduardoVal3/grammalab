import { ExerciseDifficulty, ExerciseMode, Prisma, PrismaClient } from '@prisma/client';

const G_L1 = 'a0000000-0000-4000-8000-000000000001';
const G_L2 = 'a0000000-0000-4000-8000-000000000002';
const G_ANBN = 'a0000000-0000-4000-8000-000000000003';
const G_IDENT = 'a0000000-0000-4000-8000-000000000004';

const OPTIONS = ['REGULAR', 'CONTEXT_FREE'];

const EXERCISES = [
  // ---------------- MEMBERSHIP ----------------
  {
    id: 'b0000000-0000-4000-8000-000000000001',
    grammarId: G_L1,
    mode: ExerciseMode.MEMBERSHIP,
    difficulty: ExerciseDifficulty.BASIC,
    prompt: '¿La cadena «aab» pertenece a L₁ (cadenas sobre {a, b} que terminan en ab)?',
    payload: { input: 'aab' },
    expected: { accepted: true },
  },
  {
    id: 'b0000000-0000-4000-8000-000000000002',
    grammarId: G_L1,
    mode: ExerciseMode.MEMBERSHIP,
    difficulty: ExerciseDifficulty.INTERMEDIATE,
    prompt: 'Selecciona todas las cadenas que pertenecen a L₁ (terminan en ab).',
    payload: { candidates: ['ab', 'aba', 'bab', 'abb', 'bbab'] },
    expected: { validStrings: ['ab', 'bab', 'bbab'] },
  },
  {
    id: 'b0000000-0000-4000-8000-000000000003',
    grammarId: G_L2,
    mode: ExerciseMode.MEMBERSHIP,
    difficulty: ExerciseDifficulty.CHALLENGE,
    prompt: 'Selecciona las cadenas que pertenecen a L₂ = { (ⁿ )ⁿ | n ≥ 0 }.',
    payload: { candidates: ['()()', '(())', '(()))', '((()))', '()'] },
    expected: { validStrings: ['(())', '((()))', '()'] },
  },
  // ---------------- CLASSIFICATION ----------------
  {
    id: 'b0000000-0000-4000-8000-000000000004',
    grammarId: G_L1,
    mode: ExerciseMode.CLASSIFICATION,
    difficulty: ExerciseDifficulty.BASIC,
    prompt: 'Clasifica la gramática según la Jerarquía de Chomsky.',
    payload: { options: OPTIONS },
    expected: { chomskyType: 'REGULAR' },
  },
  {
    id: 'b0000000-0000-4000-8000-000000000005',
    grammarId: G_L2,
    mode: ExerciseMode.CLASSIFICATION,
    difficulty: ExerciseDifficulty.INTERMEDIATE,
    prompt: 'Clasifica la gramática y elige la justificación estructural correcta.',
    payload: {
      options: OPTIONS,
      justifications: [
        { id: 'RIGHT_LINEAR', text: 'Todas las producciones son de la forma A → aB o A → a (lineal derecha).' },
        { id: 'NESTED_NONTERMINAL', text: 'La producción S → (S) deja un no terminal entre dos terminales, así que no es lineal.' },
        { id: 'NO_EMPTY_RULES', text: 'Ninguna producción genera la cadena vacía.' },
      ],
    },
    expected: { chomskyType: 'CONTEXT_FREE', justificationId: 'NESTED_NONTERMINAL' },
  },
  {
    id: 'b0000000-0000-4000-8000-000000000006',
    grammarId: G_IDENT,
    mode: ExerciseMode.CLASSIFICATION,
    difficulty: ExerciseDifficulty.CHALLENGE,
    prompt: 'Esta gramática de identificadores parece compleja. Clasifícala y justifica.',
    payload: {
      options: OPTIONS,
      justifications: [
        { id: 'RIGHT_LINEAR', text: 'Cada producción tiene un terminal seguido, a lo más, de un no terminal (lineal derecha).' },
        { id: 'NESTED_NONTERMINAL', text: 'Hay un no terminal entre dos terminales.' },
        { id: 'NEEDS_STACK', text: 'Reconocerlo exige contar con una pila.' },
      ],
    },
    expected: { chomskyType: 'REGULAR', justificationId: 'RIGHT_LINEAR' },
  },
  // ---------------- CORRECTION ----------------
  {
    id: 'b0000000-0000-4000-8000-000000000007',
    grammarId: G_L1,
    mode: ExerciseMode.CORRECTION,
    difficulty: ExerciseDifficulty.BASIC,
    prompt: 'La cadena «aba» no pertenece a L₁. Corrígela con el menor cambio posible.',
    payload: { input: 'aba' },
    expected: { exampleCorrection: 'ab' },
  },
  {
    id: 'b0000000-0000-4000-8000-000000000008',
    grammarId: G_L2,
    mode: ExerciseMode.CORRECTION,
    difficulty: ExerciseDifficulty.INTERMEDIATE,
    prompt: 'La cadena «(()» no pertenece a L₂. Corrígela con el menor cambio posible.',
    payload: { input: '(()' },
    expected: { exampleCorrection: '(())' },
  },
  {
    id: 'b0000000-0000-4000-8000-000000000009',
    grammarId: G_ANBN,
    mode: ExerciseMode.CORRECTION,
    difficulty: ExerciseDifficulty.CHALLENGE,
    prompt: 'La cadena «aabbb» no pertenece a aⁿbⁿ. Corrígela con el menor cambio posible.',
    payload: { input: 'aabbb' },
    expected: { exampleCorrection: 'aabb' },
  },
];

export async function seedExercises(prisma: PrismaClient) {
  for (const e of EXERCISES) {
    const payloadJson = e.payload as unknown as Prisma.InputJsonValue;
    const expectedJson = e.expected as unknown as Prisma.InputJsonValue;
    await prisma.exercise.upsert({
      where: { id: e.id },
      update: {
        grammarId: e.grammarId,
        mode: e.mode,
        difficulty: e.difficulty,
        prompt: e.prompt,
        payloadJson,
        expectedJson,
        isTemplate: true,
      },
      create: {
        id: e.id,
        grammarId: e.grammarId,
        mode: e.mode,
        difficulty: e.difficulty,
        prompt: e.prompt,
        payloadJson,
        expectedJson,
        isTemplate: true,
      },
    });
  }
  const total = await prisma.exercise.count({ where: { isTemplate: true } });
  console.log(`Ejercicios OK: ${EXERCISES.length} procesados, ${total} en la base.`);
}
