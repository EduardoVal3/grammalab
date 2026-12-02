import { Prisma, PrismaClient, GrammarType } from '@prisma/client';
import { L2_PARENTHESES_PDA } from '@grammalab/formal-engine';
import { seedExercises } from './seed-exercises';
const prisma = new PrismaClient();

/** Convierte "S -> aSb | ε" en producciones { left, right[] } (ε = right: []). */
function prods(text: string) {
  const out: { left: string; right: string[] }[] = [];
  for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const [left, rhs] = line.split('->').map((s) => s.trim());
    for (const alt of rhs.split('|').map((s) => s.trim())) {
      out.push({ left, right: alt === 'ε' ? [] : alt.replace(/\s+/g, '').split('') });
    }
  }
  return out;
}

// IDs fijos: es lo que hace el seed idempotente (upsert por id).
const TEMPLATES = [
  {
    id: 'a0000000-0000-4000-8000-000000000001',
    title: 'L1 — Cadenas sobre {a, b} que terminan en ab',
    description: 'Lenguaje regular reconocido por un AFD de 3 estados.',
    type: GrammarType.REGULAR,
    def: {
      nonTerminals: ['S', 'A', 'B'],
      terminals: ['a', 'b'],
      startSymbol: 'S',
      productions: prods('S -> aS | bS | aA\nA -> bB\nB -> ε'),
    } as Record<string, unknown>,
  },
  {
    id: 'a0000000-0000-4000-8000-000000000002',
    title: 'L2 — Paréntesis balanceados',
    description: 'Lenguaje libre de contexto { (^n )^n | n ≥ 0 }, reconocido por un PDA.',
    type: GrammarType.CONTEXT_FREE,
    def: {
      nonTerminals: ['S'],
      terminals: ['(', ')'],
      startSymbol: 'S',
      productions: prods('S -> (S) | ε'),
      pdaConfig: L2_PARENTHESES_PDA,
    } as Record<string, unknown>,
  },
  {
    id: 'a0000000-0000-4000-8000-000000000003',
    title: 'a^n b^n',
    description: 'Lenguaje libre de contexto { a^n b^n | n ≥ 0 }.',
    type: GrammarType.CONTEXT_FREE,
    def: {
      nonTerminals: ['S'],
      terminals: ['a', 'b'],
      startSymbol: 'S',
      productions: prods('S -> aSb | ε'),
    } as Record<string, unknown>,
  },
  {
    id: 'a0000000-0000-4000-8000-000000000004',
    title: 'Identificadores (regular)',
    description: 'Una letra (l) seguida de letras o dígitos (d). Lenguaje regular.',
    type: GrammarType.REGULAR,
    def: {
      nonTerminals: ['I', 'R'],
      terminals: ['l', 'd'],
      startSymbol: 'I',
      productions: prods('I -> lR\nR -> lR | dR | ε'),
    } as Record<string, unknown>,
  },
  {
    id: 'a0000000-0000-4000-8000-000000000005',
    title: 'Palíndromos simples sobre {a, b}',
    description: 'Lenguaje libre de contexto de palíndromos.',
    type: GrammarType.CONTEXT_FREE,
    def: {
      nonTerminals: ['S'],
      terminals: ['a', 'b'],
      startSymbol: 'S',
      productions: prods('S -> aSa | bSb | a | b | ε'),
    } as Record<string, unknown>,
  },
  {
    id: 'a0000000-0000-4000-8000-000000000006',
    title: 'Expresiones aritméticas básicas',
    description: 'Suma y producto con paréntesis; n representa un número.',
    type: GrammarType.CONTEXT_FREE,
    def: {
      nonTerminals: ['E', 'T', 'F'],
      terminals: ['+', '*', '(', ')', 'n'],
      startSymbol: 'E',
      productions: prods('E -> E+T | T\nT -> T*F | F\nF -> (E) | n'),
    } as Record<string, unknown>,
  },
];

async function main() {
  for (const t of TEMPLATES) {
    const definitionJson = t.def as unknown as Prisma.InputJsonValue;
    await prisma.grammar.upsert({
      where: { id: t.id },
      update: {
        title: t.title,
        description: t.description,
        type: t.type,
        definitionJson,
        isTemplate: true,
        isPublic: true,
      },
      create: {
        id: t.id,
        title: t.title,
        description: t.description,
        type: t.type,
        definitionJson,
        isTemplate: true,
        isPublic: true,
        ownerId: null,
      },
    });
  }
  await seedExercises(prisma);
  const total = await prisma.grammar.count({ where: { isTemplate: true } });
  console.log(`Seed OK: ${TEMPLATES.length} plantillas procesadas, ${total} en la base.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
