import {
  inferDefinitionFromText,
  validateAndClassifyGrammar,
} from '@grammalab/formal-engine';
import { describe, expect, it } from 'vitest';
import {
  OFFICIAL_GRAMMAR_RECORDS,
  grammarToText,
  parseImportedGrammarJson,
  parseSymbolList,
  serializeGrammarJson,
} from './grammarService';

describe('Grammar constructor helpers & official templates', () => {
  it('validates all 6 canonical templates consistently with formal-engine', () => {
    expect(OFFICIAL_GRAMMAR_RECORDS).toHaveLength(6);
    for (const record of OFFICIAL_GRAMMAR_RECORDS) {
      const validation = validateAndClassifyGrammar(record.definitionJson);
      expect(validation.isValid).toBe(true);
      expect(validation.chomskyType).toBe(record.type);
    }
  });

  it('round-trips grammarToText with inferDefinitionFromText for L1 and L2', () => {
    const l1 = OFFICIAL_GRAMMAR_RECORDS[0];
    const text = grammarToText(l1.definitionJson);
    const inferred = inferDefinitionFromText(text, 'S');
    expect(inferred.syntaxErrors).toHaveLength(0);
    const validation = validateAndClassifyGrammar(inferred);
    expect(validation.isValid).toBe(true);
    expect(validation.chomskyType).toBe('REGULAR');

    const l2 = OFFICIAL_GRAMMAR_RECORDS[1];
    const l2Inferred = inferDefinitionFromText(grammarToText(l2.definitionJson), 'S');
    expect(l2Inferred.syntaxErrors).toHaveLength(0);
    const l2Validation = validateAndClassifyGrammar(l2Inferred);
    expect(l2Validation.isValid).toBe(true);
    expect(l2Validation.chomskyType).toBe('CONTEXT_FREE');
  });

  it('serializes and imports JSON files cleanly and rejects invalid inputs in Spanish', () => {
    const l2 = OFFICIAL_GRAMMAR_RECORDS[1];
    const json = serializeGrammarJson(l2.title, l2.description ?? '', l2.definitionJson);
    const imported = parseImportedGrammarJson(json);
    expect(imported.title).toBe(l2.title);
    expect(imported.grammar.startSymbol).toBe('S');
    expect(imported.grammar.productions).toHaveLength(2);

    expect(() => parseImportedGrammarJson('{invalido')).toThrow(/JSON válido/);
    expect(() => parseImportedGrammarJson('{"title":"x"}')).toThrow(/campos obligatorios/);
    expect(parseSymbolList('S, A, B, S  C')).toEqual(['S', 'A', 'B', 'C']);
    expect(parseSymbolList(';, i, t, e, i')).toEqual([';', 'i', 't', 'e']);
  });
});
