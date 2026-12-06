import { describe, expect, it } from 'vitest';
import { SITE_ORIGIN, getRouteSeoMeta } from './useRouteSeo';

describe('getRouteSeoMeta', () => {
  it('devuelve metadatos indexables y únicos para las 5 rutas principales', () => {
    const routes = ['/', '/comparativa', '/constructor', '/simulador', '/ejercicios'];
    const titles = new Set<string>();
    const descriptions = new Set<string>();

    for (const route of routes) {
      const meta = getRouteSeoMeta(route);
      expect(meta.canonicalPath).toBe(route);
      expect(meta.robots).toContain('index');
      expect(meta.title.length).toBeGreaterThan(15);
      expect(meta.description.length).toBeGreaterThan(40);
      titles.add(meta.title);
      descriptions.add(meta.description);
    }

    expect(titles.size).toBe(5);
    expect(descriptions.size).toBe(5);
    expect(SITE_ORIGIN).toBe('https://grammalab.pages.dev');
  });

  it('normaliza barras finales hacia la ruta canónica', () => {
    expect(getRouteSeoMeta('/comparativa/')).toEqual(getRouteSeoMeta('/comparativa'));
    expect(getRouteSeoMeta('')).toEqual(getRouteSeoMeta('/'));
  });

  it('marca rutas desconocidas como noindex, nofollow', () => {
    const meta = getRouteSeoMeta('/ruta-inexistente');
    expect(meta.robots).toBe('noindex, nofollow');
    expect(meta.canonicalPath).toBe('/');
  });
});
