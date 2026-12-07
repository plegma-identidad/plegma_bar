/**
 * Centra suavemente un botón o pestaña dentro de su carrusel horizontal
 * para mantener visibles las opciones anterior (izquierda) y posterior (derecha),
 * sin afectar el desplazamiento vertical de la página.
 */
export function centerCarouselItem(
  element: HTMLElement | null,
  behavior: ScrollBehavior = 'smooth'
): void {
  if (!element) return;
  const container = element.parentElement;
  if (!container) return;

  if (container.scrollWidth <= container.clientWidth + 1) return;

  const containerRect = container.getBoundingClientRect();
  const elementRect = element.getBoundingClientRect();
  const elementCenterInScroll =
    elementRect.left - containerRect.left + container.scrollLeft + elementRect.width / 2;

  const maxScroll = container.scrollWidth - container.clientWidth;
  const targetLeft = Math.max(
    0,
    Math.min(elementCenterInScroll - container.clientWidth / 2, maxScroll)
  );

  container.scrollTo({
    left: targetLeft,
    behavior,
  });
}
