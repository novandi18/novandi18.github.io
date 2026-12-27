/** WebGL emulated on the processor. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;

export const isSoftwareRenderer = (name: string): boolean => SOFTWARE.test(name);

/**
 * True when WebGL 2 runs on a real GPU. Emulated WebGL counts as missing: it cannot draw this scene,
 * and trying freezes or crashes the tab, taking the readable page down with it.
 */
export function hasGpuWebGL2(): boolean {
  try {
    const context = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!context) return false;
    let name = String(context.getParameter(context.RENDERER));
    // Chromium masks the plain name; Firefox does not, and warns when the extension is used.
    if (/^WebKit/.test(name)) {
      const info = context.getExtension('WEBGL_debug_renderer_info');
      if (info) name = String(context.getParameter(info.UNMASKED_RENDERER_WEBGL));
    }
    // Browsers cap live contexts, so hand the probe back straight away.
    context.getExtension('WEBGL_lose_context')?.loseContext();
    return !isSoftwareRenderer(name);
  } catch {
    return false;
  }
}
