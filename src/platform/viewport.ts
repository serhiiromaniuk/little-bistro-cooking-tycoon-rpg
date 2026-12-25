/** Fits the shell to the visible viewport and reports its orientation, now and on every change. */
export function watchViewport(element: HTMLElement, onChange: (portrait: boolean) => void): () => void {
  const update = () => {
    const viewport = window.visualViewport;
    const width = viewport?.width ?? window.innerWidth;
    const height = viewport?.height ?? window.innerHeight;
    element.style.width = `${width}px`;
    element.style.height = `${height}px`;
    element.style.left = `${viewport?.offsetLeft ?? 0}px`;
    element.style.top = `${viewport?.offsetTop ?? 0}px`;
    onChange(height > width);
  };
  window.addEventListener('resize', update);
  window.visualViewport?.addEventListener('resize', update);
  window.visualViewport?.addEventListener('scroll', update);
  update();
  return () => {
    window.removeEventListener('resize', update);
    window.visualViewport?.removeEventListener('resize', update);
    window.visualViewport?.removeEventListener('scroll', update);
  };
}
