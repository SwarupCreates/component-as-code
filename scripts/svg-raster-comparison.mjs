import assert from 'node:assert/strict';

export function screenPoints(locator) {
  return locator.evaluateAll(paths => paths.map(path => {
    const matrix = path.getScreenCTM(), length = path.getTotalLength();
    return [0, .25, .5, .75, 1].map(ratio => {
      const { x, y } = path.getPointAtLength(length * ratio).matrixTransform(matrix);
      return { x, y };
    });
  }));
}

export function comparePoints(before, after) {
  assert.equal(before.length, after.length);
  return Math.max(...before.flatMap((path, i) => path.map(({ x, y }, j) =>
    Math.hypot(x - after[i][j].x, y - after[i][j].y))));
}

export async function compare(page, blank, original, converted) {
  return page.evaluate(async images => {
    const pixels = async base64 => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + base64;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    };
    const [base, before, after] = await Promise.all(images.map(pixels));
    let ink = 0, change = 0;
    for (let i = 0; i < base.length; i++) {
      if (i % 4 === 3) continue;
      ink += Math.abs(before[i] - base[i]);
      change += Math.abs(after[i] - before[i]);
    }
    return change / ink;
  }, [blank, original, converted].map(buffer => buffer.toString('base64')));
}
