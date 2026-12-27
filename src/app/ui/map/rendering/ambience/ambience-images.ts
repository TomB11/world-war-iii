const images = new Map<string, HTMLImageElement>();

/** Every picture is loaded once and then shared, so what the loading screen fetched is ready for the map at once. */
export function loadImage(path: string): HTMLImageElement {
  let image = images.get(path);
  if (!image) {
    image = new Image();
    image.src = path;
    images.set(path, image);
  }
  return image;
}

/** False while loading, and for good when the file is missing: that decoration is then simply left out. */
export function isImageReady(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth > 0;
}

/** The same shape in a single color, for shadows. */
export function silhouetteOf(image: HTMLImageElement, color: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  if (context) {
    context.drawImage(image, 0, 0);
    context.globalCompositeOperation = 'source-in';
    context.fillStyle = color;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

/** A soft round spot that fades out towards its edge. */
export function createPuff(color: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, color);
    gradient.addColorStop(0.45, `${color}99`);
    gradient.addColorStop(1, `${color}00`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
  }
  return canvas;
}
