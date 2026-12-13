import { generateComponentCode } from './codegen';
import { DRIVER_DEPENDENCIES, engineDiagnostics, resolveMotionEngine } from './engines';
import type { ComponentProject, MotionEngine } from './types';

type Format = 'tsx' | 'jsx';
type CompiledComponent = ReturnType<typeof generateComponentCode> & {
  dependencies: Readonly<Record<string, string>>;
  diagnostics: string[];
};
const COMPILER_VERSION = 1;
const cached = new WeakMap<ComponentProject, Map<string, CompiledComponent>>();

export function cachedProject(project: ComponentProject, format: Format, engine: MotionEngine) {
  return cached.get(project)?.get(`${COMPILER_VERSION}:${engine}:${format}`);
}

// The live editor replaces the immutable project snapshot after each edit, including
// resolved frame metrics. Font identities and external font references travel with it.
export function compileProject(project: ComponentProject, format: Format,
  engine = resolveMotionEngine(project.motionEngine)): CompiledComponent {
  const key = `${COMPILER_VERSION}:${engine}:${format}`;
  let formats = cached.get(project);
  if (!formats) {
    formats = new Map();
    cached.set(project, formats);
  }
  const existing = formats.get(key);
  if (existing) return existing;
  const result = compileWithEngine(project, format, engine);
  formats.set(key, result);
  return result;
}

function compileWithEngine(project: ComponentProject, format: Format, engine: MotionEngine): CompiledComponent {
  return {
    ...generateComponentCode(project, format, engine),
    dependencies: DRIVER_DEPENDENCIES[engine],
    diagnostics: engineDiagnostics(project, engine, 'export'),
  };
}
