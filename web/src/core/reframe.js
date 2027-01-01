// Pure geometry of the photo editor: the picture always covers the frame

export function coverScale(image, frame) {
  return Math.max(frame.width / image.width, frame.height / image.height);
}

// Keeps the picture from leaving a gap at any edge of the frame
export function clampOffset(offset, image, frame, scale) {
  const minX = frame.width - image.width * scale;
  const minY = frame.height - image.height * scale;
  return {
    x: Math.min(0, Math.max(minX, offset.x)),
    y: Math.min(0, Math.max(minY, offset.y)),
  };
}

// Zooms around the middle of the frame, so the face stays where it was
export function zoomAround(offset, image, frame, oldScale, newScale) {
  const centerX = (frame.width / 2 - offset.x) / oldScale;
  const centerY = (frame.height / 2 - offset.y) / oldScale;
  const moved = {
    x: frame.width / 2 - centerX * newScale,
    y: frame.height / 2 - centerY * newScale,
  };
  return clampOffset(moved, image, frame, newScale);
}

export function centered(image, frame, scale) {
  return clampOffset(
    { x: (frame.width - image.width * scale) / 2, y: (frame.height - image.height * scale) / 2 },
    image,
    frame,
    scale,
  );
}
