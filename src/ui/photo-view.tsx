"use client";

import { type MouseEvent, useRef, useState } from "react";
import styles from "./photo-view.module.css";

const ZOOMS = [1, 1.5, 2, 3];

export function PhotoView({ src, width, height }: { src: string; width: number; height: number }) {
  const [zoom, setZoom] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  const scale = ZOOMS[zoom] ?? 1;

  /** Enlarges the place that was clicked, or shows the whole width again. */
  function toggle(event: MouseEvent<HTMLImageElement>) {
    const { offsetX, offsetY } = event.nativeEvent;
    const { clientWidth, clientHeight } = event.currentTarget;
    const place = { x: offsetX / clientWidth, y: offsetY / clientHeight };
    const isZoomed = zoom > 0;
    setZoom(isZoomed ? 0 : 2);
    if (isZoomed) return;
    requestAnimationFrame(() => {
      const box = frame.current;
      if (!box) return;
      box.scrollTo(
        place.x * box.scrollWidth - box.clientWidth / 2,
        place.y * box.scrollHeight - box.clientHeight / 2,
      );
    });
  }

  return (
    <figure className={styles.photo}>
      <div className={styles.frame} ref={frame} tabIndex={0} role="region" aria-label="Photo">
        {/* eslint-disable-next-line @next/next/no-img-element -- it has to stay sharp when enlarged */}
        <img
          src={src}
          width={width}
          height={height}
          alt="The receipt"
          className={styles.image}
          style={{ width: `${scale * 100}%` }}
          data-zoomed={zoom > 0}
          onClick={toggle}
        />
      </div>
      <div className={styles.tools}>
        <button
          className="button"
          aria-label="Make the photo smaller"
          disabled={zoom === 0}
          onClick={() => setZoom(zoom - 1)}
        >
          −
        </button>
        <button
          className="button"
          aria-label="Make the photo larger"
          disabled={zoom === ZOOMS.length - 1}
          onClick={() => setZoom(zoom + 1)}
        >
          +
        </button>
      </div>
    </figure>
  );
}
