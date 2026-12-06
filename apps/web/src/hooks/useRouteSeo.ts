import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export const SITE_ORIGIN = 'https://grammalab.pages.dev';

export interface RouteSeoMeta {
  title: string;
  description: string;
  canonicalPath: string;
  robots: string;
}

const DEFAULT_ROBOTS = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

const ROUTE_SEO_MAP: Record<string, RouteSeoMeta> = {
  '/': {
    title: 'GrammaLab — Laboratorio interactivo de gramáticas y autómatas',
    description:
      'Construye gramáticas formales, clasifícalas en la jerarquía de Chomsky, simula paso a paso AFD, PDA y CYK, diagnostica rechazos y practica con un tutor pedagógico.',
    canonicalPath: '/',
    robots: DEFAULT_ROBOTS,
  },
  '/comparativa': {
    title: 'Comparativa AFD frente a PDA — GrammaLab',
    description:
      'Observa lado a lado por qué un autómata finito reconoce terminaciones regulares y por qué los paréntesis balanceados exigen una pila.',
    canonicalPath: '/comparativa',
    robots: DEFAULT_ROBOTS,
  },
  '/constructor': {
    title: 'Constructor de gramáticas — GrammaLab',
    description:
      'Explora las plantillas oficiales, escribe producciones, clasifica automáticamente entre Tipo 3 y Tipo 2 y guarda o exporta tus gramáticas.',
    canonicalPath: '/constructor',
    robots: DEFAULT_ROBOTS,
  },
  '/simulador': {
    title: 'Simulador paso a paso AFD, PDA y CYK — GrammaLab',
    description:
      'Ejecuta cada símbolo con traza completa, explora grafos de estados, pila vertical y árbol de derivación, y corrige rechazos en un clic.',
    canonicalPath: '/simulador',
    robots: DEFAULT_ROBOTS,
  },
  '/ejercicios': {
    title: 'Ejercicios y tutor pedagógico — GrammaLab',
    description:
      'Practica pertenencia, clasificación y corrección mínima de cadenas con pistas progresivas y explicaciones guiadas.',
    canonicalPath: '/ejercicios',
    robots: DEFAULT_ROBOTS,
  },
};

function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

export function getRouteSeoMeta(pathname: string): RouteSeoMeta {
  const normalized = normalizePathname(pathname);
  const found = ROUTE_SEO_MAP[normalized];
  if (found) return found;

  return {
    title: 'Página no encontrada — GrammaLab',
    description: 'La dirección solicitada no corresponde a ninguna sección de GrammaLab.',
    canonicalPath: '/',
    robots: 'noindex, nofollow',
  };
}

function setMetaContent(selector: string, content: string): void {
  const el = document.querySelector<HTMLMetaElement>(selector);
  if (el) {
    el.setAttribute('content', content);
  }
}

export function useRouteSeo(): void {
  const { pathname } = useLocation();

  useEffect(() => {
    const meta = getRouteSeoMeta(pathname);
    const canonicalUrl = `${SITE_ORIGIN}${meta.canonicalPath}`;

    document.title = meta.title;
    setMetaContent('meta[name="description"]', meta.description);
    setMetaContent('meta[name="robots"]', meta.robots);
    setMetaContent('meta[property="og:title"]', meta.title);
    setMetaContent('meta[property="og:description"]', meta.description);
    setMetaContent('meta[property="og:url"]', canonicalUrl);
    setMetaContent('meta[name="twitter:title"]', meta.title);
    setMetaContent('meta[name="twitter:description"]', meta.description);

    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) {
      canonical.setAttribute('href', canonicalUrl);
    }
  }, [pathname]);
}
