import { registerHooks } from 'node:module';
registerHooks({resolve(specifier, ctx, next) {
  if (specifier === 'three') return next(new URL('../vendor/three.module.js', import.meta.url).href, ctx);
  return next(specifier, ctx);
}});
