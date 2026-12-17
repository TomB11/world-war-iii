function randomUnit(seed: number): number {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function drawCloud(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  context.save();
  context.fillStyle = 'rgba(224, 238, 246, 0.3)';
  context.filter = 'blur(6px)';
  context.beginPath();
  context.ellipse(x, y, width * 0.38, height * 0.42, 0, 0, Math.PI * 2);
  context.ellipse(x - width * 0.27, y + height * 0.08, width * 0.25, height * 0.3, 0, 0, Math.PI * 2);
  context.ellipse(x + width * 0.25, y + height * 0.12, width * 0.3, height * 0.34, 0, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

export function drawAmbientClouds(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  now: number,
): void {
  const travel = width * 1.25;
  for (let index = 0; index < 8; index += 1) {
    const speed = 0.000005 + index * 0.0000007;
    const phase = (randomUnit(index + 20) + now * speed) % 1;
    const x = -width * 0.15 + phase * travel;
    const y = height * (0.12 + randomUnit(index + 50) * 0.76);
    drawCloud(context, x, y, 130 + randomUnit(index + 80) * 110, 24 + randomUnit(index + 100) * 18);
  }
}

export function drawWavingFlag(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  left: number,
  top: number,
  width: number,
  height: number,
  now: number,
  regionId: string,
  opacity = 1,
  animated = true,
): void {
  context.save();
  context.globalAlpha *= opacity;
  if (!animated) {
    context.drawImage(image, left, top, width, height);
    context.restore();
    return;
  }

  const sliceCount = 14;
  const sourceSliceWidth = image.naturalWidth / sliceCount;
  const destinationSliceWidth = width / sliceCount;
  let phase = 0;
  for (let index = 0; index < regionId.length; index += 1) {
    phase = (phase + regionId.charCodeAt(index) * (index + 1)) % 101;
  }

  context.beginPath();
  context.rect(left, top, width, height);
  context.clip();
  for (let slice = 0; slice < sliceCount; slice += 1) {
    const progress = slice / (sliceCount - 1);
    const wave = Math.sin(now / 230 - progress * 5.2 + phase) * height * 0.07 * progress;
    const flutter = Math.sin(now / 390 + progress * 4.8 + phase * 0.3) * height * 0.035 * progress;
    const destinationLeft = left + slice * destinationSliceWidth;
    context.drawImage(
      image,
      slice * sourceSliceWidth,
      0,
      sourceSliceWidth,
      image.naturalHeight,
      destinationLeft - 0.35,
      top + wave + flutter,
      destinationSliceWidth + 0.7,
      height,
    );
  }
  context.restore();
}
