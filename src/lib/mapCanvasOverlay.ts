import L from "leaflet";

/**
 * Attaches a full-map <canvas> (1448x1086) inside Leaflet's overlayPane using the
 * same _reset / _animateZoom transforms as L.ImageOverlay so map-locked pixel
 * effects (snow, fireworks) stay strictly relative to Middle-earth across pans and zooms.
 */
export function attachMapCanvasOverlay(
  map: L.Map,
  bounds: L.LatLngBoundsExpression,
  canvas: HTMLCanvasElement,
  zIndex: number,
  className = "map-christmas-canvas"
): () => void {
  const mapInternal = map as unknown as {
    _zoomAnimated?: boolean;
    _latLngBoundsToNewLayerBounds?: (
      b: L.LatLngBounds,
      zoom: number,
      center: L.LatLng
    ) => L.Bounds;
  };

  if (
    typeof L.Layer?.extend === "function" &&
    typeof L.latLngBounds === "function" &&
    typeof L.Bounds === "function" &&
    typeof L.DomUtil?.setPosition === "function"
  ) {
    const latLngBounds =
      typeof L.LatLngBounds === "function" && bounds instanceof L.LatLngBounds
        ? bounds
        : L.latLngBounds(bounds as L.LatLngExpression[]);
    const CanvasLayer = L.Layer.extend({
      onAdd(targetMap: L.Map) {
        const zoomAnimated = Boolean(
          (targetMap as unknown as { _zoomAnimated?: boolean })._zoomAnimated
        );
        (this as unknown as { _zoomAnimated: boolean })._zoomAnimated = zoomAnimated;
        canvas.classList.add("leaflet-image-layer", className);
        if (zoomAnimated) {
          canvas.classList.add("leaflet-zoom-animated");
        }
        canvas.style.pointerEvents = "none";
        canvas.style.zIndex = String(zIndex);
        const pane = targetMap.getPanes?.()?.overlayPane ?? targetMap.getContainer();
        pane.appendChild(canvas);
        (this as unknown as { _reset: () => void })._reset();
      },
      onRemove() {
        canvas.remove();
      },
      getEvents() {
        const zoomAnimated = Boolean(
          (this as unknown as { _zoomAnimated?: boolean })._zoomAnimated
        );
        const events: Record<string, (e: unknown) => void> = {
          zoom: (this as unknown as { _reset: () => void })._reset,
          viewreset: (this as unknown as { _reset: () => void })._reset,
        };
        if (zoomAnimated) {
          events.zoomanim = (this as unknown as { _animateZoom: (ev: unknown) => void })._animateZoom;
        }
        return events;
      },
      _reset() {
        const nw = map.latLngToLayerPoint(latLngBounds.getNorthWest());
        const se = map.latLngToLayerPoint(latLngBounds.getSouthEast());
        const b = new L.Bounds(nw, se);
        const size = b.getSize();
        if (b.min) L.DomUtil.setPosition(canvas, b.min);
        canvas.style.width = `${size.x}px`;
        canvas.style.height = `${size.y}px`;
      },
      _animateZoom(e: L.ZoomAnimEvent) {
        if (!mapInternal._latLngBoundsToNewLayerBounds || typeof L.DomUtil.setTransform !== "function") {
          return;
        }
        const scale = map.getZoomScale(e.zoom, map.getZoom());
        const offset = mapInternal._latLngBoundsToNewLayerBounds(
          latLngBounds,
          e.zoom,
          e.center
        ).min;
        if (offset) L.DomUtil.setTransform(canvas, offset, scale);
      },
    });

    const layer = new CanvasLayer();
    layer.addTo(map);
    return () => {
      layer.remove();
    };
  }

  // Fallback for minimal test mocks
  canvas.classList.add(className);
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = String(zIndex);
  const container = map.getContainer?.();
  container?.appendChild(canvas);
  return () => {
    canvas.remove();
  };
}
