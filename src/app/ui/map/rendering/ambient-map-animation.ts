export function drawWavingFlag(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement | HTMLCanvasElement,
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
  const sourceWidth = image instanceof HTMLImageElement ? image.naturalWidth : image.width;
  const sourceHeight = image instanceof HTMLImageElement ? image.naturalHeight : image.height;
  const sourceSliceWidth = sourceWidth / sliceCount;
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
      sourceHeight,
      destinationLeft - 0.35,
      top + wave + flutter,
      destinationSliceWidth + 0.7,
      height,
    );
  }
  context.restore();
}
