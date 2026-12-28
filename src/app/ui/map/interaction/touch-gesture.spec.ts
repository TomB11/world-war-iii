import { TouchGesture } from './touch-gesture';

describe('TouchGesture', () => {
  it('takes a finger that barely moved for a tap', () => {
    const gesture = new TouchGesture(10);
    gesture.down(1, { x: 100, y: 100 });
    expect(gesture.move(1, { x: 105, y: 103 })).toBeNull();
    expect(gesture.up(1)).toBeFalse();
  });

  it('pans with one finger, without losing the first pixels', () => {
    const gesture = new TouchGesture(10);
    gesture.down(1, { x: 100, y: 100 });
    expect(gesture.move(1, { x: 130, y: 100 })).toEqual({ from: { x: 100, y: 100 }, to: { x: 130, y: 100 }, factor: 1 });
    expect(gesture.up(1)).toBeTrue();
  });

  it('zooms with two fingers and goes on panning with the one that stays', () => {
    const gesture = new TouchGesture(10);
    gesture.down(1, { x: 100, y: 100 });
    gesture.down(2, { x: 200, y: 100 });
    expect(gesture.move(2, { x: 300, y: 100 })).toEqual({ from: { x: 150, y: 100 }, to: { x: 200, y: 100 }, factor: 2 });
    gesture.up(1);
    expect(gesture.move(2, { x: 310, y: 100 })).toEqual({ from: { x: 300, y: 100 }, to: { x: 310, y: 100 }, factor: 1 });
    expect(gesture.up(2)).toBeTrue();
  });
});
